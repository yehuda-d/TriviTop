INSERT INTO config (key, value) VALUES
  ('start_diamonds', '100'),
  ('stars_thresholds', '[6,8,10]'),
  ('path_diamonds_by_stars', '[0,5,10,20]'),
  ('path_xp_per_correct', '10'),
  ('free_xp_per_correct', '5'),
  ('free_diamonds_per_correct', '0.5'),
  ('quiz_length', '10'),
  ('question_seconds', '30')
ON CONFLICT (key) DO NOTHING;
