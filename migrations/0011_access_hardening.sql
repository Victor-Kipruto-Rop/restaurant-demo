-- A control-plane partition cannot be used as a restaurant partition or vice versa.
ALTER TABLE restaurant_tenant ADD COLUMN scope_kind TEXT NOT NULL DEFAULT 'restaurant' CHECK(scope_kind IN ('restaurant','platform'));
CREATE TRIGGER tenant_plane_guard BEFORE UPDATE OF scope_kind,tenant_id ON restaurant_tenant
WHEN (NEW.scope_kind='platform')<>(NEW.tenant_id='platform-control') OR
 (NEW.scope_kind<>OLD.scope_kind AND (OLD.tenant_id<>'ember-table' OR EXISTS(SELECT 1 FROM auth_identities) OR EXISTS(SELECT 1 FROM orders) OR EXISTS(SELECT 1 FROM reservations) OR EXISTS(SELECT 1 FROM customers) OR EXISTS(SELECT 1 FROM staff_accounts)))
BEGIN SELECT RAISE(ABORT,'tenant_plane_mismatch'); END;
CREATE TABLE platform_registry_checks (
  tenant_id TEXT PRIMARY KEY,
  checked_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('ready','unavailable'))
);
CREATE TABLE platform_access_events (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL CHECK(action IN ('overview','verify')),
  tenant_id TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE auth_passkeys (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('customer','staff')),
  subject TEXT NOT NULL,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL CHECK(counter>=0),
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER,
  FOREIGN KEY(kind,subject) REFERENCES auth_identities(kind,subject) ON DELETE CASCADE
);
CREATE TABLE auth_access_events (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('customer','staff')),
  subject TEXT NOT NULL,
  event TEXT NOT NULL CHECK(event IN ('passkey_registered','passkey_verified','passkey_removed','mfa_key_rotated','recovery_requested','assisted_recovery_completed')),
  created_at INTEGER NOT NULL
);
CREATE TABLE auth_webauthn_challenges (
  token_hash TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('customer','staff')),
  subject TEXT,
  session_id TEXT,
  operation TEXT NOT NULL CHECK(operation IN ('register','login')),
  challenge TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
-- Operator-assisted recovery is deliberately unavailable for the bootstrap owner.
CREATE TABLE auth_recovery_requests (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('customer','staff')),
  subject TEXT NOT NULL CHECK(subject<>'owner'),
  contact_column TEXT NOT NULL CHECK(contact_column IN ('email','phone')),
  contact_value TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','denied','completed')),
  requested_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  first_operator TEXT,
  second_operator TEXT,
  ready_at INTEGER,
  completed_claim TEXT,
  CHECK(second_operator IS NULL OR (first_operator IS NOT NULL AND second_operator<>first_operator)),
  FOREIGN KEY(kind,subject) REFERENCES auth_identities(kind,subject) ON DELETE CASCADE
);
