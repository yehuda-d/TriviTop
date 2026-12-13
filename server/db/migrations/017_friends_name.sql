-- Show the English title next to "חברים" so it's clear it's the TV series, not just "friends".
UPDATE topics SET name_he = 'חברים (Friends)' WHERE slug = 'friends';
