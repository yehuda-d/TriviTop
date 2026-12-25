-- Israeli songs go live (user decision 2026-12-25): the topic is activated (free play and the nightly fill)
-- and takes path level 6 in every world, which was "code" (code stays in free play).
-- The hebrew topic stays inactive for now.
UPDATE topics SET is_active = true WHERE slug = 'israeli-songs';
UPDATE path_levels SET topic_id = (SELECT id FROM topics WHERE slug = 'israeli-songs')
WHERE idx = 6 AND EXISTS (SELECT 1 FROM topics WHERE slug = 'israeli-songs');
