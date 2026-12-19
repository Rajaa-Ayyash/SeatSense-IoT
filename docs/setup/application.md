# SeatSense Application Setup and Testing

This guide documents the Student 3 standalone application,
including automation, dashboards, SQLite and regression testing.

Run the documented commands from the repository root unless
otherwise specified.

Live integration is governed by the shared project contracts:

- [MQTT Integration Contract](../../shared/mqtt-contracts/README.md)
- [Application Integration Contract](../integration/application-contract.md)

## Run Student 3 Locally

This is the application demo setup. No Wokwi device, MQTT broker or real Gmail account is required for the local Inject-based demo.

### 1. Prerequisites

- Node.js (Node 22 was used for the original development).
- npm and Node-RED.
- Python 3 (optional: SQLite regression tests).
- A writable local project directory.

Verify Node.js and npm:

```bash
node -v
npm -v
```

Install Node-RED if it is not already installed:

```bash
npm install -g node-red
```

### 2. Launch Node-RED

Clone or download the actual team repository, open a terminal in its root folder, and run:

```bash
node-red --userDir ./.nodered-local
```

Using a separate user directory prevents the demo import from modifying an existing personal Node-RED project.

Keep the terminal open. Open [http://localhost:1880](http://localhost:1880). If port 1880 is already occupied, stop the other runtime or use `--port 1881`; in that case replace 1880 with 1881 in every local URL below.

### 3. Install Dependencies

Open Node-RED menu **Manage palette > Install** and install:

| Package | Recorded version in the Student 3 export |
|---|---|
| `@flowfuse/node-red-dashboard` | 1.41.0 |
| `node-red-node-sqlite` | 3.0.0 |
| `node-red-node-email` | 5.5.2 |

To reproduce the recorded versions from the command line, first stop Node-RED after it creates the user directory:

```bash
cd .nodered-local
npm install @flowfuse/node-red-dashboard@1.41.0 node-red-node-sqlite@3.0.0 node-red-node-email@5.5.2
cd ..
node-red --userDir ./.nodered-local
```

Use the same alternate port option if necessary. Resolve any Node.js or native SQLite dependency compatibility issues before import. Do not substitute the legacy Node-RED Dashboard package for FlowFuse Dashboard 2.0.

### 4. Import the Application

1. Open **Menu > Import**.
2. Select [application/automation/SeatSense_Flows.json](../../application/automation/SeatSense_Flows.json).
3. Import all flows once into the clean instance.
4. Verify that **SeatSense - Smart Automation** and **SeatSense - Database** appear.
5. Resolve any missing node warnings, then click **Deploy**.

Both dashboards and all SQL functions are included in this export. Do not rebuild them manually. The [dashboard source files](../../application/dashboard/) and [analytics SQL file](../../application/analytics/historical_analytics.sql) are reference copies, not additional imports.

### 5. Initialize SQLite

The portable application configuration uses:

```text
./seatsense_team_demo.db
```

Start Node-RED from a writable directory. If the SQLite configuration cannot open this path, edit the shared SQLite database configuration and set an absolute writable local path. Use mode RWC, apply the same database configuration to the SQLite nodes, and deploy.

In **SeatSense - Database**, press these Inject buttons in order:

1. `Initialize Subscriptions`
2. `Initialize Seat History`
3. `Verify Database Tables` after initialization completes

The Debug output should list `seat_history` and `subscriptions`. No separate SQL installation or existing database file is needed.

| Table | Purpose |
|---|---|
| `subscriptions` | Stores authorized demo seat preferences, notification schedules, enabled/verified state and timestamps. |
| `seat_history` | Stores snapshot ID, seat ID, zone, status and recorded time. The snapshot ID + seat ID combination is unique. |

Each local installation has a separate database. The full integration will use the agreed shared schema and database on a single application host.

### 6. Create the Demo Subscription

Press **Test Student Subscription** in the database tab. The seeded subscription is for:

| Preference | Value |
|---|---|
| Email | `demo.student@example.invalid` |
| Mode | Group |
| Zone | A |
| Group size | 3 |
| Adjacent | Yes |
| Schedule | 00:00 to 00:00 (all day) |
| Time zone | Asia/Hebron |

The email address is intentionally non-deliverable. Check **Subscription Saved** in Debug.

### 7. Run the Application Demo

In **SeatSense - Smart Automation**, click these Inject nodes in sequence, allowing history writes to complete:

| Test | Available | Occupied | Unknown | Occupancy | Expected result |
|---|---:|---:|---:|---:|---|
| Test 8 Seats | 4 | 4 | 0 | 50% | Zone A / Zone B |
| Test Seat 2 Released | 5 | 3 | 0 | 37.5% | S2 released; group S1, S2, S3; Zone A |
| Test Zone A Full | 2 | 6 | 0 | 75% | Full-zone alert; Zone B |
| Test Unknown Seat | 2 | 5 | 1 | 62.5% | UNKNOWN is not treated as available |

Review **Recommendation Results**, **Matched Email Results**, **Zone Alert Results**, **History Saved**, and **Admin Data Results**. The baseline establishes the previous state. A matching notification should be generated for a newly matching seat or group, not repeatedly for an unchanged snapshot.

The first three snapshots in an empty history database produce 24 rows and a sample-based average occupancy of 54.17%. Additional test runs change the history and resulting statistics.

### 8. Open the Dashboards

| Interface | URL |
|---|---|
| Node-RED editor | http://localhost:1880 |
| Student Dashboard | http://localhost:1880/dashboard/page1 |
| Admin Dashboard | http://localhost:1880/dashboard/admin |

If the dashboard is waiting for data, run a test Inject after initialization.

**Student Dashboard:** interactive map, occupancy statistics, zone recommendation, seat and group preferences, personal alerts, and demo email subscription. Use the demo address with **Save My Subscription**, then check **Subscription Saved** to confirm the database write. Equal start and end times mean all day; overnight windows are supported.

**Admin Dashboard:** historical overview, latest recorded snapshot, occupancy trends, zone comparison, and estimated seat usage duration. The historical averages and peak hour are sample-based. Duration calculations use consecutive readings and exclude gaps over 120 seconds and the time after the last reading. To manually refresh, press **Get Historical Analytics** in the database tab.

## Email Notifications

The repository version is deliberately configured for **preview-only** mode:

- The Gmail node is disabled and disconnected.
- The allowed demo address is `demo.student@example.invalid`.
- `Preview Test Email` and the subscription matching engine produce Debug output.
- No real email is delivered in this version.

This allows the entire team to reproduce the application demo safely without sharing private account credentials.

### Optional Authorized SMTP Test

Only one authorized host needs an email sender during the final demo. A real email was successfully delivered during original local development, but the portable repository export does not contain the personal sender configuration.

For a controlled real-email test:

1. Use an authorized Gmail sender and a consenting test recipient.
2. Enable Google 2-Step Verification and create an App Password if the account and chosen authentication method support it. Prefer OAuth when available; institutional accounts may restrict App Passwords.
3. Configure the local email node:

| Setting | Value |
|---|---|
| Server | `smtp.gmail.com` |
| Port | `465` |
| Secure connection | Enabled |
| Authentication | Basic for the authorized App Password test |
| User ID | Authorized sender account |
| Password | App Password stored only in local credentials |
| To | Blank; use `msg.to` |

4. In the local instance only, consistently replace the allowed demo address in the Student Dashboard, `Prepare Subscription`, `Load Active Subscriptions`, `Test Student Subscription` and `Prepare Email`. Retain the single-recipient allowlist. Save the authorized subscription.
5. Reconnect and enable the Gmail node locally, first testing a single manual email using `Prepare Email`, then reconnecting the `Subscription Matching Engine` output.
6. Keep Debug output enabled to verify the matched seats. Disable SMTP again before sharing or consuming untrusted public broker data.

Do not publish App Passwords, personal email addresses, credential files, or real subscription records. The demo is not intended for unrestricted public student enrollment: production use requires email ownership verification, access control, unsubscribe, rate limiting, and robust delivery handling.

## Application Validation and Testing

The automated tests are in [application/tests/](../../application/tests/). From the repository root:

```bash
node application/tests/test_application.cjs
python application/tests/test_analytics.py
```

The tests read the trusted application flow JSON and execute its Function logic using mock Node-RED context and its SQL statements in a temporary in-memory database. They do not require MQTT, Node-RED server deployment, a browser, or email credentials.

| Test suite | Observed result on the sanitized export |
|---|---|
| Application logic | 12/12 passed |
| SQLite and analytics | 6/6 passed |
| Total | 18/18 passed |

Coverage includes occupancy calculation, zone recommendations, seat availability, group/specific/any matching, inactive and unverified subscriptions, schedule checks, unchanged-snapshot suppression, UNKNOWN behavior, demo SMTP isolation, database initialization, subscription updates, duplicate snapshot handling and historical analytics.

See [TEST_RESULTS.md](../../application/tests/TEST_RESULTS.md) for exact results and manual verification steps.

These tests do not prove that the MQTT connection, actual failure detection, browser runtime or SMTP delivery works end to end. Those tests must be completed on the integrated system.

## Final Integration Plan

1. Preserve the private original Student 3 deployment as a local backup.
2. Confirm the final broker configuration and the shared MQTT contract with Students 1 and 2.
3. Import the middleware and, where needed, raw-reading test flows into one integration runtime.
4. Verify the final shared SQLite schema and initialize tables. Coordinate history ownership.
5. Connect the validated middleware array to **Calculate Seat Occupancy** and disable application test Injects during the live demo.
6. Start the Wokwi simulation and confirm real MQTT telemetry.
7. Validate both dashboards, historical writes, matching logic and notification previews.
8. Test actual network failure/recovery, invalid/duplicate messages and schedule boundaries.
9. Export the integrated sanitized flows as one complete Node-RED JSON; a proposed location is `middleware/node-red/SeatSense_Complete_Flows.json`.
10. Update documentation with working Wokwi links, actual broker settings, screenshots, observed results and team contributions.

## Security and Repository Hygiene

Keep `.gitignore` configured to exclude local runtime data, credentials and database files. Suggested entries (merge with the team's existing rules):

```gitignore
node_modules/
.nodered-local/
.node-red/
*_cred.json
.env
.env.*
!.env.example
*.db
*.db-*
*.sqlite
*.sqlite-*
*.sqlite3
*.sqlite3-*
*.log
*.pem
*.key
```

Commit schema definitions and sanitized flow exports, not live databases. Never commit App Passwords, tokens, private test addresses, or credential files. Use authentication and HTTPS before exposing the editor/dashboard to users beyond the local trusted environment.

## Troubleshooting

| Issue | Resolution |
|---|---|
| Node-RED command not found | Verify Node.js/npm and PATH; reopen terminal |
| Port 1880 is occupied | Stop existing runtime or use another port |
| Missing node types | Install the three required modules |
| SQLite cannot open the file | Select a writable absolute path and RWC |
| No such table | Run both database initialization Injects |
| Dashboard has no readings | Deploy and run Test 8 Seats |
| No group match | Seed the all-day subscription, then baseline and S2 release |
| No email received | Expected in preview-only mode; check Matched Email Results |
| Admin analytics empty | Confirm History Saved, then Get Historical Analytics |
| MQTT connection failure | Confirm both clients use the same reachable broker, credentials, port and topics |

## References

- [Node-RED local installation](https://nodered.org/docs/getting-started/local.html)
- [Node-RED importing and exporting flows](https://nodered.org/docs/user-guide/editor/workspace/import-export.html)
- [Node-RED adding nodes](https://nodered.org/docs/getting-started/adding-nodes.html)
- [Wokwi ESP32 Wi-Fi networking](https://docs.wokwi.com/guides/esp32-wifi)
- [HiveMQ Public Broker](https://www.hivemq.com/mqtt/public-mqtt-broker/)
- [Google App Passwords](https://support.google.com/accounts/answer/185833)
