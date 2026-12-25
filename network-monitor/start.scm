#!/usr/bin/env -S guix shell guile git go node openssh libcap util-linux coreutils diffutils procps nss-certs -- guile --no-auto-compile -s
!#
;;; start.scm: one command to get Network Monitor running on Guix.
;;;
;;; Guix provides every tool (the first line above), then this script:
;;;   0. pulls the latest code (git pull --ff-only; skipped if you have
;;;      local changes or are offline),
;;;   1. builds the Svelte UI (npm ci + vite) when its sources changed,
;;;   2. builds the daemon (nmd) and dashboard (nm) with Go,
;;;   3. offers to grant nmd the cap_net_raw privilege it needs to watch
;;;      traffic (asks first; runs sudo setcap only on "y"),
;;;   4. starts nmd in the background unless it is already running,
;;;   5. runs the dashboard and opens its window (Ctrl-C closes it; nmd keeps
;;;      running).
;;;
;;; Usage: ./start.scm [--daemon-only] [--no-open] [--no-pull] [--stop] [--help]
;;; See README.md and spec.md.

(use-modules (ice-9 match)
             (ice-9 popen)
             (ice-9 rdelim)
             (ice-9 format)
             (srfi srfi-1))

(define-syntax-rule (with-directory-excursion dir body ...)
  (let ((old (getcwd)))
    (dynamic-wind (lambda () (chdir dir)) (lambda () body ...) (lambda () (chdir old)))))

(define here (dirname (canonicalize-path (car (command-line)))))
(define daemon-port 47820)
(define dashboard-port 47821)

(define (say fmt . args)
  (apply format #t (string-append "~&\x1b[36m==>\x1b[0m " fmt "~%") args)
  (force-output))

(define (die fmt . args)
  (apply format (current-error-port) (string-append "~&start.scm: " fmt "~%") args)
  (exit 1))

(define (run! . args)
  "Run ARGS (a program and its arguments); stop the script if it fails."
  (unless (zero? (status:exit-val (apply system* args)))
    (die "~a failed" (string-join args " "))))

(define (output-of . args)
  "Return the first line ARGS prints, or #f if it fails."
  (catch #t
    (lambda ()
      (let* ((port (apply open-pipe* OPEN_READ args))
             (line (read-line port))
             (status (close-pipe port)))
        (and (zero? (status:exit-val status)) (not (eof-object? line)) line)))
    (lambda _ #f)))

(define (newest-mtime dir)
  "Return the newest modification time of any file under DIR (0 if none)."
  (let loop ((paths (list dir)) (newest 0))
    (match paths
      (() newest)
      ((p . rest)
       (let ((st (false-if-exception (lstat p))))
         (cond ((not st) (loop rest newest))
               ((eq? (stat:type st) 'directory)
                (let* ((d (opendir p))
                       (kids (let read ((acc '()))
                               (let ((e (readdir d)))
                                 (if (eof-object? e) (begin (closedir d) acc)
                                     (read (if (member e '("." ".." "node_modules" "dist")) acc
                                               (cons (string-append p "/" e) acc))))))))
                  (loop (append kids rest) newest)))
               (else (loop rest (max newest (stat:mtime st))))))))))

(define (mtime path)
  (let ((st (false-if-exception (stat path)))) (if st (stat:mtime st) 0)))

(define (port-open? port)
  "True when something accepts connections on 127.0.0.1:PORT."
  (let ((s (socket PF_INET SOCK_STREAM 0)))
    (catch #t
      (lambda () (connect s AF_INET (inet-pton AF_INET "127.0.0.1") port) (close s) #t)
      (lambda _ (close s) #f))))

(define (same-file? a b)
  (and (file-exists? a) (file-exists? b)
       (zero? (status:exit-val (system* "cmp" "-s" a b)))))

(define (env-setup!)
  ;; Go: use the Go that Guix gave us, never download another toolchain;
  ;; no cgo, so the binaries are static (needed for file capabilities).
  (setenv "GOTOOLCHAIN" "local")
  (setenv "CGO_ENABLED" "0")
  (setenv "GOFLAGS" "-modcacherw")
  ;; HTTPS for npm and the Go module proxy, from nss-certs in this shell.
  (let ((profile (getenv "GUIX_ENVIRONMENT")))
    (when (and profile (file-exists? (string-append profile "/etc/ssl/certs/ca-certificates.crt")))
      (setenv "SSL_CERT_DIR" (string-append profile "/etc/ssl/certs"))
      (setenv "SSL_CERT_FILE" (string-append profile "/etc/ssl/certs/ca-certificates.crt"))
      (setenv "NODE_EXTRA_CA_CERTS" (string-append profile "/etc/ssl/certs/ca-certificates.crt")))))

(define (build-ui!)
  (let ((web (string-append here "/web")))
    (when (or (not (file-exists? (string-append web "/node_modules")))
              (> (mtime (string-append web "/package-lock.json"))
                 (mtime (string-append web "/node_modules/.package-lock.json"))))
      (say "Installing UI build tools (npm ci)...")
      (with-directory-excursion web (run! "npm" "ci" "--no-audit" "--no-fund")))
    (if (> (newest-mtime web) (mtime (string-append web "/dist/index.html")))
        (begin (say "Building the UI...")
               (with-directory-excursion web (run! "npm" "run" "build" "--silent")))
        (say "UI is up to date."))))

(define (version-string)
  (or (output-of "git" "-C" here "describe" "--always" "--dirty")
      (strftime "%Y%m%d" (localtime (current-time)))))

(define (build-go! name)
  "Build cmd/NAME into bin/NAME. An unchanged binary is kept as it is, so
the capability granted to nmd survives rebuilds that change nothing."
  (let ((out (string-append here "/bin/" name))
        (tmp (string-append here "/bin/." name ".new")))
    (run! "go" "build" "-C" here "-trimpath"
          "-ldflags" (string-append "-s -w -X main.version=" (version-string))
          "-o" tmp (string-append "./cmd/" name))
    (if (same-file? tmp out)
        (delete-file tmp)
        (rename-file tmp out))))

(define (has-cap? bin)
  (let ((line (output-of "getcap" bin)))
    (and line (string-contains line "cap_net_raw"))))

(define (offer-capability!)
  (let ((bin (string-append here "/bin/nmd"))
        (setcap (or (output-of "sh" "-c" "command -v setcap") "setcap")))
    (unless (has-cap? bin)
      (say "nmd needs the cap_net_raw privilege to watch traffic, DNS and attacks.")
      (say "Device scans work without it. Command: sudo ~a cap_net_raw+ep ~a" setcap bin)
      (if (isatty? (current-input-port))
          (begin
            (format #t "  Run it now with sudo? [y/N] ")
            (force-output)
            (let ((answer (read-line)))
              (if (and (string? answer) (member (string-downcase (string-trim-both answer)) '("y" "yes")))
                  (unless (zero? (status:exit-val (system* "sudo" setcap "cap_net_raw+ep" bin)))
                    (say "setcap failed; nmd will run without traffic watching."))
                  (say "Skipped. nmd runs without traffic watching until you grant it."))))
          (say "Not a terminal, so not asking. Run the command above to enable traffic watching.")))))

(define (start-daemon!)
  (if (port-open? daemon-port)
      (say "nmd is already running.")
      (begin
        (say "Starting nmd in the background...")
        ;; setsid -f: nmd leaves this terminal's session and keeps running
        ;; after the dashboard closes. It writes its own log file.
        (run! "setsid" "-f" (string-append here "/bin/nmd"))
        (let wait ((n 0))
          (cond ((port-open? daemon-port) (say "nmd is up on 127.0.0.1:~a." daemon-port))
                ((> n 50) (say "nmd did not answer yet; see ~~/.local/state/network-monitor/daemon.log"))
                (else (usleep 100000) (wait (+ n 1))))))))

(define (pull!)
  "Fast-forward to the latest pushed code. Never merges or discards local
work: with uncommitted changes, or when the pull fails, it builds what is
here."
  (cond
   ((not (output-of "git" "-C" here "rev-parse" "--is-inside-work-tree"))
    (say "Not a git checkout; building what is here."))
   ((output-of "git" "-C" here "status" "--porcelain" "--untracked-files=no")
    (say "You have local changes; not pulling."))
   ((zero? (status:exit-val (system* "git" "-C" here "pull" "--ff-only" "--quiet")))
    (say "Code is up to date with the repository."))
   (else (say "git pull failed (offline?); building what is here."))))

(define (stop-all!)
  (for-each (lambda (name)
              (system* "pkill" "-TERM" "-u" (number->string (getuid)) "-x" name))
            '("nm" "nmd"))
  (say "Stopped nm and nmd (if they were running)."))

(define (main args)
  (let ((daemon-only (member "--daemon-only" args))
        (no-open (member "--no-open" args)))
    (cond
     ((member "--help" args)
      (display "Usage: ./start.scm [--daemon-only] [--no-open] [--no-pull] [--stop]\n")
      (display "  --daemon-only  build and start only nmd (for machines you watch remotely)\n")
      (display "  --no-open      start the dashboard without opening a window\n")
      (display "  --no-pull      don't git pull first\n")
      (display "  --stop         stop nm and nmd\n"))
     ((member "--stop" args) (stop-all!))
     (else
      (env-setup!)
      (unless (member "--no-pull" args) (pull!))
      (mkdir-p (string-append here "/bin"))
      (unless daemon-only (build-ui!))
      (say "Building nmd and nm...")
      (build-go! "nmd")
      (unless daemon-only (build-go! "nm"))
      (offer-capability!)
      (start-daemon!)
      (if daemon-only
          (say "Done. Add this machine on the dashboard's Machines tab.")
          (begin
            (say "Starting the dashboard (Ctrl-C closes it; nmd keeps running)...")
            (apply execl (string-append here "/bin/nm")
                   (append (list "nm") (if no-open '() '("--open"))))))))))

(define (mkdir-p dir)
  (unless (file-exists? dir) (mkdir dir #o755)))

(main (cdr (command-line)))
