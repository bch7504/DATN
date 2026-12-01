-- Existing users retain access; newly provisioned accounts need an Admin grant.
ALTER TABLE app.users ADD COLUMN ai_enabled boolean NOT NULL DEFAULT false;
UPDATE app.users SET ai_enabled = true;
