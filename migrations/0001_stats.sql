-- Usage counts for the admin dashboard. No message text, names or photos.
-- Chats are identified by a keyed hash of their LINE ID (see src/stats.ts), never the ID itself.

CREATE TABLE chats (
  hash         TEXT PRIMARY KEY,
  kind         TEXT NOT NULL,          -- 'group' | 'room' | 'user'
  joined_day   TEXT,                   -- day Foxi joined (or was added as a friend); NULL if before tracking
  first_seen   TEXT NOT NULL,          -- first day this chat showed up in the stats
  left_day     TEXT,                   -- day Foxi was removed or blocked; NULL while present
  type         TEXT,                   -- /type, e.g. 'factory'
  langs        TEXT,                   -- e.g. 'th,my'
  plan         TEXT NOT NULL DEFAULT 'free',
  last_active  INTEGER                 -- ms since epoch of the last translation
);

CREATE TABLE chat_days (
  day           TEXT NOT NULL,
  hash          TEXT NOT NULL,
  translations  INTEGER NOT NULL DEFAULT 0,
  limit_hit     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, hash)
);

CREATE TABLE pair_days (
  day   TEXT NOT NULL,
  pair  TEXT NOT NULL,                 -- sorted language codes, e.g. 'my+th'
  n     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, pair)
);

CREATE TABLE event_days (
  day   TEXT NOT NULL,
  name  TEXT NOT NULL,                 -- e.g. 'join', 'leave', 'follow', 'unfollow', 'backup_model', 'failed', 'ms_total'
  n     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, name)
);

CREATE INDEX chat_days_hash ON chat_days (hash, day);
