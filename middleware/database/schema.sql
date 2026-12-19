CREATE TABLE IF NOT EXISTS subscriptions (
    email TEXT PRIMARY KEY,
    request_mode TEXT NOT NULL,
    preferred_seat TEXT,
    preferred_zone TEXT,
    group_size INTEGER,
    adjacent INTEGER,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    timezone TEXT NOT NULL,
    enabled INTEGER DEFAULT 1,
    verified INTEGER DEFAULT 0,
    last_match_key TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS seat_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    snapshot_id TEXT NOT NULL,
    seat_id TEXT NOT NULL,
    zone TEXT NOT NULL,
    status TEXT NOT NULL,
    recorded_at INTEGER NOT NULL,
    UNIQUE(snapshot_id, seat_id)
);

CREATE INDEX IF NOT EXISTS idx_history_recorded_at
ON seat_history(recorded_at);

CREATE INDEX IF NOT EXISTS idx_history_seat_time
ON seat_history(seat_id, recorded_at);
