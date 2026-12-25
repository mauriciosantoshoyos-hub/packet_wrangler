package features

import (
	"database/sql"
	"encoding/json"
	"io/fs"
	"os"
	"slices"
	"strings"
	"testing"
	"testing/fstest"

	"app/content"
	"app/migrations"
)

// The final exam (subject-level exam) and the worked example block.

func TestValidateExampleBlock(t *testing.T) {
	cat := testCatalog(t)
	good := `{"t":"example","title":"Round 47","items":["7 is 5 or more","so round up"],"answer":"50"}`
	if ps := validateBlock(json.RawMessage(good), cat); len(ps) > 0 {
		t.Fatalf("valid example: %v", ps)
	}
	if ps := validateBlock(json.RawMessage(`{"t":"example","title":"T","items":["one step"]}`), cat); len(ps) > 0 {
		t.Fatalf("answer is optional: %v", ps)
	}
	cases := []struct{ block, path, msg string }{
		{`{"t":"example","items":["a"]}`, "title", "needs a title"},
		{`{"t":"example","title":"","items":["a"]}`, "title", "needs a title"},
		{`{"t":"example","title":5,"items":["a"]}`, "title", "must be text"},
		{`{"t":"example","title":"T"}`, "items", "non-empty"},
		{`{"t":"example","title":"T","items":[]}`, "items", "non-empty"},
		{`{"t":"example","title":"T","items":[1]}`, "items", "text items"},
		{`{"t":"example","title":"T","items":["a"],"answer":3}`, "answer", "must be text"},
		{`{"t":"example","title":"T","items":["a"],"text":"x"}`, "text", "unknown field"},
	}
	for _, c := range cases {
		if ps := validateBlock(json.RawMessage(c.block), cat); !hasProblem(ps, c.path, c.msg) {
			t.Errorf("%s: want %s %q, got %v", c.block, c.path, c.msg, ps)
		}
	}
	if ps := validateBlock(json.RawMessage(`{"t":"example","title":5,"items":["a"]}`), cat); hasProblem(ps, "title", "needs a title") {
		t.Error("a non-text title is reported once, as not text")
	}
}

func TestLessonBodyHasExample(t *testing.T) {
	body := lessonBody(`[{"t":"example","title":"Round **3,862**","items":["Look at the tens"],"answer":"3,900 loaves"}]`, `[]`)
	for _, want := range []string{"Round 3,862", "Look at the tens", "3,900 loaves"} {
		if !strings.Contains(body, want) {
			t.Errorf("body %q lacks %q", body, want)
		}
	}
}

// examOf returns n valid exam questions; unit, when not "", is set on each.
func examOf(n int, unit string) []ExamQuestion {
	one := 1
	out := make([]ExamQuestion, n)
	for i := range out {
		out[i] = ExamQuestion{Question: Question{Q: "q?", Choices: []string{"a", "b"}, Answer: &one, Why: "because"}}
		if unit != "" {
			u := unit
			out[i].Unit = &u
		}
	}
	return out
}

func TestValidateExam(t *testing.T) {
	units := []string{"counting", "waves"}
	for _, ok := range [][]ExamQuestion{nil, examOf(10, ""), examOf(40, "waves")} {
		if ps := validateExam(ok, units); len(ps) > 0 {
			t.Fatalf("valid exam of %d: %v", len(ok), ps)
		}
	}
	five, empty, nope := 5, "", "nope"
	badAnswer := examOf(10, "")
	badAnswer[3].Answer = &five
	badUnit := examOf(10, "")
	badUnit[2].Unit = &nope
	emptyUnit := examOf(10, "")
	emptyUnit[0].Unit = &empty
	noWhy := examOf(10, "")
	noWhy[9].Why = " "
	dup := examOf(10, "")
	dup[1].Choices = []string{"a", "a"}
	cases := []struct {
		exam      []ExamQuestion
		path, msg string
	}{
		{examOf(9, ""), "", "10 to 40 questions"},
		{examOf(41, ""), "", "10 to 40 questions"},
		{badAnswer, "[3].answer", "index"},
		{badUnit, "[2].unit", "unknown unit nope"},
		{emptyUnit, "[0].unit", "unknown unit"},
		{noWhy, "[9]", "missing q or why"},
		{dup, "[1].choices", "duplicate"},
	}
	for i, c := range cases {
		if ps := validateExam(c.exam, units); !hasProblem(ps, c.path, c.msg) {
			t.Errorf("case %d: want %s %q, got %v", i, c.path, c.msg, ps)
		}
	}
	d := fixtureDoc(t)
	d.Exam = badUnit
	if ps := validateSubjectDoc(d, testCatalog(t)); !hasProblem(ps, "exam[2].unit", "unknown unit") {
		t.Fatalf("a subject checks its exam: %v", ps)
	}
}

func TestSeedChecksExamFields(t *testing.T) {
	cat := testCatalog(t)
	raw, err := os.ReadFile("testdata/subjects/demo.json")
	if err != nil {
		t.Fatal(err)
	}
	extra := strings.Replace(string(raw), `"unit": "waves"`, `"unit": "waves", "points": 2`, 1)
	held := LoadSeed(fstest.MapFS{"demo.json": {Data: []byte(extra)}}, cat, nil)
	if !slices.Equal(held.Held, []string{"demo"}) || !strings.Contains(strings.Join(held.Problems, "\n"), "exam[6].points") {
		t.Fatalf("an unknown exam field holds the file: %+v", held.Problems)
	}
	short := LoadSeed(fstest.MapFS{"a.json": {Data: []byte(`{"id":"aa","title":"A","icon":"a","hue":1,"summary":"s",
		"tracks":[{"id":"main","title":"M"}],"units":[],"exam":[{"q":"q","choices":["a","b"],"answer":0,"why":"w"}]}`)}}, cat, nil)
	if !slices.Equal(short.Held, []string{"aa"}) {
		t.Fatalf("a one-question exam is held: %+v", short)
	}
}

func TestSeedCarriesExam(t *testing.T) {
	s := fixtureSeed(t)
	demo, phys := s.Subjects[0].Subject, s.Subjects[1].Subject
	exam, err := parseExam(demo.Exam)
	if err != nil || len(exam) != 10 || *exam[0].Unit != "counting" || exam[9].Unit != nil {
		t.Fatalf("demo exam: %v %v", exam, err)
	}
	if phys.Exam != "[]" {
		t.Fatalf("no exam is stored as []: %q", phys.Exam)
	}
	// A changed exam brings an unedited subject up to the seed; an edited
	// one keeps its own.
	cur := stateOf(s.Subjects)
	cur.Subjects = slices.Clone(cur.Subjects)
	cur.Subjects[0].Exam = "[]"
	if plan := PlanSeed(s.Subjects, nil, cur); len(plan.PutSubjects) != 1 || plan.PutSubjects[0].Exam != demo.Exam {
		t.Fatalf("unedited: %+v", plan.PutSubjects)
	}
	cur.Subjects[0].Edited = true
	if plan := PlanSeed(s.Subjects, nil, cur); len(plan.PutSubjects) != 0 {
		t.Fatalf("edited: %+v", plan.PutSubjects)
	}
}

// TestMigrationAddsExam applies the migrations to a database that already
// holds a subject from before 0003: it gets an empty exam.
func TestMigrationAddsExam(t *testing.T) {
	db, err := sql.Open("sqlite3", ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	db.SetMaxOpenConns(1) // one connection, so every statement sees the same in-memory database
	run := func(name string) {
		t.Helper()
		body, err := fs.ReadFile(migrations.FS, name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(string(body)); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
	}
	run("0001_core.sql")
	run("0002_content.sql")
	if _, err := db.Exec(`INSERT INTO subjects(id, title, icon, hue, summary, tracks) VALUES ('old', 'Old', 'o', 1, 's', '[]')`); err != nil {
		t.Fatal(err)
	}
	run("0003_exam.sql")
	var exam string
	if err := db.QueryRow("SELECT exam FROM subjects WHERE id = 'old'").Scan(&exam); err != nil || exam != "[]" {
		t.Fatalf("exam %q, %v", exam, err)
	}
}

func TestExamRead(t *testing.T) {
	s := newServer(t, nil, noPost(t))
	all := expect(t, send(t, s, nil, "GET", "/api/subjects", nil, nil), 200).JSON["subjects"].([]any)
	if all[0].(map[string]any)["exam_count"] != 10.0 || all[1].(map[string]any)["exam_count"] != 0.0 {
		t.Fatalf("exam_count: %v", all)
	}
	if one := expect(t, send(t, s, nil, "GET", "/api/subjects/demo", nil, nil), 200).JSON; one["exam_count"] != 10.0 {
		t.Fatalf("exam_count: %v", one["exam_count"])
	}
	got := expect(t, send(t, s, nil, "GET", "/api/exam/demo", nil, nil), 200).JSON
	qs := got["questions"].([]any)
	if got["subject"] != "demo" || got["title"] != "Demo Maths" || len(qs) != 10 {
		t.Fatalf("exam: %v", got)
	}
	first, last := qs[0].(map[string]any), qs[9].(map[string]any)
	keys := slices.Sorted(mapKeys(first))
	if !slices.Equal(keys, []string{"answer", "choices", "q", "unit", "unit_title", "why"}) {
		t.Fatalf("question fields: %v", keys)
	}
	if first["unit"] != "counting" || first["unit_title"] != "Counting" || first["answer"] != 1.0 || len(first["choices"].([]any)) != 3 {
		t.Fatalf("first question: %v", first)
	}
	if last["unit"] != "" || last["unit_title"] != "" {
		t.Fatalf("a question with no unit: %v", last)
	}
	none := expect(t, send(t, s, nil, "GET", "/api/exam/phys", nil, nil), 200)
	if !strings.Contains(none.Body, `"questions":[]`) {
		t.Fatalf("no exam is an empty list: %s", none.Body)
	}
	expect(t, send(t, s, nil, "GET", "/api/exam/nope", nil, nil), 404)
}

func TestExamWrite(t *testing.T) {
	s := newServer(t, map[string]string{"CONTENT_API_TOKEN": testToken}, noPost(t))
	exam := examOf(12, "waves")
	expect(t, send(t, s, nil, "PUT", "/api/exam/demo", nil, exam), 401)
	user := s.SignUp("ann", false)
	expect(t, send(t, s, &user.Client, "PUT", "/api/exam/demo", nil, exam), 403)
	got := expect(t, send(t, s, nil, "PUT", "/api/exam/demo", tokenHeader, exam), 200).JSON
	if qs := got["questions"].([]any); len(qs) != 12 || qs[0].(map[string]any)["unit_title"] != "Waves" {
		t.Fatalf("answer: %v", got)
	}
	admin := s.SignUp("boss", true)
	expect(t, send(t, s, &admin.Client, "PUT", "/api/exam/demo", nil, examOf(11, "")), 200)
	if n := expect(t, send(t, s, nil, "GET", "/api/subjects/demo", nil, nil), 200).JSON; n["exam_count"] != 11.0 || n["edited"] != true {
		t.Fatalf("after a write: %v", n)
	}

	bad := expect(t, send(t, s, nil, "PUT", "/api/exam/demo", tokenHeader, examOf(9, "nope")), 400).JSON
	paths := map[string]bool{}
	for _, p := range bad["problems"].([]any) {
		paths[p.(map[string]any)["path"].(string)] = true
	}
	if !paths["exam"] || !paths["exam[0].unit"] {
		t.Fatalf("problems: %v", bad["problems"])
	}
	extra := []any{map[string]any{"q": "q", "choices": []any{"a", "b"}, "answer": 0, "why": "w", "points": 1}}
	expect(t, send(t, s, nil, "PUT", "/api/exam/demo", tokenHeader, extra), 400)
	expect(t, send(t, s, nil, "PUT", "/api/exam/nope", tokenHeader, examOf(10, "")), 404)

	// A subject write without an exam keeps it; with one, replaces it.
	subject := map[string]any{"title": "Demo", "icon": "∑", "hue": 1, "summary": "s", "tracks": []any{
		map[string]any{"id": "main", "title": "M"}, map[string]any{"id": "side", "title": "S", "from": "counting"}}}
	if v := expect(t, send(t, s, nil, "PUT", "/api/subjects/demo", tokenHeader, subject), 200).JSON; v["exam_count"] != 11.0 {
		t.Fatalf("exam kept: %v", v["exam_count"])
	}
	subject["exam"] = examOf(10, "counting")
	if v := expect(t, send(t, s, nil, "PUT", "/api/subjects/demo", tokenHeader, subject), 200).JSON; v["exam_count"] != 10.0 {
		t.Fatalf("exam replaced: %v", v["exam_count"])
	}
	subject["exam"] = examOf(3, "")
	expect(t, send(t, s, nil, "PUT", "/api/subjects/demo", tokenHeader, subject), 400)

	// An exam question on a unit holds the unit until the exam changes.
	expect(t, send(t, s, nil, "PUT", "/api/exam/demo", tokenHeader, examOf(10, "waves")), 200)
	held := expect(t, send(t, s, nil, "DELETE", "/api/units/demo/waves", tokenHeader, nil), 400)
	if !strings.Contains(held.Body, "exam question 0, 1") {
		t.Fatalf("unit delete: %s", held.Body)
	}
	expect(t, send(t, s, nil, "PUT", "/api/exam/demo", tokenHeader, []any{}), 200)
	expect(t, send(t, s, nil, "DELETE", "/api/units/demo/waves", tokenHeader, nil), 200)
	if n := expect(t, send(t, s, nil, "GET", "/api/subjects/demo", nil, nil), 200).JSON; n["exam_count"] != 0.0 {
		t.Fatal("[] removes the exam")
	}
}

func TestExampleSearchable(t *testing.T) {
	s := newServer(t, nil, noPost(t))
	for _, q := range []string{"bakery", "loaves"} { // title and answer; items were already searched
		res := expect(t, send(t, s, nil, "GET", "/api/search?q="+q, nil, nil), 200).JSON["results"].([]any)
		if len(res) != 1 || res[0].(map[string]any)["lesson"] != "place-value" {
			t.Errorf("%s: %v", q, res)
		}
	}
}

// TestExportMatchesSeedFiles checks the round trip: every unedited fixture
// subject exports byte for byte as its file, the exam included, and a
// subject without an exam has no exam key.
func TestExportMatchesSeedFiles(t *testing.T) {
	s := newServer(t, map[string]string{"CONTENT_API_TOKEN": testToken}, noPost(t))
	for id, file := range map[string]string{"demo": "demo.json", "phys": "physics.json"} {
		want, err := os.ReadFile("testdata/subjects/" + file)
		if err != nil {
			t.Fatal(err)
		}
		got := expect(t, send(t, s, nil, "GET", "/api/export/"+id, nil, nil), 200)
		if got.Body != string(want) {
			t.Errorf("%s: export differs from %s:\n%s", id, file, got.Body)
		}
	}
	expect(t, send(t, s, nil, "PUT", "/api/exam/demo", tokenHeader, examOf(10, "waves")), 200)
	edited := expect(t, send(t, s, nil, "GET", "/api/export/demo", nil, nil), 200)
	var d SubjectDoc
	if err := json.Unmarshal([]byte(edited.Body), &d); err != nil {
		t.Fatal(err)
	}
	if len(d.Exam) != 10 || *d.Exam[0].Unit != "waves" || !strings.Contains(edited.Body, "\n\t\"exam\": [") {
		t.Fatalf("exported exam: %+v", d.Exam)
	}
	if strings.Index(edited.Body, `"exam"`) < strings.Index(edited.Body, `"units"`) {
		t.Fatal("exam sits after units")
	}
	if ps := validateSubjectDoc(d, testCatalog(t)); len(ps) > 0 {
		t.Fatalf("export must pass validation: %v", ps)
	}
	expect(t, send(t, s, nil, "PUT", "/api/exam/demo", tokenHeader, []any{}), 200)
	if empty := expect(t, send(t, s, nil, "GET", "/api/export/demo", nil, nil), 200); strings.Contains(empty.Body, `"exam"`) {
		t.Fatal("an empty exam is left out of the file")
	}
}

// TestEmbeddedExportRoundTrip checks that every valid real subject file
// would export byte for byte as written, so `git diff` after an export
// shows only real edits. Files with problems are left to TestEmbeddedSeed.
func TestEmbeddedExportRoundTrip(t *testing.T) {
	s := LoadSeed(content.Subjects(), testCatalog(t), content.Visuals())
	if s.Err != nil {
		t.Logf("embedded seed unusable: %v", s.Err)
		return
	}
	for _, sub := range s.Subjects {
		want, err := fs.ReadFile(content.Subjects(), sub.Doc.ID+".json")
		if err != nil {
			t.Logf("%s: no file named after the id: %v", sub.Doc.ID, err)
			continue
		}
		got, err := encodeDoc(sub.Doc)
		if err != nil {
			t.Fatal(err)
		}
		if string(got) != string(want) {
			t.Errorf("%s.json would not export byte for byte: write it tab-indented in the key order of FORMAT.md", sub.Doc.ID)
		}
	}
}
