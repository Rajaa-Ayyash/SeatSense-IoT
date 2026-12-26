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


CREATE TABLE IF NOT EXISTS telemetry_archive (
  device_id TEXT NOT NULL,
  boot_id TEXT NOT NULL,
  seq INTEGER NOT NULL,
  seat_id TEXT NOT NULL,
  zone TEXT NOT NULL,
  state TEXT NOT NULL,
  capture_uptime_ms INTEGER NOT NULL,
  first_age_ms INTEGER NOT NULL,
  estimated_captured_at INTEGER NOT NULL,
  received_at INTEGER NOT NULL,
  offline_at_capture INTEGER NOT NULL,
  delayed INTEGER NOT NULL,
  reported_dropped INTEGER NOT NULL,
  PRIMARY KEY (device_id, boot_id, seq)
);
CREATE INDEX IF NOT EXISTS idx_telemetry_archive_received ON telemetry_archive(received_at);
CREATE INDEX IF NOT EXISTS idx_telemetry_archive_delayed ON telemetry_archive(delayed, received_at);
