-- One immutable tenant scope per physically isolated D1 database.
-- Existing restaurant rows and their foreign keys are preserved without copying PII.
CREATE TABLE restaurant_tenant (
  scope INTEGER PRIMARY KEY CHECK(scope=1),
  tenant_id TEXT NOT NULL UNIQUE CHECK(length(tenant_id) BETWEEN 2 AND 48 AND tenant_id GLOB '[a-z]*' AND tenant_id NOT GLOB '*[^a-z0-9-]*'),
  display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 120),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO restaurant_tenant(scope,tenant_id,display_name)
  SELECT 1,'ember-table',COALESCE((SELECT value FROM settings WHERE key='restaurant_name'),'Ember & Table');
CREATE TRIGGER tenant_scope_no_delete BEFORE DELETE ON restaurant_tenant BEGIN
  SELECT RAISE(ABORT,'tenant_scope_cannot_be_deleted');
END;
-- A new, pristine partition may be assigned an ID once; existing operational data cannot be reassigned.
CREATE TRIGGER tenant_scope_identity_guard BEFORE UPDATE OF tenant_id ON restaurant_tenant
WHEN NEW.tenant_id<>OLD.tenant_id AND (
  OLD.tenant_id<>'ember-table' OR EXISTS(SELECT 1 FROM customer_accounts) OR
  EXISTS(SELECT 1 FROM staff_accounts) OR EXISTS(SELECT 1 FROM auth_identities) OR
  EXISTS(SELECT 1 FROM auth_sessions) OR EXISTS(SELECT 1 FROM auth_challenges) OR
  EXISTS(SELECT 1 FROM customers) OR EXISTS(SELECT 1 FROM orders) OR
  EXISTS(SELECT 1 FROM reservations) OR EXISTS(SELECT 1 FROM inquiries) OR
  EXISTS(SELECT 1 FROM audit_events) OR EXISTS(SELECT 1 FROM auth_security_events))
BEGIN
  SELECT RAISE(ABORT,'tenant_identity_cannot_be_reassigned');
END;
-- Every owned entity belongs to the sole scope in this database. The scope cannot
-- be changed by API payloads; business keys, uniqueness and relations are local
-- to the independently bound database, including overlapping identifiers.
ALTER TABLE branches ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE dining_tables ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE menu_items ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE promotions ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE customers ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE orders ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE order_items ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE payments ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE reservations ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE inquiries ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE reviews ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE settings ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE customer_accounts ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE staff_accounts ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE auth_sessions ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE auth_identities ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE auth_challenges ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE recovery_codes ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE auth_security_events ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE loyalty_ledger ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE order_events ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE receipts ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE audit_events ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
ALTER TABLE rate_limits ADD COLUMN tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1);
CREATE TABLE tenant_memberships (
  scope INTEGER NOT NULL DEFAULT 1 REFERENCES restaurant_tenant(scope) CHECK(scope=1),
  kind TEXT NOT NULL CHECK(kind IN ('customer','staff')),
  subject TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('customer','owner','manager','supervisor','waiter')),
  branch_id TEXT REFERENCES branches(id),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
  PRIMARY KEY(scope,kind,subject),
  CHECK((kind='customer' AND role='customer' AND branch_id IS NULL) OR
    (kind='staff' AND role IN ('owner','manager','supervisor','waiter'))),
  CHECK(active=0 OR role NOT IN ('supervisor','waiter') OR branch_id IS NOT NULL)
);
INSERT INTO tenant_memberships(kind,subject,role)
  SELECT 'customer',id,'customer' FROM customer_accounts;
INSERT INTO tenant_memberships(kind,subject,role,branch_id,active)
  SELECT 'staff',id,role,branch_id,CASE WHEN role IN ('supervisor','waiter') AND branch_id IS NULL THEN 0 ELSE active END FROM staff_accounts;
INSERT INTO tenant_memberships(kind,subject,role) VALUES('staff','owner','owner');
CREATE TRIGGER customer_membership_create AFTER INSERT ON customer_accounts BEGIN
  INSERT INTO tenant_memberships(kind,subject,role) VALUES('customer',NEW.id,'customer');
END;
CREATE TRIGGER customer_membership_delete AFTER DELETE ON customer_accounts BEGIN
  DELETE FROM tenant_memberships WHERE kind='customer' AND subject=OLD.id;
END;
CREATE TRIGGER staff_membership_create AFTER INSERT ON staff_accounts BEGIN
  INSERT INTO tenant_memberships(kind,subject,role,branch_id,active)
  VALUES('staff',NEW.id,NEW.role,NEW.branch_id,CASE WHEN NEW.role IN ('supervisor','waiter') AND NEW.branch_id IS NULL THEN 0 ELSE NEW.active END);
END;
CREATE TRIGGER staff_membership_update AFTER UPDATE OF role,branch_id,active ON staff_accounts BEGIN
  UPDATE tenant_memberships SET role=NEW.role,branch_id=NEW.branch_id,
    active=CASE WHEN NEW.role IN ('supervisor','waiter') AND NEW.branch_id IS NULL THEN 0 ELSE NEW.active END
  WHERE kind='staff' AND subject=NEW.id;
END;
CREATE TRIGGER staff_membership_delete AFTER DELETE ON staff_accounts BEGIN
  DELETE FROM tenant_memberships WHERE kind='staff' AND subject=OLD.id;
END;
CREATE TRIGGER tenant_brand_sync AFTER UPDATE OF value ON settings WHEN NEW.key='restaurant_name' BEGIN
  UPDATE restaurant_tenant SET display_name=NEW.value WHERE scope=1;
END;
CREATE TRIGGER tenant_brand_insert AFTER INSERT ON settings WHEN NEW.key='restaurant_name' BEGIN
  UPDATE restaurant_tenant SET display_name=NEW.value WHERE scope=1;
END;
-- Invitations store only token digests. A manager never learns the invited
-- user's password; membership remains inactive until verified acceptance.
CREATE TABLE staff_invitations (
  token_hash TEXT PRIMARY KEY CHECK(length(token_hash)=64),
  subject TEXT NOT NULL REFERENCES staff_accounts(id),
  issued_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL CHECK(expires_at>created_at),
  revoked_at INTEGER,
  accepted_at INTEGER,
  claim_id TEXT UNIQUE,
  tenant_scope INTEGER NOT NULL DEFAULT 1 CHECK(tenant_scope=1),
  CHECK((accepted_at IS NULL AND claim_id IS NULL) OR (accepted_at IS NOT NULL AND claim_id IS NOT NULL))
);
CREATE UNIQUE INDEX staff_invitation_pending ON staff_invitations(subject) WHERE accepted_at IS NULL AND revoked_at IS NULL;
