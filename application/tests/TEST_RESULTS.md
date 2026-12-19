# SeatSense | Student 3 test report

## Reproduce isolated tests

From the repository root:

```bash
node application/tests/test_application.cjs
python application/tests/test_analytics.py
```

Both scripts read the trusted export at `application/automation/SeatSense_Student3_Team_Flows.json`. They require Node.js and Python 3 with its standard SQLite module. No live database, credentials, internet connection, or SMTP account is needed. The JavaScript test executes exported Function bodies with mocked Node-RED context; the Python test uses an in-memory SQLite database. Neither script starts the Node-RED runtime.

## Observed automated results

Executed on the supplied sanitized application export: **18 checks passed (12 JavaScript + 6 SQLite).**

| Case | Actual result | Status |
|---|---|---|
| Baseline | 4 available, 4 occupied, 50%, Zone A / Zone B | PASS |
| S2 released | 5 available, 3 occupied, 37.5%, Zone A; S2 release | PASS |
| Adjacent group | New group S1, S2, S3 | PASS |
| Specific seat | New S2 match | PASS |
| Any seat | New S2 match | PASS |
| Disabled/unverified | No notification | PASS |
| Outside schedule | No notification | PASS |
| Overnight schedule | Matching message in time window | PASS |
| Unchanged snapshot | No repeated release or matching alert | PASS |
| Zone A full | 75%, Zone B recommendation; warning emitted once | PASS |
| UNKNOWN | 2 available, 5 occupied, 1 unknown, 62.5%; no false availability | PASS |
| Demo email | SMTP disabled and disconnected | PASS |
| SQLite initialization | Expected tables exist | PASS |
| Subscription persistence | Insert and update same address | PASS |
| History | 8 rows per snapshot; duplicate snapshot ignored | PASS |
| Historical summary | 24 rows, 3 snapshots, mean 54.17%, high 75%, low 37.5% | PASS |
| Seat duration | 8 result rows; expected estimated durations | PASS |
| Trend / zones | 3 snapshots; final occupied counts A=4, B=2 | PASS |

## Manual Node-RED demo

1. Import the complete sanitized application flow, deploy and run the two database initialization Injects.
2. Click Test Student Subscription.
3. Click Test 8 Seats, Test Seat 2 Released, Test Zone A Full and Test Unknown Seat in sequence.
4. Check Recommendation Results, Matched Email Results, Zone Alert Results, History Saved and Admin Data Results.
5. Open Student Dashboard at http://localhost:1880/dashboard/page1 and Admin Dashboard at http://localhost:1880/dashboard/admin.
6. Capture screenshots of actual output with no private email addresses or credentials.

During original local development, the student and admin dashboards rendered, history was stored, and an authorized Gmail test message was received. The GitHub version is deliberately preview-only for email.

## Remaining end-to-end verification

- [ ] Install and import the sanitized complete application on another teammate's machine.
- [ ] Live Wokwi ESP32 telemetry reaches Node-RED through Student 2's MQTT flow.
- [ ] Actual network interruption causes affected seats to become UNKNOWN, then fresh readings restore their state.
- [ ] Verify real-time updates of both dashboards with live MQTT.
- [ ] Verify shared SQLite schema and correct history after integration.
- [ ] Verify actual notification behavior (schedule, duplicate suppression, SMTP if authorized) on the trusted integrated system.

Injecting an UNKNOWN snapshot tests application behavior only, not real network outage detection. The automated checks do not establish durable exactly-once email delivery or test browser rendering. Record actual end-to-end results after merging all three components.
