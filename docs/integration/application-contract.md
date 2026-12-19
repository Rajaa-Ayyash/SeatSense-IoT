# Middleware-to-Application Contract

## Integration Method

Node-RED Link Out and Link In nodes within the same runtime.

## Output Format

The middleware publishes a complete seat snapshot in msg.payload.

```json
[
  {"seatId": "S1", "status": "AVAILABLE"},
  {"seatId": "S2", "status": "OCCUPIED"},
  {"seatId": "S3", "status": "AVAILABLE"},
  {"seatId": "S4", "status": "OCCUPIED"},
  {"seatId": "S5", "status": "OCCUPIED"},
  {"seatId": "S6", "status": "AVAILABLE"},
  {"seatId": "S7", "status": "UNKNOWN"},
  {"seatId": "S8", "status": "AVAILABLE"}
]
```

## Output Rules

- Always include exactly eight unique seats.
- Seat IDs must range from S1 to S8.
- Valid states: AVAILABLE, OCCUPIED, UNKNOWN.
- Initialize unverified seats as UNKNOWN.
- Emit immediately when any seat state changes.
- Emit a periodic snapshot every 30 seconds.
- Repeated sensor readings refresh freshness without creating
  duplicate state-change events.

## Shared Database

Both components use the same SQLite database.

Middleware responsibilities:

- Device records.
- Current seat states.
- Connectivity and freshness tracking.

Application responsibilities:

- Subscription management.
- Historical analytics.
- Notifications.

Historical storage ownership and final database schema must be
confirmed before integration to prevent duplicate records.

## Integration Status

Pending implementation and end-to-end testing.
