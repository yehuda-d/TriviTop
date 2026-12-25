-- Israeli songs go live (user decision 2026-12-25): the topic is activated (free play and the nightly fill)
-- and takes path level 6 in every world, which was "code" (code stays in free play).
-- review_all: every new generated question in the topic waits for manual review, even after the Wikipedia check
-- (about a third of the Wikipedia-checked song questions still had mistakes). The hebrew topic stays inactive.
ALTER TABLE topics ADD COLUMN review_all boolean NOT NULL DEFAULT false;
UPDATE topics SET review_all = true WHERE slug IN ('israeli-songs', 'hebrew');
UPDATE topics SET is_active = true WHERE slug = 'israeli-songs';
UPDATE path_levels SET topic_id = (SELECT id FROM topics WHERE slug = 'israeli-songs')
WHERE idx = 6 AND EXISTS (SELECT 1 FROM topics WHERE slug = 'israeli-songs');
