ALTER TABLE payments RENAME TO payments_previous;
CREATE TABLE payments(id TEXT PRIMARY KEY,order_id TEXT NOT NULL REFERENCES orders(id),provider_reference TEXT UNIQUE,callback_token TEXT NOT NULL UNIQUE,amount INTEGER NOT NULL,phone TEXT NOT NULL,channel_id INTEGER NOT NULL,status TEXT NOT NULL CHECK(status IN ('initiating','queued','paid','failed','review')),receipt TEXT UNIQUE,last_error TEXT,last_checked_at INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
INSERT INTO payments SELECT * FROM payments_previous;
DROP TABLE payments_previous;
CREATE UNIQUE INDEX payments_one_active ON payments(order_id) WHERE status IN ('initiating','queued','paid','review');
CREATE INDEX payments_order_date ON payments(order_id,created_at);
CREATE INDEX payment_phone_time ON payments(phone,created_at);
