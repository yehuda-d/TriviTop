-- "Complete the line" questions at every difficulty (user decision 2026-12-21). Gemini invents many lyrics, so
-- a lyric question is kept only if Hebrew Wikisource confirms it or two other models complete the line the same
-- way blind; it is then still saved inactive (needs_review) for a manual check. review_note says which check passed.
ALTER TABLE questions ADD COLUMN review_note text;

UPDATE topics SET prompt_name =
  'שירים ישראליים מכל התקופות והז''אנרים (שירי ארץ ישראל, פופ, רוק, מזרחית, להקות צבאיות, היפ הופ, אירוויזיון, שירי ילדים): זמרים, להקות, כותבים ומלחינים, שנים, פסטיבלים ואירוויזיון. כתוב את שם השיר במירכאות. '
  || 'בערך רבע מהשאלות יהיו "השלם את השורה", בדיוק בתבנית: השלם את השורה מתוך "שם השיר": ''תחילת השורה...'' – לפחות 3 מילים מתחילת שורה אמיתית, והתשובה היא ההמשך הישיר שלה (2 עד 6 מילים, בלי לחזור על מילים מהשאלה). '
  || 'ברמה קלה – הפזמון או השורה המוכרת ביותר של שיר מוכר מאוד; ברמה בינונית – שורה מתוך בית (לא הפזמון) של שיר מוכר; '
  || 'ברמה קשה – שירים ותיקים או שירי משוררים שהולחנו (ביאליק, רחל, טשרניחובסקי, לאה גולדברג, אלתרמן). '
  || 'ציטוט רק כשאתה בטוח במילים המדויקות; התשובות השגויות באותו אורך ובאותו סגנון כמו הנכונה'
WHERE slug = 'israeli-songs';
