# Middleware-to-Application Contract

## Integration Method

Node-RED Link Out and Link In nodes connect the Central State Manager
to Calculate Seat Occupancy within the integrated runtime.

## Data Format

A complete array of exactly eight unique seats is provided in msg.payload.

```json
[
  {"seatId":"S1","status":"AVAILABLE"},
  {"seatId":"S2","status":"OCCUPIED"},
  {"seatId":"S3","status":"AVAILABLE"},
  {"seatId":"S4","status":"OCCUPIED"},
  {"seatId":"S5","status":"UNKNOWN"},
  {"seatId":"S6","status":"UNKNOWN"},
  {"seatId":"S7","status":"UNKNOWN"},
  {"seatId":"S8","status":"UNKNOWN"}
]
```

## Processing Rules

- Every snapshot contains seats S1 through S8.
- Allowed states: AVAILABLE, OCCUPIED, UNKNOWN.
- Missing and invalid readings are treated as UNKNOWN.
- Snapshots are generated on state changes and every 30 seconds.
- Repeated readings refresh freshness without duplicate state transitions.
- UNKNOWN is never considered available.

## Database Ownership

The Central State Manager maintains current device and seat state
in Node-RED runtime memory.

The application persists historical snapshots and subscriptions
in the shared SQLite database.

The history writer uses a unique snapshot_id and seat_id combination
to prevent duplicate records.

Schema: middleware/database/schema.sql

## Integration Status

Implemented and validated using four simulated ESP32 devices.

Generated integrated flow: integration/complete-flows.json
