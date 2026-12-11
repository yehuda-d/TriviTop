-- Diamonds were too easy to spend freely: raise what they buy. Seeds only insert missing keys,
-- so existing rows are updated here (a fresh database gets the same values from the seeds).
UPDATE config SET value = '30' WHERE key = 'hint_cost';
UPDATE config SET value = '50' WHERE key = 'skip_cost';
UPDATE config SET value = '80' WHERE key = 'reveal_cost';
UPDATE config SET value = '50' WHERE key = 'revive_cost';
UPDATE config SET value = '300' WHERE key = 'special_topic_cost';
