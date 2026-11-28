CREATE TABLE IF NOT EXISTS cheese_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  username_lower TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  game_state JSONB NOT NULL,
  rating INTEGER NOT NULL DEFAULT 1200,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cheese_sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES cheese_users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cheese_sessions_user_id ON cheese_sessions(user_id);

CREATE TABLE IF NOT EXISTS cheese_leaderboard (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 1200,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  is_bot BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO cheese_leaderboard (id, name, rating, wins, losses, draws, is_bot) VALUES
  ('bot_omega', '매그너스 [AI]', 2400, 148, 6, 12, TRUE),
  ('bot_athena', '빅터 [AI]', 2000, 112, 18, 15, TRUE),
  ('bot_kaspa', '소피아 [AI]', 1600, 84, 31, 9, TRUE),
  ('bot_hans', '다니엘 [AI]', 1200, 52, 44, 11, TRUE),
  ('bot_elena', '엘레나 [AI]', 800, 29, 55, 6, TRUE),
  ('bot_martin', '마틴 [AI]', 400, 11, 78, 4, TRUE)
ON CONFLICT (id) DO NOTHING;
