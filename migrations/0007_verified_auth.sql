CREATE TABLE auth_identities(kind TEXT NOT NULL CHECK(kind IN ('customer','staff')),subject TEXT NOT NULL,email TEXT COLLATE NOCASE,phone TEXT,email_verified INTEGER NOT NULL DEFAULT 0,phone_verified INTEGER NOT NULL DEFAULT 0,google_sub TEXT,mfa_cipher TEXT,last_totp INTEGER NOT NULL DEFAULT -1,PRIMARY KEY(kind,subject),UNIQUE(kind,email),UNIQUE(kind,phone),UNIQUE(kind,google_sub));
CREATE TABLE auth_challenges(id TEXT PRIMARY KEY,kind TEXT NOT NULL,subject TEXT,stage TEXT NOT NULL,data TEXT NOT NULL,otp_hash TEXT,expires_at INTEGER NOT NULL,attempts INTEGER NOT NULL DEFAULT 0);
CREATE INDEX auth_challenge_expiry ON auth_challenges(expires_at);
CREATE TABLE recovery_codes(kind TEXT NOT NULL,subject TEXT NOT NULL,code_hash TEXT NOT NULL,PRIMARY KEY(kind,subject,code_hash));
ALTER TABLE auth_sessions ADD COLUMN mfa_verified INTEGER NOT NULL DEFAULT 0;
DELETE FROM auth_sessions;
