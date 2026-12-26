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

---

## Historical Availability Fallback Testing

**Test Date:** 26 December 2026

**Feature Branch:** `feature/historical-fallback`

### Automated Historical Estimation Tests

| ID | Test Scenario | Result |
|---|---|---|
| HF-01 | Insufficient history does not generate artificial percentages | PASS |
| HF-02 | Complete snapshots produce correct availability and historical free-seat frequency | PASS |
| HF-03 | Unknown, incomplete, incorrectly assigned, old, and future snapshots are excluded | PASS |
| HF-04 | Repeated snapshots within a five-minute bucket are counted once | PASS |
| HF-05 | Same-weekday and same-hour historical patterns receive priority when sufficient samples exist | PASS |
| HF-06 | Fully occupied historical samples do not recommend a zone | PASS |

**Result: 6/6 PASSED**

### Automated Student Snapshot Tests

| ID | Test Scenario | Result |
|---|---|---|
| SS-01 | Live and partial modes preserve confirmed data without querying history | PASS |
| SS-02 | All unknown seats activate historical estimation without creating confirmed availability or alerts | PASS |
| SS-03 | Node-RED API failure activates historical fallback | PASS |
| SS-04 | Invalid live snapshots do not create false confirmed availability | PASS |
| SS-05 | Insufficient history and database errors produce an unavailable state | PASS |
| SS-06 | Historical cache expiration and immediate recovery to live or partial mode | PASS |

**Result: 6/6 PASSED**

### Manual End-to-End Testing

Environment:

- Four ESP32 devices simulated using Wokwi.
- Mosquitto MQTT broker.
- Integrated Node-RED middleware.
- SQLite historical database.
- Authenticated SeatSense student portal.

| ID | Scenario | Observed Result | Status |
|---|---|---|---|
| E2E-HF-01 | All ESP32 devices stopped | HISTORICAL mode activated and all seats remained UNKNOWN | PASS |
| E2E-HF-02 | Only ESP32-01 restarted | PARTIAL mode restored S1 and S2 while six seats remained UNKNOWN | PASS |
| E2E-HF-03 | All four ESP32 devices restarted | Live seat map restored all eight confirmed seat statuses | PASS |
| E2E-HF-04 | All four devices stopped again | Historical estimation returned automatically | PASS |
| E2E-HF-05 | Node-RED service stopped | Student portal remained accessible and HISTORICAL mode reported LIVE_DATA_UNAVAILABLE | PASS |
| E2E-HF-06 | Node-RED and ESP32 devices restarted | Confirmed live availability was restored | PASS |
| E2E-HF-07 | New historical snapshots collected | Historical sample count and zone estimates were updated | PASS |

### Observed Historical Estimation Results

| Metric | Initial Test | Subsequent Test |
|---|---:|---:|
| Historical sampled windows | 12 | 14 |
| Represented days | 3 | 3 |
| Zone A estimated availability | 56.3% | 58.9% |
| Zone B estimated availability | 50% | 50% |
| Recommended zone | Zone A | Zone A |

These values represent observed historical test data
and are not guaranteed future seat availability.

### Regression Testing Summary

| Test Suite | Passed | Failed |
|---|---:|---:|
| Multi-device middleware | 7 | 0 |
| Application logic | 12 | 0 |
| Admin portal | 2 | 0 |
| SQLite analytics | 9 | 0 |
| Historical fallback | 6 | 0 |
| Student snapshot provider | 6 | 0 |
| Total | 42 | 0 |

**Overall Automated Test Result: 42/42 PASSED**

### Integration Validation

- JavaScript syntax validation: PASSED.
- Integrated Node-RED flow generation: PASSED.
- Application snapshot compatibility: PASSED.
- Generated integrated flow comparison: No changes.
- Tracked-file Git whitespace validation: PASSED.

### Conclusion

The historical availability fallback feature successfully
maintains useful student guidance during sensor communication
loss and Node-RED service interruption.

The system restores confirmed live availability when fresh
readings become available again.

Historical estimates remain separate from confirmed seat
statuses and the existing live email alert process.

All existing automated regression tests passed.

---

## Administrator Alert Aggregation Testing

**Test Date:** 26 December 2026

**Feature Branch:** `feature/admin-alert-aggregation`

**Aggregation Window:** 5 seconds

### Automated Tests

| ID | Test Scenario | Result |
|---|---|---|
| AA-01 | Single event retains the original email template | PASS |
| AA-02 | Four events across separate requests generate one offline email | PASS |
| AA-03 | Separate windows produce separate offline and recovery emails | PASS |
| AA-04 | Mixed events preserve transition order | PASS |
| AA-05 | Invalid, duplicate and stale transitions are ignored | PASS |
| AA-06 | SMTP failures are reported and failed events can be retried if received again | PASS |
| AA-07 | Slow SMTP delivery does not reorder subsequent windows | PASS |

**Result: 7/7 PASSED**

### Manual End-to-End Tests

| Scenario | Observed Result | Status |
|---|---|---|
| Multiple device failures | Four devices reported in two consolidated emails | PASS |
| Multiple device recoveries | Four devices reported in one consolidated email | PASS |
| Individual device failure | Original individual offline email delivered | PASS |
| Continued offline state | No repeated notification during the observation period | PASS |
| Individual device recovery | Original individual online email delivered | PASS |

### Conclusion

Administrator alert aggregation reduces email volume
while preserving device status transitions and the
existing individual notification design.

The five-second aggregation window provides a balance
between notification consolidation and timely fault
reporting.

### Final Regression Validation

Following the administrator alert aggregation improvement,
all 49 automated tests passed successfully.

Integrated Node-RED flow generation completed without
unexpected changes.
