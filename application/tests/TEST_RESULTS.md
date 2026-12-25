# SeatSense Testing and Validation

## Automated Regression Tests

Run from the repository root:

```powershell
node middleware/tests/test-multidevice.cjs
node application/tests/test_application.cjs
node application/tests/test_admin_portal.cjs
python application/tests/test_analytics.py
```

## Results

**30 of 30 automated checks passed.**

### Middleware — 7/7

- [x] Four devices and eight seats.
- [x] Incorrect seat ownership rejected.
- [x] Isolated device failure.
- [x] Heartbeat alone does not restore seats.
- [x] Recovery requires fresh readings.
- [x] Independent heartbeat timeout.
- [x] Isolated sensor fault and recovery.

### Application Logic — 12/12

- [x] Baseline occupancy calculation.
- [x] Seat release notification.
- [x] Adjacent group matching.
- [x] Specific seat matching.
- [x] Any available seat matching.
- [x] Disabled and unverified subscriptions ignored.
- [x] Schedule restriction.
- [x] Overnight notification window.
- [x] Unchanged snapshot suppression.
- [x] Full-zone detection and recommendation.
- [x] Unknown state handling.
- [x] Demo SMTP isolation.

### Admin Portal — 2/2

- [x] Unauthenticated analytics requests and invalid passwords are rejected.
- [x] Valid admin login opens the dashboard; logout invalidates the session.

### SQLite and Analytics — 9/9

- [x] Database initialization.
- [x] Subscription insertion and update.
- [x] Eight records per snapshot and duplicate prevention.
- [x] Historical occupancy statistics.
- [x] Estimated seat usage duration.
- [x] Occupancy trend and zone statistics.
- [x] Incomplete snapshots excluded from historical KPIs.
- [x] Partial occupancy and offline state.
- [x] True zero occupancy when all seats are available.

## Observed Integration Results

| Scenario | Observed Result |
|---|---|
| Four Wokwi devices | Eight seats monitored |
| Mixed occupancy | Four available and four occupied |
| Normal occupancy | 50% |
| Device interruption | Only affected seats become UNKNOWN |
| Device recovery | Fresh readings restore affected seats |
| Database integrity | SQLite quick_check returned ok |
| Duplicate history | No duplicate snapshot-seat records found |
| Subscription | Active demo subscription persisted |
| Availability notification | Matched Email Results generated |
| Historical analytics | Complete snapshots used for occupancy KPIs |
| All devices offline | Admin trend displays No data |

## Scope and Limitations

Automated checks execute application logic and isolated database queries.
End-to-end checks were performed using the integrated Wokwi and Node-RED simulation.

Real SMTP delivery, production security, physical sensor validation,
durable exactly-once notifications, and installation on another machine
are outside the completed integration verification.

The updated standalone MQTT example has not been compiled separately.
