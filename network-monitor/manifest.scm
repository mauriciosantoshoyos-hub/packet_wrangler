;; Everything needed to build and run Network Monitor:
;;   guix shell -m manifest.scm
;; start.scm uses the same list on its first line.
(specifications->manifest
 '("guile" "git" "go" "node" "openssh" "libcap" "util-linux"
   "coreutils" "diffutils" "procps" "nss-certs"))
