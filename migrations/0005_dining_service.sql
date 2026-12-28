ALTER TABLE staff_accounts RENAME TO staff_accounts_previous;
CREATE TABLE staff_accounts(id TEXT PRIMARY KEY,username TEXT NOT NULL UNIQUE COLLATE NOCASE,name TEXT NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('manager','supervisor','waiter')),branch_id TEXT REFERENCES branches(id),active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
INSERT INTO staff_accounts(id,username,name,password_hash,role,active,created_at) SELECT id,username,name,password_hash,CASE role WHEN 'manager' THEN 'manager' WHEN 'finance' THEN 'supervisor' ELSE 'waiter' END,active,created_at FROM staff_accounts_previous;
DROP TABLE staff_accounts_previous;
ALTER TABLE dining_tables ADD COLUMN qr_token TEXT;
UPDATE dining_tables SET qr_token=lower(hex(randomblob(24))) WHERE qr_token IS NULL;
CREATE UNIQUE INDEX dining_qr ON dining_tables(qr_token);
CREATE TRIGGER assign_table_qr AFTER INSERT ON dining_tables WHEN NEW.qr_token IS NULL BEGIN
 UPDATE dining_tables SET qr_token=lower(hex(randomblob(24))) WHERE id=NEW.id;
END;
ALTER TABLE orders ADD COLUMN party_size INTEGER NOT NULL DEFAULT 1 CHECK(party_size BETWEEN 1 AND 30);
ALTER TABLE orders ADD COLUMN party_names TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN waiter_id TEXT REFERENCES staff_accounts(id);
ALTER TABLE orders ADD COLUMN served_at TEXT;
ALTER TABLE orders ADD COLUMN tip INTEGER NOT NULL DEFAULT 0 CHECK(tip>=0);
ALTER TABLE orders ADD COLUMN selected_method TEXT;
ALTER TABLE orders ADD COLUMN receipt_channel TEXT NOT NULL DEFAULT 'screen' CHECK(receipt_channel IN ('screen','sms','whatsapp','email'));
ALTER TABLE orders ADD COLUMN receipt_destination TEXT;
ALTER TABLE orders ADD COLUMN cash_requested INTEGER NOT NULL DEFAULT 0 CHECK(cash_requested IN (0,1));
ALTER TABLE payments ADD COLUMN method TEXT NOT NULL DEFAULT 'mpesa' CHECK(method IN ('mpesa','card','cash'));
ALTER TABLE payments ADD COLUMN checkout_url TEXT;
ALTER TABLE reviews ADD COLUMN service_rating INTEGER CHECK(service_rating BETWEEN 1 AND 5);
CREATE TABLE order_events(id INTEGER PRIMARY KEY AUTOINCREMENT,order_id TEXT NOT NULL REFERENCES orders(id),event TEXT NOT NULL,actor TEXT NOT NULL,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX order_events_order ON order_events(order_id,id);
CREATE TABLE receipts(id TEXT PRIMARY KEY,order_id TEXT NOT NULL UNIQUE REFERENCES orders(id),access_token TEXT NOT NULL UNIQUE,number TEXT NOT NULL UNIQUE,amount INTEGER NOT NULL,tip INTEGER NOT NULL,method TEXT NOT NULL,channel TEXT NOT NULL, destination TEXT,delivery_status TEXT NOT NULL DEFAULT 'not_requested' CHECK(delivery_status IN ('not_requested','pending','sending','submitted','review')),provider_id TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TRIGGER order_received_event AFTER INSERT ON orders BEGIN
 INSERT INTO order_events(order_id,event,actor) VALUES(NEW.id,'received','customer');
END;
CREATE TRIGGER order_status_event AFTER UPDATE OF status ON orders WHEN NEW.status<>OLD.status BEGIN
 INSERT INTO order_events(order_id,event,actor) VALUES(NEW.id,NEW.status,'staff');
END;
CREATE TRIGGER order_service_event AFTER UPDATE OF served_at ON orders WHEN NEW.served_at IS NOT NULL AND OLD.served_at IS NULL BEGIN
 INSERT INTO order_events(order_id,event,actor) VALUES(NEW.id,'served',COALESCE(NEW.waiter_id,'staff'));
END;
CREATE TRIGGER receipt_generate AFTER UPDATE OF payment_status ON orders WHEN NEW.payment_status='paid' AND OLD.payment_status<>'paid' BEGIN
 INSERT OR IGNORE INTO receipts(id,order_id,access_token,number,amount,tip,method,channel,destination,delivery_status) VALUES(lower(hex(randomblob(16))),NEW.id,lower(hex(randomblob(32))),'ET-'||upper(substr(NEW.id,1,8))||'-'||upper(substr(NEW.id,10,4)),NEW.total+NEW.tip,NEW.tip,COALESCE(NEW.selected_method,'mpesa'),NEW.receipt_channel,NEW.receipt_destination,CASE WHEN NEW.receipt_channel='screen' THEN 'not_requested' ELSE 'pending' END);
 INSERT INTO order_events(order_id,event,actor) VALUES(NEW.id,'paid','system');
END;
CREATE TRIGGER table_order_auto_close AFTER UPDATE OF payment_status ON orders WHEN NEW.mode='dine-in' AND NEW.served_at IS NOT NULL AND NEW.payment_status='paid' AND NEW.status<>'completed' BEGIN
 UPDATE orders SET status='completed' WHERE id=NEW.id;
END;
CREATE INDEX orders_waiter_status ON orders(waiter_id,status);
CREATE INDEX receipts_outbox ON receipts(delivery_status,created_at);
