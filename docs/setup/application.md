# SeatSense Application Setup

For the complete integrated system, follow the Getting Started
section in the [root README](../../README.md).

## Standalone Application Testing

The standalone export is:

application/automation/SeatSense_Flows.json

Import this file into an isolated Node-RED instance with these modules:

- @flowfuse/node-red-dashboard@1.41.0
- node-red-node-sqlite@3.0.0
- node-red-node-email@5.5.2

Use a separate writable SQLite database for standalone testing.

Initialize subscriptions and seat history using the database Inject nodes.

The standalone test inputs include:

- Test 8 Seats
- Test Seat 2 Released
- Test Zone A Full
- Test Unknown Seat

These inputs are disabled automatically in the generated integrated flow
so they cannot overwrite live MQTT readings.

## Notifications

Use demo.student@example.invalid for the shared demo.
Real SMTP delivery is disabled. Inspect Matched Email Results in Debug.

## Automated Tests

```powershell
node application/tests/test_application.cjs
python application/tests/test_analytics.py
```

See [test results](../../application/tests/TEST_RESULTS.md).
