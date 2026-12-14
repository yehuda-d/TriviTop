-- Flags had only 43 medium questions (107 hard), so long medium games ran out of them.
-- Move 20 well-known hard flags to medium (approved by the user 2026-12-14).
UPDATE questions SET difficulty = 2
WHERE difficulty = 3
  AND topic_id = (SELECT id FROM topics WHERE slug = 'flags')
  AND correct_answer IN (
    'לבנון', 'איחוד האמירויות הערביות', 'סוריה', 'הונגריה', 'צ׳כיה',
    'קרואטיה', 'איסלנד', 'ג׳מייקה', 'קוריאה הצפונית', 'נפאל',
    'סינגפור', 'אורוגוואי', 'רומניה', 'בולגריה', 'טוניסיה',
    'קטאר', 'אלבניה', 'הוותיקן', 'קמבודיה', 'בנגלדש'
  );
