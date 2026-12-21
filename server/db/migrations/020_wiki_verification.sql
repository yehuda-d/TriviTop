-- Wikipedia-backed fact checking (user decision 2026-12-21). Gemini's memory of Israeli songs is unreliable,
-- so for topics with verify_source = 'wiki' the verifier only approves questions that Hebrew Wikipedia backs.
ALTER TABLE topics ADD COLUMN verify_source text;
-- Questions Wikipedia cannot check (song lyrics) are saved inactive with needs_review = true, for a manual check.
ALTER TABLE questions ADD COLUMN needs_review boolean NOT NULL DEFAULT false;

UPDATE topics SET verify_source = 'wiki', prompt_name =
  'שירים ישראליים מכל התקופות והז''אנרים (שירי ארץ ישראל, פופ, רוק, מזרחית, להקות צבאיות, היפ הופ, אירוויזיון, שירי ילדים): זמרים, להקות, כותבים ומלחינים, שנים, פסטיבלים ואירוויזיון. כתוב את שם השיר במירכאות. רק ברמה קלה: בערך רבע מהשאלות יהיו "השלם את השורה" משיר מוכר מאוד – חצי שורה אחת בשאלה, וההמשך הישיר שלה בתשובה; ציטוט רק כשאתה בטוח במילים המדויקות'
WHERE slug = 'israeli-songs';
