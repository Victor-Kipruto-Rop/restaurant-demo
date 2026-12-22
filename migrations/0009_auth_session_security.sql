-- Preserve existing verified sessions while giving each an independent, non-secret management ID.
ALTER TABLE auth_sessions ADD COLUMN session_id TEXT;
ALTER TABLE auth_sessions ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE auth_sessions ADD COLUMN last_seen_at INTEGER NOT NULL DEFAULT 0;
ALTER TABLE auth_sessions ADD COLUMN device TEXT NOT NULL DEFAULT 'Unknown device';
UPDATE auth_sessions SET session_id=lower(hex(randomblob(16))),
 created_at=MAX(0,expires_at-CASE WHEN kind='staff' THEN 28800000 ELSE 2592000000 END),
 last_seen_at=CAST(strftime('%s','now') AS INTEGER)*1000 WHERE session_id IS NULL;
CREATE UNIQUE INDEX auth_sessions_management_id ON auth_sessions(session_id);
CREATE INDEX auth_sessions_active ON auth_sessions(kind,subject,expires_at,last_seen_at);
CREATE TABLE auth_security_events(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 kind TEXT NOT NULL CHECK(kind IN ('customer','staff')),
 subject TEXT NOT NULL,
 event TEXT NOT NULL CHECK(event IN ('sign_in','recovery_sign_in','mfa_enrolled','sign_out','session_revoked','other_sessions_revoked','password_changed','contact_verified','google_linked','google_unlinked','recovery_codes_regenerated','failed_password','staff_access_changed')),
 device TEXT NOT NULL DEFAULT 'Unknown device',
 created_at INTEGER NOT NULL
);
CREATE INDEX auth_security_events_subject ON auth_security_events(kind,subject,created_at DESC,id DESC);
