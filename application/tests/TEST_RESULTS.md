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

---

## Smart Fault Diagnosis & Incident Management Testing

### Test Environment

- Four simulated ESP32 devices.
- Eight ultrasonic seat sensors.
- Wokwi simulation environment.
- Mosquitto MQTT broker.
- Node-RED integrated middleware.
- Node.js authentication and incident management services.
- SQLite persistent storage.
- Student and administrator dashboards.
- SMTP administrator notification service.

### Automated Incident Management Tests

| Test scenario | Result |
|---|---|
| Healthy startup without artificial incidents | PASS |
| Temporary UNKNOWN reading without incident creation | PASS |
| Sustained UNKNOWN reading creates a single sensor incident | PASS |
| Confirmed sensor recovery resolves the existing incident | PASS |
| Device offline does not generate false sensor faults | PASS |
| Broker interruption suppresses unsupported fault diagnosis | PASS |
| Existing sensor incident remains unverified during device loss | PASS |
| Missing health feed creates a monitoring incident | PASS |
| Missed monitoring gap detected during ingestion | PASS |
| Unknown startup states do not create false faults | PASS |
| Invalid, duplicate, future and out-of-order inputs rejected | PASS |
| Incident persistence across service restart | PASS |
| Observed uptime excludes unverified monitoring intervals | PASS |
| Sensor email aggregation and persistent notification states | PASS |
| Failed and ambiguous SMTP attempts are recorded | PASS |

**Incident management tests: 15 passed.**

### Integration and Health API Tests

| Test scenario | Result |
|---|---|
| Independent health bridge preserves existing middleware | PASS |
| Integrated flow retains existing device alert bridge | PASS |
| Health endpoint validates observations and persists incidents | PASS |
| Administrator health endpoint requires authentication | PASS |

### Manual End-to-End Validation

| Scenario | Observed result | Status |
|---|---|---|
| Normal operation | Four ESP32 devices online | PASS |
| Individual device interruption | Correct device offline incident | PASS |
| Associated seat handling | Affected seats become UNKNOWN without false sensor faults | PASS |
| Device recovery | Device returns online and incident is resolved | PASS |
| Invalid sensor reading | Suspected sensor fault is detected | PASS |
| Sensor fault notification | SMTP notification status recorded as SENT | PASS |
| Sensor recovery | Incident resolved and recovery notification recorded as SENT | PASS |
| Node-RED interruption | Health monitoring becomes unavailable | PASS |
| Unavailable monitoring | Device states become unverified instead of falsely offline | PASS |
| Historical fallback | Student dashboard displays historical estimates | PASS |
| Monitoring recovery | Confirmed live health observations resume | PASS |
| Partial recovery | Student dashboard displays confirmed available seats | PASS |
| Full device recovery | Four devices online and zero open incidents | PASS |
| Incident history | Resolved incidents and durations remain visible | PASS |

SMTP SENT status confirms successful submission to the
configured SMTP service, not guaranteed inbox placement.

### Final Regression Validation

| Test suite | Passed checks |
|---|---:|
| Multi-device middleware | 7 |
| Application functionality | 12 |
| Administrator portal | 3 |
| SQLite analytics | 9 |
| Historical availability fallback | 6 |
| Student snapshot provider | 6 |
| Administrator alert aggregation | 7 |
| Incident management | 15 |
| Health bridge integration | 2 |
| Health portal integration | 1 |
| **Total** | **68** |

**Final result: 68 passed, 0 failed.**

The integrated Node-RED flow was successfully generated with
the independent health monitoring bridge.

Existing application, middleware, authentication, analytics,
historical fallback, and notification tests continued to pass.

The Smart Fault Diagnosis & Incident Management feature
successfully demonstrated fault isolation, persistent
incident tracking, observed reliability monitoring, and
automatic recovery.

## Offline Data Buffering and Telemetry Recovery Validation

Validation date: 26 December 2026

### Automated Regression Results

| Test category | Passed checks |
| --- | ---: |
| Multi-device middleware | 7 |
| Application logic | 12 |
| Administrator portal | 4 |
| SQLite analytics | 9 |
| Historical availability fallback | 6 |
| Student snapshot provider | 6 |
| Administrator alert aggregation | 7 |
| Incident management | 15 |
| Health bridge | 2 |
| Health portal | 1 |
| Telemetry archive | 8 |
| Buffered telemetry bridge | 3 |
| Buffered telemetry portal | 1 |
| Total | 81 |

Result: PASS — all 81 Node.js and Python checks completed successfully.

### Offline Telemetry Automated Scenarios

| Scenario | Result |
| --- | --- |
| Storage before acknowledgment | PASS |
| Duplicate retry handling | PASS |
| Conflicting event identifier rejection | PASS |
| Invalid payload and ownership rejection | PASS |
| Boot identity isolation | PASS |
| Delayed observation classification | PASS |
| SQLite write failure handling | PASS |
| Archive persistence after restart | PASS |
| Independent archival processing path | PASS |
| Invalid and retained message rejection | PASS |
| Matching storage acknowledgment | PASS |
| Local archival endpoint integration | PASS |
| Protected administrator archive endpoint | PASS |

### Practical Wokwi Validation

| Scenario | Result |
| --- | --- |
| Four updated ESP32 simulations operating | PASS |
| Eight seats reporting valid live states | PASS |
| Controlled 60-second MQTT interruption | PASS |
| Continued sensor monitoring during interruption | PASS |
| Seat-state changes captured while disconnected | PASS |
| Twelve observations queued during interruption | PASS |
| Automatic MQTT reconnection | PASS |
| Twelve queued observations acknowledged | PASS |
| Pending buffer returned to zero | PASS |
| Recovered observations displayed in Admin Dashboard | PASS |
| Four devices contributing archived observations | PASS |
| Student Dashboard remains operational | PASS |
| System Health Center remains operational | PASS |

### Observed Dashboard Metrics

| Metric | Value |
| --- | ---: |
| Total stored observations | 252 |
| Recovered or delayed observations | 20 |
| ESP32-01 stored observations | 120 |
| ESP32-02 stored observations | 48 |
| ESP32-03 stored observations | 35 |
| ESP32-04 stored observations | 49 |
| Reported buffer overflow drops | 0 |
| Reporting devices | 4/4 |
| Online devices | 4/4 |
| Active sensor faults | 0 |
| Open incidents | 0 |

The dashboard metrics are cumulative observations from the validation
session. Zero reported drops does not establish zero data loss across
device restarts or unobserved operating periods.

### Integration and Repository Validation

| Validation | Result |
| --- | --- |
| Integrated Node-RED flow generation | PASS |
| Application snapshot compatibility | PASS |
| Existing administrator alert bridge retained | PASS |
| Existing health bridge retained | PASS |
| Independent buffered telemetry bridge added | PASS |
| Deterministic SHA-256 flow regeneration | PASS |
| Git whitespace validation | PASS |

### Host C++ Test Environment Limitation

The local Windows host test command:

`node embedded/tests/test-offline-buffer.cjs`

could not complete because the installed MinGW compiler failed to
execute its assembler (as.exe).

Status: BLOCKED — local compiler toolchain issue.

This test is excluded from the 81 successful automated checks.
Actual ESP32 firmware compilation and operation were validated
successfully in all four Wokwi simulations.

### Conclusion

Offline Data Buffering and Automatic Telemetry Recovery were
successfully demonstrated through automated backend tests and
practical Wokwi integration.

The existing SeatSense regression suite passed without reported
test failures. Local host C++ validation remains outstanding
on the Windows development machine.
