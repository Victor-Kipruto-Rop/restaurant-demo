CREATE TABLE customer_accounts(id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE staff_accounts(id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('manager','kitchen','frontdesk','finance')), active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE auth_sessions(token_hash TEXT PRIMARY KEY, subject TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('customer','staff')), expires_at INTEGER NOT NULL);
CREATE INDEX auth_sessions_subject ON auth_sessions(kind,subject);
CREATE TABLE audit_events(id TEXT PRIMARY KEY, actor TEXT NOT NULL, role TEXT NOT NULL, action TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
ALTER TABLE orders ADD COLUMN account_id TEXT REFERENCES customer_accounts(id);
ALTER TABLE orders ADD COLUMN loyalty_spent INTEGER NOT NULL DEFAULT 0 CHECK(loyalty_spent>=0);
ALTER TABLE orders ADD COLUMN customer_name TEXT;
ALTER TABLE orders ADD COLUMN customer_phone TEXT;
ALTER TABLE reservations ADD COLUMN account_id TEXT REFERENCES customer_accounts(id);
CREATE INDEX orders_account ON orders(account_id,created_at);
CREATE INDEX reservations_account ON reservations(account_id,created_at);
CREATE TABLE loyalty_ledger(id INTEGER PRIMARY KEY AUTOINCREMENT, account_id TEXT NOT NULL REFERENCES customer_accounts(id), order_id TEXT NOT NULL REFERENCES orders(id), kind TEXT NOT NULL CHECK(kind IN ('earned','redeemed','released')), points INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(order_id,kind));
CREATE INDEX loyalty_account ON loyalty_ledger(account_id);
CREATE TRIGGER loyalty_validate BEFORE INSERT ON orders WHEN NEW.loyalty_spent>0 BEGIN
 SELECT CASE WHEN NEW.account_id IS NULL OR NEW.loyalty_spent > COALESCE((SELECT SUM(points) FROM loyalty_ledger WHERE account_id=NEW.account_id),0) OR NEW.loyalty_spent>NEW.subtotal/5 THEN RAISE(ABORT,'loyalty_balance_invalid') END;
END;
CREATE TRIGGER loyalty_debit AFTER INSERT ON orders WHEN NEW.loyalty_spent>0 BEGIN
 INSERT INTO loyalty_ledger(account_id,order_id,kind,points) VALUES(NEW.account_id,NEW.id,'redeemed',-NEW.loyalty_spent);
END;
CREATE TRIGGER loyalty_release AFTER UPDATE OF status ON orders WHEN NEW.status='cancelled' AND NEW.account_id IS NOT NULL AND NEW.loyalty_spent>0 BEGIN
 INSERT OR IGNORE INTO loyalty_ledger(account_id,order_id,kind,points) VALUES(NEW.account_id,NEW.id,'released',NEW.loyalty_spent);
END;
CREATE TRIGGER loyalty_earn AFTER UPDATE OF status,payment_status ON orders WHEN NEW.status='completed' AND NEW.payment_status='paid' AND NEW.account_id IS NOT NULL AND NEW.total>=100 BEGIN
 INSERT OR IGNORE INTO loyalty_ledger(account_id,order_id,kind,points) VALUES(NEW.account_id,NEW.id,'earned',NEW.total/100);
END;
UPDATE settings SET value='Members earn 1 point per KSh 100 on completed verified paid orders. Each point gives KSh 1 off, up to 20% of the food subtotal. Sign in to earn or redeem. Cancelled orders return reserved points.' WHERE key='loyalty';
