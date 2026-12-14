CREATE TABLE game_scores (
  telegram_id INTEGER PRIMARY KEY,
  public_id TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL,
  meters INTEGER NOT NULL CHECK (meters > 0),
  course TEXT NOT NULL,
  achieved_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX game_scores_order ON game_scores (meters DESC, achieved_at ASC, public_id ASC);
