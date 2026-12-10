CREATE TABLE IF NOT EXISTS licenses (
  session_id TEXT PRIMARY KEY,           -- one license per Stripe Checkout Session (no repeat issuance)
  license_key TEXT NOT NULL UNIQUE,
  payment_intent TEXT,
  status TEXT NOT NULL DEFAULT 'active', -- active | revoked (refund)
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lic_pi ON licenses(payment_intent);
CREATE TABLE IF NOT EXISTS activations (
  license_key TEXT NOT NULL, install_id TEXT NOT NULL, created_at INTEGER NOT NULL,
  PRIMARY KEY (license_key, install_id)
);
