-- Khatma accounts (Cloudflare D1). One row per person; progress is the site's state JSON.
CREATE TABLE IF NOT EXISTS users (
  k TEXT PRIMARY KEY,            -- lower-case name, used to sign in
  name TEXT NOT NULL,            -- name as typed
  salt TEXT NOT NULL,
  pin TEXT NOT NULL,             -- PBKDF2-SHA256 of the 4-digit PIN, never the PIN itself
  state TEXT,                    -- saved progress (JSON)
  updated INTEGER DEFAULT 0,     -- when that progress last changed (ms)
  fails INTEGER DEFAULT 0,       -- wrong PINs in a row
  locked_until INTEGER DEFAULT 0,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tokens (
  t TEXT PRIMARY KEY,            -- SHA-256 of a device's sign-in token
  k TEXT NOT NULL REFERENCES users(k),
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tokens_k ON tokens(k);
