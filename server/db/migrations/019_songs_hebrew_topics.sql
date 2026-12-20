-- Two new regular topics (user decision 2026-12-20): Israeli songs and Hebrew language/idioms.
-- They start inactive (hidden from free play and from the nightly fill) until their first questions are
-- generated and reviewed; a later migration activates them and puts them on path levels 6 and 19.
-- prompt_name is what the question generator is told the topic is about.
INSERT INTO topics (slug, name_he, icon, sort, is_active, prompt_name) VALUES
  ('israeli-songs', 'שירים ישראליים', '🎤', 21, false,
   'שירים ישראליים מכל התקופות והז''אנרים (שירי ארץ ישראל, פופ, רוק, מזרחית, להקות צבאיות, היפ הופ, אירוויזיון, שירי ילדים): זמרים, להקות, כותבים ומלחינים, שנים ואירועים. בערך רבע מהשאלות יהיו "השלם את השורה" משיר מוכר מאוד: מצטטים חצי שורה אחת בלבד, והתשובה היא ההמשך הישיר שלה (לא יותר משורה). ציטוט רק כשאתה בטוח במילים המדויקות'),
  ('hebrew', 'עברית וביטויים', '💬', 22, false,
   'השפה העברית: פירוש ניבים, ביטויים ופתגמים, מקור של מילים וביטויים, סלנג ישראלי, מילים נרדפות והפכים, ומילים שהאקדמיה ללשון העברית חידשה')
ON CONFLICT (slug) DO NOTHING;
