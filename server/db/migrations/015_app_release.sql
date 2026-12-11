-- The app build of each device (sent with its push token), so update notices skip devices that are already up to date.
ALTER TABLE push_tokens ADD COLUMN build int;
