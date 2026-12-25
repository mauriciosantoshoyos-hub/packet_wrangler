-- A subject's final exam: a JSON array of questions in the quiz format, each
-- with an optional unit id. '[]' means the subject has no exam.
ALTER TABLE subjects ADD COLUMN exam TEXT NOT NULL DEFAULT '[]';
