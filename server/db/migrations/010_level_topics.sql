-- Every path level gets its own topic (mixed levels move to a future daily challenge): same rotation as seed-path.
UPDATE path_levels l SET topic_id = (
  SELECT id FROM topics WHERE is_active ORDER BY sort
  OFFSET (((l.world - 1) * 20 + l.idx - 1) % (SELECT count(*) FROM topics WHERE is_active)) LIMIT 1
) WHERE l.topic_id IS NULL;
