-- Converting diamonds to duel coins: 💎70 → 🪙20 (was 💎10 → 🪙50). Seeds only insert missing keys.
UPDATE config SET value = '{"diamonds":70,"coins":20}' WHERE key = 'diamonds_to_coins';
