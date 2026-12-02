-- 012: add the 'college_purchase' and 'college_revoke' transaction types.
--
--   Local:  wrangler d1 execute aira-credits --file=db/migrations/012_college_purchase_type.sql --local
--   Remote: wrangler d1 execute aira-credits --file=db/migrations/012_college_purchase_type.sql --remote
--
-- MUST BE APPLIED BEFORE the code that writes these types is deployed. Same reason
-- as 008: `type` carries a CHECK constraint, the only writer is the Stripe webhook,
-- and it runs AFTER the card is charged. Code first means a buyer pays $29, D1
-- rejects the grant row, Stripe retries forever, and the College tab stays locked.
--
-- 'college_purchase': the College Pass. amount 0, like report_purchase: the
--   entitlement is the row; /api/access gives 365 days from its created_at.
-- 'college_revoke': written when that payment is refunded. A revoke newer than the
--   purchase ends the pass (see functions/api/access.js).
--
-- SQLite cannot ALTER a CHECK constraint, so the table is rebuilt (pattern of 007
-- and 008). Row ids are copied explicitly: analyze.js keys refunds to row ids.

CREATE TABLE credit_transactions_new (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id         TEXT    NOT NULL REFERENCES customers(stripe_customer_id),
  type                TEXT    NOT NULL CHECK(type IN ('purchase', 'deduct', 'free_grant', 'overdraft', 'refund', 'dispute_lock', 'dispute_release', 'report_unlock', 'report_purchase', 'college_purchase', 'college_revoke')),
  amount              INTEGER NOT NULL,
  raw_tokens          INTEGER,
  stripe_session_id   TEXT,
  created_at          INTEGER NOT NULL DEFAULT (unixepoch())
);

INSERT INTO credit_transactions_new (id, customer_id, type, amount, raw_tokens, stripe_session_id, created_at)
  SELECT id, customer_id, type, amount, raw_tokens, stripe_session_id, created_at
  FROM credit_transactions;

DROP TABLE credit_transactions;
ALTER TABLE credit_transactions_new RENAME TO credit_transactions;

CREATE INDEX IF NOT EXISTS idx_txn_customer ON credit_transactions(customer_id);
CREATE INDEX IF NOT EXISTS idx_txn_type     ON credit_transactions(type, created_at);
