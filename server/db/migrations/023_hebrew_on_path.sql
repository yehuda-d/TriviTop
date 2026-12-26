-- Hebrew goes live (user decision 2026-12-26): the topic is activated (free play and the nightly fill, where
-- review_all keeps new questions waiting for manual review) and takes path level 19 in every world, which was
-- "tech" (tech stays in free play).
UPDATE topics SET is_active = true WHERE slug = 'hebrew';
UPDATE path_levels SET topic_id = (SELECT id FROM topics WHERE slug = 'hebrew')
WHERE idx = 19 AND EXISTS (SELECT 1 FROM topics WHERE slug = 'hebrew');
