DELETE FROM question_reports a USING question_reports b
  WHERE a.id > b.id AND a.user_id = b.user_id AND a.question_id = b.question_id;
ALTER TABLE question_reports ADD CONSTRAINT question_reports_user_question_key UNIQUE (user_id, question_id);
