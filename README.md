
# SeatSense IoT

### Smart Campus Seat Finder

An end-to-end Internet of Things system for real-time campus seat occupancy monitoring, personalized availability notifications, fault detection, and historical space utilization analytics.

Developed for the Internet of Things course at An-Najah National University.

---

## Project Overview

SeatSense helps university students find available study seats without physically searching for them. It also provides administrators with historical information to support campus space management and improve resource utilization.

The integrated prototype monitors eight seats across two zones using four simulated ESP32 devices. Each device is responsible for two seats and communicates with the central system independently.

The system combines embedded sensing, edge processing, MQTT communication, middleware validation, smart automation, persistent storage, secure account management for the local prototype, and interactive application interfaces.

---

## Key Features

### Embedded Systems

- Real-time seat occupancy monitoring.
- Ultrasonic distance sensing using HC-SR04 sensors.
- Edge-based occupancy detection.
- Sensor calibration.
- Threshold-based occupancy classification.
- Hysteresis and stable-reading filtering.
- LED-based seat status indication.
- Invalid sensor reading detection.
- Four independently simulated ESP32 devices.

### Communication and Middleware

- MQTT-based device communication.
- External HiveMQ broker and local Mosquitto bridge.
- Automatic MQTT reconnection.
- Device heartbeat monitoring.
- MQTT Last Will and Testament.
- Retained-message handling.
- Message validation and seat ownership verification.
- Independent device and seat timeout detection.
- Centralized state management.
- Isolated device and sensor failure handling.
- Recovery based on fresh, valid readings.
- Periodic and event-driven state snapshots.

### Smart Applications

- Interactive student dashboard.
- Real-time seat map and occupancy counters.
- Zone filtering and recommendations.
- Specific-seat preferences.
- Group and adjacent-seat matching.
- Personalized notification schedules.
- In-app availability notifications.
- Real email availability notifications.
- Student account registration and authentication.
- University email verification using OTP.
- Password reset through email verification.
- Protected administrator dashboard.
- Administrator device ONLINE/OFFLINE email notifications.
- Prevention of repeated availability alerts.

### Data and Analytics

- SQLite historical data persistence.
- Duplicate history-record prevention.
- Historical occupancy statistics.
- Occupancy trend visualization.
- Zone comparison.
- Average, peak, and minimum occupancy.
- Peak sampled hour detection.
- Estimated occupied and available durations per seat.
- Student account and email notification statistics.
- Automated regression testing.

---

## System Architecture

```mermaid
flowchart TD
    subgraph Perception["Perception Layer"]
        D1["ESP32-01 — Seats S1 and S2"]
        D2["ESP32-02 — Seats S3 and S4"]
        D3["ESP32-03 — Seats S5 and S6"]
        D4["ESP32-04 — Seats S7 and S8"]
    end

    subgraph Communication["Transport Layer"]
        HIVE["HiveMQ Public MQTT Broker"]
        MOSQ["Local Mosquitto MQTT Bridge"]
    end

    subgraph Processing["Processing Layer"]
        VALID["Message Validation"]
        STATE["State Manager and Failure Detection"]
        AUTO["Smart Automation"]
        SNAP["Live Snapshot API"]
        DB[("SQLite Database")]
    end

    subgraph Application["Application Layer"]
        STUDENT["Authenticated Student Portal"]
        ADMIN["Authenticated Admin Portal"]
        EMAIL["SMTP Email Notifications"]
    end

    subgraph Business["Business Layer"]
        EXPERIENCE["Student Experience"]
        SPACE["Campus Space Utilization"]
        DECISION["Management Decision Support"]
    end

    D1 --> HIVE
    D2 --> HIVE
    D3 --> HIVE
    D4 --> HIVE

    HIVE --> MOSQ
    MOSQ --> VALID
    VALID --> STATE
    STATE --> AUTO
    STATE --> SNAP
    STATE --> EMAIL
    AUTO --> DB

    SNAP --> STUDENT
    STUDENT --> EMAIL
    STUDENT --> DB
    DB --> ADMIN

    STUDENT --> EXPERIENCE
    ADMIN --> SPACE
    ADMIN --> DECISION
```

### Five-Layer IoT Architecture

| Layer | Implementation |
|---|---|
| Perception | ESP32 controllers, HC-SR04 ultrasonic sensors, LEDs, calibration and edge processing |
| Transport | Wi-Fi, MQTT, HiveMQ, local Mosquitto bridge |
| Processing | Node-RED validation, state management, failure detection, automation, and SQLite |
| Application | Student portal, admin portal, personalized notifications, and historical analytics |
| Business | Seat availability, campus space utilization, improved student experience, and decision support |

### Distributed Device Architecture

The system uses four ESP32 devices instead of a single centralized controller.

Each ESP32 independently monitors two seats.

This architecture provides:

- Fault isolation.
- Reduced impact of individual device failures.
- Independent communication and recovery.
- Improved scalability.
- Reusable embedded software.
- Balanced hardware cost and system complexity.

If one ESP32 device disconnects, only its two assigned seats become unknown. Other devices continue operating normally, provided the shared communication and processing infrastructure remains available.

---

## Technology Stack

| Technology | Purpose |
|---|---|
| ESP32 / Arduino C++ | Embedded programming and edge processing |
| HC-SR04 | Ultrasonic distance measurement |
| Wokwi | Hardware simulation |
| MQTT / PubSubClient | Lightweight device communication |
| HiveMQ | External MQTT connectivity |
| Eclipse Mosquitto | Local MQTT broker and bridge |
| Node-RED | Processing, automation, state management, and system integration |
| SQLite | Persistent history, accounts, and notification preferences |
| FlowFuse Dashboard 2.0 | Node-RED interactive dashboard components |
| Node.js | Student and administrator application servers |
| JavaScript / Vue.js | Interactive application interfaces |
| Nodemailer | Email delivery using SMTP |
| Node.js Crypto | Password hashing and OTP security |
| Python | Database initialization and regression testing |
| Git / GitHub | Version control and team collaboration |

---

## Device Mapping and Live Simulations

| Device | Seats | Zone | Verified Simulation |
|---|---|---|---|
| ESP32-01 | S1, S2 | A | [Open Wokwi](https://wokwi.com/projects/483870209224044545) |
| ESP32-02 | S3, S4 | A | [Open Wokwi](https://wokwi.com/projects/483871513069702145) |
| ESP32-03 | S5, S6 | B | [Open Wokwi](https://wokwi.com/projects/483872016442874881) |
| ESP32-04 | S7, S8 | B | [Open Wokwi](https://wokwi.com/projects/483872367021727745) |

Each ESP32 owns two seats and uses a distinct device identifier.

### Device Distribution

```text
Zone A
├── ESP32-01
│   ├── S1
│   └── S2
└── ESP32-02
    ├── S3
    └── S4

Zone B
├── ESP32-03
│   ├── S5
│   └── S6
└── ESP32-04
    ├── S7
    └── S8
```

### Sensor Processing

| Parameter | Value |
|---|---|
| Occupied threshold | Distance <= 25 cm |
| Available threshold | Distance >= 35 cm |
| Hysteresis interval | Between 25 cm and 35 cm |
| Required stable readings | 3 |
| Sensor reading interval | 1 second |

The hysteresis interval prevents unstable occupancy changes when the sensor reading fluctuates around the classification thresholds.

If a seat already has a confirmed state, readings within the hysteresis interval preserve that state. If no confirmed state exists, the seat remains unknown until valid, decisive readings establish its state.

Invalid distance readings are handled separately and are not treated as confirmed availability.

### Seat States

| State | Meaning |
|---|---|
| AVAILABLE | Confirmed available seat |
| OCCUPIED | Confirmed occupied seat |
| UNKNOWN | Missing, stale, or invalid sensor information |

Unknown seats are never recommended as available.

When a device disconnects, only its assigned seats become unknown. Recovery requires fresh sensor readings rather than relying solely on a restored heartbeat.

---

## MQTT Communication

SeatSense uses MQTT to transmit sensor-derived occupancy states, device heartbeats, and device status messages.

### Communication Path

```text
ESP32 Devices
      |
      | MQTT over simulated Wi-Fi
      v
HiveMQ Public Broker
      |
      | MQTT Bridge
      v
Local Mosquitto Broker
      |
      | MQTT Subscription
      v
Node-RED Middleware
```

### MQTT Configuration

| Parameter | Demo Configuration |
|---|---|
| External broker | broker.hivemq.com |
| External port | 1883 |
| Local broker | 127.0.0.1 |
| Local port | 1884 |
| Base topic | seatsense/nnu/demo-7f39a/v1 |
| Heartbeat interval | 10 seconds |
| Device timeout | 30 seconds |
| Seat timeout | 30 seconds |
| Periodic snapshot interval | 30 seconds |
| Bridge keepalive interval | 15 seconds |

### MQTT Topics

| Topic | Purpose |
|---|---|
| `seatsense/nnu/demo-7f39a/v1/seats/+/status` | Seat status messages |
| `seatsense/nnu/demo-7f39a/v1/devices/+/heartbeat` | Device heartbeat messages |
| `seatsense/nnu/demo-7f39a/v1/devices/+/status` | Device connection status |

Refer to the shared contracts for message formats, validation requirements, and integration rules:

- [MQTT Integration Contract](shared/mqtt-contracts/README.md)
- [Application Integration Contract](docs/integration/application-contract.md)

---

## Failure Detection and Recovery

SeatSense distinguishes between device communication failures and individual sensor failures.

| Failure Scenario | System Behavior |
|---|---|
| Invalid sensor reading | The affected seat becomes UNKNOWN |
| Stale seat reading | The affected seat becomes UNKNOWN |
| ESP32 heartbeat timeout | The device becomes OFFLINE and its assigned seats become UNKNOWN |
| Individual ESP32 failure | Other ESP32 devices continue operating |
| Local MQTT connection failure | The middleware invalidates affected device states |
| Device reconnection | Device status changes to ONLINE after a valid heartbeat |
| Recovery of seat readings | Seat availability is restored only after fresh, valid data |
| All seats unknown | The application reports that no confirmed seat availability exists |

### Administrator Device Notifications

The system sends an administrator email when a monitored device changes its status.

Supported notifications include:

- Device OFFLINE.
- Device ONLINE.
- Device identifier.
- Previous device status.
- New device status.
- Detection timestamp.

The administrator notification recipient is configurable through the `SEATSENSE_ADMIN_ALERT_EMAIL` environment variable.

If no separate alert recipient is configured, the SMTP sender address is used.

### Current Failure-Handling Scope

The reviewed implementation supports device-state email notifications and isolated sensor failure detection.

A separate timed maintenance notification for a seat that continuously remains UNKNOWN has not been verified in the current integrated version.

Historical occupancy fallback during widespread loss of live data is a planned enhancement and is not yet an implemented feature.

---

## Application Interfaces

SeatSense provides two separate authenticated application interfaces.

### Student Portal

The student portal allows students to register and sign in using their university email address.

#### Authentication Features

- University email domain validation.
- Registration restricted to `@stu.najah.edu`.
- Six-digit email verification codes.
- OTP expiration after five minutes.
- Password creation after email verification.
- Password reset using email verification.
- Password hashing using a salted scrypt hash.
- Session-based authentication.
- Logout and session invalidation.
- Rate limiting for authentication attempts.

#### Student Dashboard Features

- Live seat map.
- Availability and occupancy counters.
- Available, occupied, and unknown seat indicators.
- Zone filtering.
- Recommended study zones.
- Individual seat selection.
- Specific-seat preferences.
- Group seating preferences.
- Adjacent-seat matching.
- Personalized notification schedules.
- In-app seat availability notifications.
- Email availability subscriptions.
- Saved notification preferences.
- Real email notifications for matching available seats.

SeatSense availability notifications do not reserve seats. Seat availability may change before a student reaches the study area.

### Administrator Portal

The administrator portal provides protected access to campus space analytics.

Administrator accounts are created locally by an authorized project operator. Public administrator registration and public administrator password-reset routes are not provided.

#### Administrator Dashboard Features

- Latest recorded occupancy.
- Total seat count.
- Confirmed available and occupied seats.
- Historical occupancy statistics.
- Total records and snapshots.
- Average, peak, and minimum occupancy.
- Peak sampled hour.
- Occupancy trend visualization.
- Zone comparison.
- Estimated occupied and available durations per seat.
- Registered student account statistics.
- Enabled email alert statistics.
- Successfully notified account statistics.

Historical occupancy statistics use complete snapshots only.

Partial readings are identified as confirmed minimum occupancy, while entirely unknown snapshots are treated as unavailable data.

Estimated seat usage durations are calculated from consecutive known readings. Unknown intervals and excessive gaps between readings are excluded.

Historical occupancy averages are snapshot-based and are not presented as time-weighted measurements.

---

## Data Storage

SeatSense uses SQLite for persistent data storage.

The database stores:

- Historical seat states.
- Periodic and event-driven snapshots.
- Notification subscriptions.
- Student accounts.
- Administrator accounts.
- Student alert preferences.
- Notification delivery information.

### Data Integrity

- duplicate historical seat records are prevented using database constraints.
- Current live device and seat states are managed by the Node-RED middleware.
- Historical records remain available after application or runtime restarts.
- Unknown readings are stored as unknown rather than incorrectly classified as available.
- User credentials are not stored as plaintext passwords.
- Historical test readings may be present in the local demonstration database.

The database schema is available at:

[SQLite Database Schema](middleware/database/schema.sql)

Authentication-related tables are initialized by their respective application services.

The SQLite database file is local runtime data and must not be committed to the repository.

---

## Repository Structure

```text
SeatSense-IoT/
|
|-- embedded/
|   |-- firmware/
|   |-- simulation/
|   `-- tests/
|
|-- middleware/
|   |-- esp32-communication/
|   |-- mqtt/
|   |-- node-red/
|   |-- database/
|   `-- tests/
|
|-- application/
|   |-- auth/
|   |   |-- admin.cjs
|   |   |-- admin-ui.js
|   |   |-- admin.css
|   |   |-- alerts.cjs
|   |   |-- create-admin.cjs
|   |   |-- portal.cjs
|   |   |-- student-ui.js
|   |   `-- student-ui.css
|   |
|   |-- automation/
|   |-- dashboard/
|   |-- analytics/
|   `-- tests/
|
|-- integration/
|   |-- build-flows.cjs
|   |-- prepare-wokwi.cjs
|   |-- complete-flows.json
|   `-- prepare-runtime.cjs
|
|-- shared/
|   `-- mqtt-contracts/
|
|-- docs/
|   `-- integration/
|
|-- data/                # Local runtime database; ignored by Git
|
|-- .env.example
|-- .gitattributes
|-- .gitignore
`-- README.md
```

---

## Getting Started

### Prerequisites

The following tools are required:

- Git.
- Node.js with support for `node:sqlite` (Node.js 24 or newer is recommended for this setup).
- npm.
- Node-RED.
- Eclipse Mosquitto.
- Python 3.
- A modern web browser.
- Internet access for Wokwi and the external MQTT broker.
- A Gmail account with an App Password for real SMTP notifications.

The project has been tested on Windows using PowerShell.

Run the following commands from the project directory unless otherwise stated.

---

### 1. Clone the Repository

```powershell
git clone https://github.com/Rajaa-Ayyash/SeatSense-IoT.git

cd SeatSense-IoT

git switch integration/seatsense
```

The `integration/seatsense` branch contains the integrated prototype.

If the repository has already been cloned, fetch and update the required branch after confirming that the working tree is clean.

---

### 2. Install Node-RED

```powershell
npm.cmd install -g node-red
```

On Windows, using `npm.cmd` avoids PowerShell script execution-policy issues affecting `npm.ps1`.

If Node-RED is already installed, this step can be skipped.

---

### 3. Prepare the Integrated Flow

```powershell
node integration/build-flows.cjs
```

This script builds the integrated Node-RED flow from the project modules.

The generated flow is stored in:

```text
integration/complete-flows.json
```

Expected output includes:

```text
SUCCESS: Admin device alert bridge added.
PASS: Application snapshot compatibility
SUCCESS: Integrated Node-RED flow generated.
```

---

### 4. Set Up an Isolated Node-RED Runtime

Create the runtime directory expected by the student portal:

```powershell
$runtime = Join-Path $HOME ".node-red-seatsense-main"

New-Item -ItemType Directory -Force $runtime | Out-Null
```

Install the required runtime packages:

```powershell
npm.cmd install --prefix "$runtime" @flowfuse/node-red-dashboard@1.41.0 node-red-node-sqlite@3.0.0 node-red-node-email@5.5.2 nodemailer vue@3
```

Prepare the runtime:

```powershell
node integration/prepare-runtime.cjs "$runtime"
```

The runtime preparation script:

- Creates a local Node-RED flow file.
- Configures the absolute SQLite database path.
- Keeps runtime files outside the Git repository.
- Does not overwrite an existing runtime flow unless explicitly requested.

Expected output:

```text
Runtime: C:\Users\<username>\.node-red-seatsense-main
Database: <project-directory>\data\seatsense.db
SUCCESS: Runtime flow prepared.
```

#### Updating an Existing Runtime

Stop Node-RED before updating its runtime flow.

```powershell
$runtime = Join-Path $HOME ".node-red-seatsense-main"

node integration/build-flows.cjs

node integration/prepare-runtime.cjs "$runtime" --replace
```

The preparation script creates a backup of the existing runtime flow before replacing it.

Restart Node-RED after the update.

Do not manually delete the SQLite database when updating the runtime.

---

### 5. Initialize the Database

For a fresh setup, run:

```powershell
python -c "import sqlite3,pathlib; p=pathlib.Path('data'); p.mkdir(exist_ok=True); db=sqlite3.connect(p/'seatsense.db'); db.executescript(pathlib.Path('middleware/database/schema.sql').read_text(encoding='utf-8-sig')); db.close()"
```

The database is stored at:

```text
data/seatsense.db
```

If an existing database contains required historical records, create a backup before performing schema or application updates.

#### Database Backup

```powershell
$backupDir = Join-Path $HOME "SeatSense-Backups"

New-Item -ItemType Directory -Force $backupDir | Out-Null

$backup = Join-Path $backupDir "seatsense-$(Get-Date -Format yyyyMMdd-HHmmss).db"

python -c "import sqlite3,sys; s=sqlite3.connect('data/seatsense.db'); d=sqlite3.connect(sys.argv[1]); s.backup(d); print('Backup integrity:', d.execute('PRAGMA integrity_check').fetchone()[0]); d.close(); s.close()" "$backup"
```

Expected result:

```text
Backup integrity: ok
```

---

### 6. Start the MQTT Broker

Open a separate terminal from the repository root.

If Mosquitto is available in the system PATH:

```powershell
mosquitto -c middleware/mqtt/mosquitto.conf -v
```

If Mosquitto is installed in the default Windows directory but is not available in the PATH:

```powershell
& "C:\Program Files\mosquitto\mosquitto.exe" -c ".\middleware\mqtt\mosquitto.conf" -v
```

The SeatSense Mosquitto configuration uses local port `1884` and connects to the external HiveMQ broker.

Keep this terminal running.

Avoid running multiple instances of the same public MQTT bridge configuration simultaneously, because they use the same remote bridge client identifier.

---

### 7. Start Node-RED

Open another terminal from the repository root.

```powershell
$runtime = Join-Path $HOME ".node-red-seatsense-main"

node-red.cmd --userDir "$runtime" --port 1881 flows.json
```

Keep this terminal running.

Node-RED Editor:

```text
http://localhost:1881
```

The Node-RED middleware manages device communication, validation, seat states, failure detection, automation, and historical snapshots.

#### Verify the Live Snapshot API

Open another PowerShell terminal and run:

```powershell
Invoke-RestMethod "http://127.0.0.1:1881/seatsense-internal/snapshot" | ConvertTo-Json -Depth 8
```

Before the ESP32 simulations start sending valid data, all seats may appear as UNKNOWN.

This is expected behavior.

---

### 8. Create an Administrator Account

Open another terminal from the repository root.

Choose an administrator email and a strong password of at least 12 characters.

```powershell
$env:SEATSENSE_ADMIN_EMAIL = Read-Host "Administrator email"

$password = Read-Host "Administrator password" -AsSecureString

$env:SEATSENSE_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new("", $password).Password

node application/auth/create-admin.cjs

Remove-Item Env:\SEATSENSE_ADMIN_PASSWORD
```

The administrator account is stored separately from student accounts.

Expected output:

```text
SUCCESS: Admin account created/updated
The password is stored as a salted scrypt hash in the SeatSense database.
```

Administrator authentication does not require university email OTP verification.

To change an administrator password, run the same setup command with the intended administrator email and a new password.

The administrator login email and the email address receiving fault notifications are separate settings.

---

### 9. Start the Administrator Portal

Keep Node-RED running.

The administrator portal uses port `1883` by default:

```powershell
node application/auth/admin.cjs
```

Default address:

```text
http://localhost:1883
```

#### Alternative Port on Windows

If port `1883` is already in use by the Mosquitto Windows Service, configure the administrator portal to use port `1885`:

```powershell
$env:SEATSENSE_ADMIN_PORT = "1885"

node application/auth/admin.cjs
```

Alternative address:

```text
http://localhost:1885
```

Sign in using the administrator account created in the previous step.

The old unauthenticated administrator dashboard page has been removed from the integrated Node-RED dashboard flow.

The administrator portal listens on localhost and is intended for the local demonstration environment.

Keep this terminal running.

---

### 10. Configure SMTP Email Delivery

The student portal uses Nodemailer and Gmail SMTP for:

- Student email verification.
- Password reset verification.
- Personalized seat availability notifications.
- Administrator device ONLINE/OFFLINE notifications.

### Professional Email Templates

SeatSense uses branded HTML email templates with plain-text
fallbacks for:

- Account verification and password reset codes.
- Personalized seat availability notifications.
- ESP32 offline alerts.
- ESP32 connection recovery notifications.

Device notifications include the device ID, zone, associated
seats, previous and current status, detection time in Palestine,
and recommended actions.

Email templates are maintained separately in
`application/auth/email-templates.cjs`.

All four email types were successfully tested through Gmail SMTP.

A Gmail App Password is required for this configuration.

#### Create a Gmail App Password

1. Sign in to a Gmail account owned by the project operator.
2. Enable Google 2-Step Verification.
3. Open [Google App Passwords](https://myaccount.google.com/apppasswords).
4. Create an App Password for SeatSense.
5. Store the generated password securely.

Use a dedicated project email account where possible.

Never use a team member's personal account credentials without authorization.

Never commit Gmail passwords, App Passwords, local databases, or authentication credentials to GitHub.

#### SMTP Environment Variables

| Variable | Purpose |
|---|---|
| `SEATSENSE_SMTP_USER` | Gmail sender address |
| `SEATSENSE_SMTP_PASS` | Gmail App Password |
| `SEATSENSE_ADMIN_ALERT_EMAIL` | Administrator fault notification recipient |

The administrator alert recipient may be different from the SMTP sender address.

---

### 11. Start the Student Portal

Open a separate PowerShell terminal from the repository root.

```powershell
$env:SEATSENSE_SMTP_USER = Read-Host "Enter Gmail address"

$appPassword = Read-Host "Enter Gmail App Password" -AsSecureString

$env:SEATSENSE_SMTP_PASS = [System.Net.NetworkCredential]::new("", $appPassword).Password

$env:SEATSENSE_ADMIN_ALERT_EMAIL = $env:SEATSENSE_SMTP_USER

node application/auth/portal.cjs
```

The example above uses the Gmail sender address as the administrator notification recipient.

To configure a different administrator recipient, set `SEATSENSE_ADMIN_ALERT_EMAIL` to the intended email address before starting the portal.

Expected output:

```text
SeatSense student login: http://localhost:1882
SMTP connection verified.
```

Open:

```text
http://localhost:1882
```

Create a student account using a valid university email address ending in:

```text
@stu.najah.edu
```

Complete OTP verification and choose a SeatSense password. Do not reuse the password of your university email account.

Keep the terminal running.

When the portal is stopped, remove the SMTP secret from the terminal environment:

```powershell
Remove-Item Env:\SEATSENSE_SMTP_PASS -ErrorAction SilentlyContinue
```

An SMTP connection verification confirms connectivity and authentication with the email server. Actual message delivery should also be tested.

---

### 12. Open the Application

| Interface | Address |
|---|---|
| Node-RED Editor | http://localhost:1881 |
| Internal Live Snapshot API | http://localhost:1881/seatsense-internal/snapshot |
| Student Login and Dashboard | http://localhost:1882 |
| Admin Login and Dashboard — Default | http://localhost:1883 |
| Admin Login and Dashboard — Alternative | http://localhost:1885 |

The authenticated student and administrator portals are the primary application interfaces for the final demonstration.

The Node-RED editor and internal APIs are intended for development, integration, and local administration.

### Service Port Summary

| Service | Port |
|---|---|
| Node-RED | 1881 |
| Student Portal | 1882 |
| External MQTT Broker | 1883 |
| Local SeatSense Mosquitto Bridge | 1884 |
| Administrator Portal | 1883 by default, or 1885 when configured |

The external MQTT broker runs on a remote host. A locally installed Mosquitto service may also occupy port `1883`, requiring the administrator portal to use an alternative local port.

---

### 13. Start the Wokwi Devices

Open the four simulation links from the Device Mapping section and start their simulations.

For an initial mixed-occupancy scenario, configure the following sensor distances:

| Device | First Sensor | Second Sensor |
|---|---|---|
| ESP32-01 | 15 cm | 50 cm |
| ESP32-02 | 50 cm | 15 cm |
| ESP32-03 | 15 cm | 50 cm |
| ESP32-04 | 50 cm | 15 cm |

Expected result:

| Metric | Expected Value |
|---|---|
| Total seats | 8 |
| Available seats | 4 |
| Occupied seats | 4 |
| Unknown seats | 0 |
| Occupancy | 50% |

For more stable simulation behavior:

- Open the simulations in separate browser windows.
- Keep the simulation windows visible.
- Avoid minimizing all simulation windows.
- Monitor the serial output and MQTT heartbeats.
- Allow sufficient time for sensor filtering and communication recovery.

Browser background throttling may delay Wokwi simulation execution and result in heartbeat timeouts.

---

## Smart Notification Behavior

### Student Availability Notifications

Students can configure:

- Any available seat.
- A specific seat.
- Preferred zone.
- Group size.
- Adjacent-seat requirements.
- Notification start and end times.
- In-app notifications.
- Email notifications.

The configured preferences are stored in SQLite.

The system evaluates current confirmed seat availability against the student's preferences and notification schedule.

Unknown seats are excluded from availability matching.

Email alerts use the student's verified university email address.

Repeated alerts are suppressed while the same matching condition remains active. A new eligible match may trigger another notification after the matching condition has been reset.

### Notification Schedules

Student notification schedules use Palestine time.

An overnight schedule is supported.

Equal start and end times represent an all-day notification schedule.

### Administrator Notifications

Administrator device alerts are triggered by device ONLINE/OFFLINE state transitions.

The configured administrator recipient receives the corresponding status email.

Device notification delivery and student availability notification delivery are separate application functions.

---

## Testing and Validation

### Automated Regression Tests

The reviewed integrated version has passed 30 automated checks.

| Test Suite | Result |
|---|---|
| Middleware and Multi-Device Scenarios | 7/7 |
| Application Logic | 12/12 |
| Administrator Portal | 2/2 |
| SQLite and Historical Analytics | 9/9 |
| **Total** | **30/30** |

Run the tests from the repository root:

```powershell
node middleware/tests/test-multidevice.cjs

node application/tests/test_application.cjs

node application/tests/test_admin_portal.cjs

python application/tests/test_analytics.py
```

Regression tests should be rerun after changes to the embedded modules, middleware, application logic, authentication services, or database queries.

### Middleware and Multi-Device Tests

- Four devices and eight-seat monitoring.
- Incorrect seat ownership rejection.
- Isolated device failure.
- Prevention of seat recovery from heartbeat alone.
- Recovery using fresh sensor readings.
- Independent heartbeat timeout.
- Isolated sensor fault and recovery.

### Application Tests

- Baseline occupancy and zone recommendation.
- Seat availability changes.
- Adjacent-seat group matching.
- Specific-seat matching.
- Any-seat availability matching.
- Disabled and unverified subscription handling.
- Notification schedule enforcement.
- Overnight notification windows.
- Repeated notification suppression.
- Full-zone detection and recommendations.
- Unknown-state handling.
- Isolation of the legacy demo SMTP node.

### Administrator Portal Tests

- Administrator authentication.
- Protected dashboard and analytics access.
- Rejection of invalid credentials and unauthenticated analytics requests.
- Session invalidation after logout.

These scenarios are grouped into two automated administrator portal tests.

### SQLite and Analytics Tests

- Database initialization.
- Subscription insertion and updates.
- Historical snapshot persistence.
- Duplicate snapshot-record prevention.
- Historical occupancy summary.
- Per-seat usage duration estimation.
- Occupancy trend and zone comparison.
- Exclusion of incomplete snapshots from historical KPIs.
- Correct handling of partial, offline, and zero-occupancy states.

See the detailed test documentation:

[Testing and Validation Results](application/tests/TEST_RESULTS.md)

---

## End-to-End Verification

The integrated prototype has been manually reviewed and tested for the following scenarios:

| Scenario | Expected Behavior | Reviewed Result |
|---|---|---|
| Four ESP32 devices running | Eight seats monitored | Passed |
| Mixed occupancy | Four available and four occupied seats | Passed |
| Live MQTT telemetry | Dashboard updates reflect device data | Passed |
| Student account access | Authenticated student dashboard opens | Passed |
| Administrator login | Protected administrator dashboard opens | Passed |
| Historical database access | Existing history is displayed | Passed |
| Specific-seat matching | Matching availability is displayed | Passed |
| In-app availability notification | Notification appears when the selected seat becomes available | Passed |
| Real student availability email | Email is delivered for an eligible matching seat | Passed |
| Device failure notification | Administrator receives an OFFLINE email | Passed |
| Device recovery notification | Administrator receives an ONLINE email | Passed |
| Isolated sensor failure | The affected seat becomes UNKNOWN while another seat on the same device remains operational | Passed |
| Timed seat maintenance notification | Separate notification after a persistent UNKNOWN state | Not verified |
| Historical occupancy fallback | Estimated occupancy when live data is unavailable | Planned |

### Isolated Sensor Failure Verification

An invalid sensor reading was simulated using temporary fault injection in a Wokwi test copy.

The observed behavior was:

- S1 remained UNKNOWN.
- S2 remained AVAILABLE.
- The remaining system continued operating.
- S1 was excluded from seat availability recommendations.

Temporary fault-injection modifications must be removed after testing and must not be included in the normal firmware.

A dedicated maintenance email after a persistent isolated seat failure was not observed during the reviewed test.

---

## Security and Demo Limitations

SeatSense is an academic simulation prototype and is intended for a controlled local demonstration environment.

### Authentication and Email

- Student registration is restricted to the university email domain.
- Student email verification uses time-limited OTP codes.
- Passwords are stored as salted scrypt hashes.
- Administrator accounts are created through a local setup command.
- The legacy demo SMTP node in the Node-RED flow remains disabled.
- Real SMTP delivery is handled by the student application portal.
- SMTP credentials are supplied through environment variables.
- The administrator fault notification recipient is configurable.
- Passwords, App Passwords, credentials, and local database files must not be committed to GitHub.
- Restarting an authentication portal invalidates its in-memory sessions.

### Network Security

- The public MQTT broker and demo topic namespace must not carry confidential information.
- The external MQTT connection is configured for the academic demonstration and does not provide production-grade confidentiality or authentication.
- The local Mosquitto listener accepts anonymous connections on loopback.
- The application portals are intended for localhost use.
- The Node-RED editor, internal APIs, and local portals must not be exposed directly to the public internet.
- A production deployment would require authenticated MQTT, TLS, HTTPS, stronger access controls, protected service-to-service communication, and secure secret management.

### Simulation and Analytics Limitations

- Physical sensor performance has not been validated beyond the simulation.
- Browser background throttling can delay heartbeat messages.
- Public MQTT connectivity is dependent on external network availability.
- Historical records include academic demonstration and test readings.
- Occupancy durations are estimates based on recorded intervals.
- Historical occupancy averages are snapshot-based.
- Unknown states do not represent confirmed free seats.
- Device-state notification functionality does not guarantee persistent seat-level maintenance alerts.
- The historical fallback feature is currently planned rather than implemented.

---

## Team Members and Contributions

| Team Member | Role | Contributions |
|---|---|---|
| Hala Shream | Embedded Systems and IoT Devices | Wokwi device simulations, ESP32 sensor integration, ultrasonic distance measurement, occupancy detection, calibration, hysteresis, and LED control |
| Rajaa Ayyash | Communication, Middleware and System Integration | MQTT architecture, broker bridge, reusable ESP32 communication module, message validation, heartbeat monitoring, state management, failure recovery, integration testing, and integration review |
| Dana Morgan | Smart Applications and Analytics | Student and administrator dashboards, seat recommendations, personalized notifications, subscription management, historical data processing, occupancy analytics, student authentication, OTP verification, administrator authentication, real SMTP integration, and device-state email notifications |

### Shared Team Contributions

- Five-layer IoT architecture design.
- MQTT data contracts.
- Database integration.
- Application integration.
- System debugging.
- End-to-end verification.
- Regression testing.
- Project documentation.
- Final presentation and demonstration preparation.

---

## Development Workflow

The project uses Git branches and pull requests to organize individual contributions and integrated development.

| Branch | Purpose |
|---|---|
| `main` | Stable project releases |
| `develop` | Reviewed team development |
| `feature/embedded` | Embedded system implementation |
| `feature/middleware` | Communication and middleware |
| `feature/application` | Application functionality |
| `integration/seatsense` | Integrated prototype and system validation |

Feature updates are developed on separate branches and reviewed through pull requests before integration.

The authentication and notification system was developed and submitted through the `dana/final-tested-version` branch.

Integration fixes include configurable administrator notification recipients, corrected email formatting, and updated application setup instructions.

All developers should preserve the agreed MQTT and application integration contracts.

Changes to shared modules must be coordinated with the other team members.

---

## Planned Enhancements

Potential future enhancements include:

- Historical occupancy estimation during loss of live seat information.
- Time-based zone availability prediction.
- Historical fallback with clear live-versus-estimated data indicators.
- Persistent UNKNOWN seat maintenance notifications with configurable delays.
- Aggregated device, zone, and system-wide failure alerts.
- Improved alert deduplication during widespread communication failures.
- More comprehensive automated authentication and SMTP integration tests.
- Production-grade security and encrypted communication.
- Physical hardware validation.

These enhancements are not presented as completed capabilities of the current integrated prototype.

---

## Project Status

Integrated academic IoT prototype with implemented and tested embedded sensing, MQTT communication, middleware processing, authentication, seat availability notifications, device status notifications, and historical analytics.

The repository includes:

- Embedded firmware.
- Wokwi simulation references.
- Reusable MQTT communication modules.
- Middleware flows.
- Application source code.
- Sanitized integrated Node-RED flows.
- Authentication portals.
- Database schema.
- Setup instructions.
- Regression tests.
- Integration contracts.
- Project documentation.

SeatSense demonstrates an end-to-end distributed IoT architecture with live monitoring, fault isolation, smart automation, authenticated application access, and historical decision support.

---

## Historical Availability Fallback

SeatSense provides a historical availability estimation
feature that maintains useful student guidance when
real-time seat readings become unavailable.

Instead of displaying outdated or unconfirmed readings
as actual seat availability, the system analyzes previously
recorded occupancy patterns stored in SQLite and provides
clearly labeled zone-level estimates.

### Operating Modes

| Mode | Condition | System Behavior |
|---|---|---|
| LIVE | All eight seats have confirmed readings | Displays actual real-time seat availability and occupancy. |
| PARTIAL | Some seats have confirmed readings | Uses confirmed readings only and excludes unknown seats from recommendations. |
| HISTORICAL | All seats are unknown, or the live snapshot is unavailable or invalid, and sufficient historical data exists | Displays historical zone-level availability estimates. |
| UNAVAILABLE | Live data is unavailable and historical data is insufficient or inaccessible | Displays an unavailable state without generating artificial estimates. |

### Historical Estimation Method

The historical estimation algorithm uses the existing
`seat_history` table in the SeatSense SQLite database.

The algorithm:

1. Retrieves historical records from the previous 30 days.
2. Accepts only complete snapshots containing all eight
   correctly assigned seats.
3. Excludes snapshots containing unknown statuses,
   incomplete readings, invalid zone assignments,
   or invalid timestamps.
4. Selects one valid snapshot per five-minute time bucket
   to reduce excessive sampling of frequently recorded states.
5. Prioritizes historical samples from the same weekday
   and hour when sufficient multi-day samples are available.
6. Falls back to same-hour samples or recent historical
   samples when more specific patterns are unavailable.
7. Requires a minimum of three sampled windows before
   generating estimates.
8. Uses the Asia/Hebron timezone for historical time matching.

The minimum sample requirement is intended for prototype
demonstration and does not represent a guarantee of
statistical reliability.

### Estimation Metrics

For each zone, the system calculates:

- Estimated availability percentage: the average proportion
  of available seats across the selected historical snapshots.
- Estimated occupancy percentage: the complementary
  proportion of occupied seats.
- Historical frequency of at least one available seat:
  the percentage of selected snapshots containing at
  least one available seat in the zone.
- Sample count and number of represented days.
- Historical zone recommendation.

The recommended zone is selected using historical free-seat
frequency and average availability. Zones with no historical
availability are not recommended.

### Student Dashboard

When historical estimation mode is active, the student
dashboard displays:

- A Historical Estimation Mode indicator.
- Historical availability and occupancy percentages for
  Zone A and Zone B.
- Visual availability and occupancy bars.
- The number of historical sampled windows and days.
- Historical frequency of at least one free seat.
- A suggested zone based on historical observations.
- Clear warnings that estimates are not live availability.

Individual seat statuses remain UNKNOWN until fresh,
confirmed sensor readings are received.

Live availability and occupancy metrics are displayed as
N/A when no confirmed readings are available.

### Automatic Recovery

The dashboard continuously checks for updated seat data.

When valid sensor readings become available again,
the system automatically transitions from HISTORICAL
or UNAVAILABLE mode to PARTIAL or LIVE mode without
requiring a manual page refresh.

Historical estimates are cached for up to 30 seconds
to reduce repeated database queries. Confirmed live
readings take priority over cached historical estimates.

### API Integration

The existing authenticated student endpoint:

    GET /api/seats

provides the following additional fields:

- `dataMode`
- `fallbackReason`
- `historicalEstimate`

Supported fallback reasons include:

- `ALL_SEATS_UNKNOWN`
- `LIVE_DATA_UNAVAILABLE`
- `INVALID_SNAPSHOT`

Historical estimation does not replace individual live
seat statuses or create confirmed availability.

The existing student email alert system continues to
use actual live snapshot data.

### Implementation Files

| File | Responsibility |
|---|---|
| `application/analytics/historical-fallback.cjs` | Historical sampling, statistical estimation, and zone recommendations. |
| `application/auth/student-snapshot.cjs` | Live data validation, fallback mode selection, caching, and recovery. |
| `application/auth/portal.cjs` | Integration with the authenticated student API. |
| `application/auth/student-ui.js` | Historical estimation display and automatic UI mode transitions. |
| `application/auth/student-ui.css` | Responsive historical estimation interface styling. |
| `application/tests/test_historical_fallback.cjs` | Historical estimation automated tests. |
| `application/tests/test_student_snapshot.cjs` | Student snapshot and fallback automated tests. |

### Validation

The feature was successfully validated using:

- Four simulated ESP32 devices and eight seats.
- Partial device recovery.
- Full device recovery.
- Complete sensor communication loss.
- Node-RED service interruption.
- Automatic recovery after Node-RED restart.
- Insufficient historical data scenarios.
- Invalid live snapshot and database failure scenarios.

All 42 automated tests across the existing system and
the historical fallback feature passed.

### Limitations

Historical estimates are based on previously recorded
observations, including simulation and test readings.

They are not guaranteed predictions, confirmed seat
availability, or reservations.

Historical fallback requires the student portal and
historical database to remain accessible.

The reliability of historical estimates depends on the
quantity, quality, and representativeness of collected
occupancy data.

---

## Administrator Device Alert Aggregation

SeatSense aggregates device connectivity notifications to
reduce unnecessary administrator email volume during
simultaneous device failures and recoveries.

### Aggregation Behavior

- Device status changes are collected within a five-second
  notification window.
- A single device event retains the original individual
  email template.
- Multiple events within the same window are combined
  into one consolidated email.
- Mixed ONLINE and OFFLINE events are included in a
  combined device status summary.
- Duplicate and invalid transitions are excluded.
- Device event ordering is preserved.
- SMTP failures are reported without falsely marking
  notifications as successfully delivered.

### Notification Content

Aggregated emails include:

- Number of affected devices.
- Device identifiers and locations.
- Associated seats.
- Previous status and status at detection.
- Individual event detection timestamps.
- Recommended administrator actions.

### System Independence

Alert aggregation does not modify the existing heartbeat
timeout, real-time seat updates, student email preferences,
authentication, historical analytics, or availability
fallback behavior.

The aggregation queue operates in memory. Pending events
are not persisted across unexpected portal shutdowns.

### Manual Validation

During testing:

- Four ONLINE events were combined into one email.
- Four OFFLINE events produced two emails, containing
  three devices and one device respectively.
- Individual device alerts retained their original design.
- No repeated alert was received while an individual
  device remained offline.

The combined failure and recovery scenario reduced the
number of emails from eight to three, a 62.5% reduction
in this test.

The number of emails depends on the timing of device
status transitions.

### Final Regression Validation

Following the administrator alert aggregation improvement,
all 49 automated tests passed successfully.

Integrated Node-RED flow generation completed without
unexpected changes.

---

## Smart Fault Diagnosis & Incident Management

SeatSense includes an intelligent system health monitoring
and incident management mechanism designed to improve system
reliability, fault detection, and operational visibility.

### System Health Center

The administrator dashboard provides a dedicated health
monitoring section displaying:

- Online and offline ESP32 devices.
- Individual device connectivity status.
- Associated seat and sensor states.
- Suspected sensor faults.
- Active incidents.
- Recently resolved incidents.
- Observed device uptime percentages.
- Observed online and offline durations.
- Incident timestamps and elapsed durations.
- Recommended troubleshooting actions.
- Incident notification status.

### Intelligent Fault Diagnosis

The system distinguishes between different failure scenarios:

| Failure type | Detection mechanism |
|---|---|
| Device offline | Existing heartbeat timeout mechanism |
| Suspected sensor fault | Sustained UNKNOWN seat readings while the associated device remains online |
| MQTT broker interruption | Broker connectivity status |
| Monitoring interruption | Missing health snapshots |

A suspected sensor fault is identified when an individual seat
remains UNKNOWN for at least 30 seconds while its associated
ESP32 device is online and broker connectivity is confirmed.

Temporary invalid readings do not immediately trigger incidents.

When a device goes offline, its associated UNKNOWN seats are
not incorrectly classified as independent sensor faults.

When broker connectivity or health monitoring is unavailable,
the system avoids unsupported device and sensor diagnoses.

An UNKNOWN reading indicates a possible sensor or telemetry
problem rather than a confirmed physical hardware failure.

### Incident Lifecycle Management

Incidents are automatically:

1. Detected and classified.
2. Recorded in the SQLite database.
3. Displayed in the administrator dashboard.
4. Updated while the fault persists.
5. Resolved when valid recovery evidence becomes available.
6. Preserved in the resolved incident history.

Previously recorded incidents remain available after
application restarts.

Duplicate observations do not create duplicate active incidents.

### Device Reliability Monitoring

The system calculates observed device uptime using confirmed
online and offline observation intervals.

Observed uptime is calculated as:

    Uptime (%) = Online Time / (Online Time + Offline Time) ? 100

Monitoring gaps and unverified device states are excluded.

These measurements represent observed reliability rather
than guaranteed lifetime availability.

### Administrator Notifications

Suspected sensor faults and sensor recovery events generate
administrator email notifications.

The notification mechanism:

- Prevents duplicate incident notifications.
- Groups pending sensor incident notifications when possible.
- Records notification delivery states in SQLite.
- Exposes failed or unconfirmed email attempts.
- Uses the configured SEATSENSE_ADMIN_ALERT_EMAIL recipient.

Existing device connectivity notifications continue through
the previously implemented administrator alert aggregation
mechanism.

This avoids introducing duplicate device offline and
recovery emails.

### System Architecture

The health monitoring mechanism integrates with the existing
SeatSense architecture through an independent health bridge:

    ESP32 Sensors
          |
          v
    MQTT Broker
          |
          v
    Node-RED Middleware
          |
          v
    Independent Health Snapshot Bridge
          |
          v
    Incident Management Service
          |
          +--> SQLite Incident History
          |
          +--> Administrator Email Notifications
          |
          +--> Administrator System Health Center

The existing occupancy processing, student notifications,
historical analytics, authentication, and historical
availability fallback remain operational.

### Fault Recovery and Resilience

When live monitoring becomes unavailable:

- Device and sensor states are marked as unverified.
- Unsupported fault classifications are avoided.
- Monitoring interruptions are recorded.
- The student dashboard can activate historical estimation mode.

When live data becomes available again:

- Confirmed device and seat states are restored.
- Recovered incidents are resolved automatically.
- The student dashboard returns to partial or live operation.
- Incident history remains available for administrator review.

### Validation

The implementation was validated using automated tests and
four simulated ESP32 devices in Wokwi.

Validation included isolated device failures, suspected sensor
faults, monitoring interruptions, historical fallback,
automatic recovery, persistent incident history, and
notification handling.

All 68 automated validation checks passed successfully.

## Offline Data Buffering and Automatic Telemetry Recovery

SeatSense extends its fault-tolerant architecture with an independent
offline telemetry buffering and recovery mechanism.

The feature allows ESP32 devices to continue collecting seat observations
during temporary MQTT connectivity interruptions while the device remains
powered and operational.

### Key Features

- Independent RAM-based FIFO buffer for each ESP32 device.
- Buffer capacity of 128 observations per device.
- Periodic observation sampling and seat-state change recording.
- Continued sensor monitoring during temporary MQTT disconnection.
- Automatic transmission of buffered observations after reconnection.
- Unique boot identifiers and sequential observation identifiers.
- Application-level storage acknowledgments (ACK).
- Idempotent storage to prevent duplicate database records.
- Estimated capture timestamps and explicit queued durations.
- Buffer overflow tracking through reported drop counters.
- Persistent telemetry archiving using SQLite.
- Independent MQTT and Node-RED archival processing.

### Data Recovery Workflow

1. The ESP32 continues monitoring its assigned ultrasonic sensors.
2. Observations are added to the local FIFO buffer.
3. During an MQTT interruption, observations remain queued.
4. When connectivity returns, buffered observations are transmitted.
5. The backend validates and stores each observation in SQLite.
6. A storage acknowledgment is returned to the originating device.
7. The ESP32 removes the acknowledged observation from its buffer.

Observations remain queued until a matching storage acknowledgment
is received.

### Administrator Monitoring

The Admin Dashboard includes a dedicated Offline Data Buffering section
that displays:

- Total stored observations.
- Recovered or delayed observations.
- Reported buffer overflow drops.
- Number of reporting ESP32 devices.
- Individual device archive statistics.
- Recently recovered or delayed observations.
- Estimated capture times, storage times and queued durations.

### Integration with Existing Features

Buffered telemetry is processed through a separate archival pipeline.

Recovered observations do not overwrite current live seat availability,
trigger outdated student notifications or create artificial historical
occupancy snapshots.

The existing heartbeat monitoring, administrator connectivity alerts,
historical availability fallback, seat recommendations, authentication,
notification aggregation and smart fault diagnosis remain operational.

### Practical Validation

The feature was successfully validated using four ESP32 devices and
eight ultrasonic sensors simulated in Wokwi.

During a controlled 60-second MQTT interruption on ESP32-01:

- Sensor sampling continued.
- Seat S1 changed from AVAILABLE to OCCUPIED and back to AVAILABLE.
- Twelve observations accumulated in the local buffer.
- MQTT connectivity was automatically restored.
- All twelve queued observations received storage acknowledgments.
- The pending buffer count returned to zero.

Final four-device dashboard observations:

| Metric | Observed result |
| --- | ---: |
| Stored observations | 252 |
| Recovered or delayed observations | 20 |
| Reported drops | 0 |
| Reporting devices | 4/4 |
| Online devices | 4/4 |
| Active sensor faults | 0 |
| Open incidents | 0 |

These values represent the observed validation session rather than
fixed system limits or performance guarantees.

### Design Limitations

- The device buffer is volatile RAM and does not survive power loss
  or device restart.
- Buffer capacity is finite; observations may be dropped when it is full.
- Reported drops do not include unreported data lost during a restart.
- Capture timestamps are estimated using device monotonic time and
  server receipt time.
- Archived observations are separate from snapshot-based occupancy
  analytics.
- The public MQTT broker configuration is intended for demonstration
  and is not a production-grade authenticated transport.

### Final Regression Validation

All 81 executed Node.js and Python automated checks passed successfully.

Integrated Node-RED flow generation completed successfully and produced
an identical SHA-256 file hash when regenerated.

All four updated ESP32 firmware simulations operated successfully in Wokwi.

The local Windows host C++ test could not complete because the installed
MinGW toolchain could not execute its assembler (as.exe).
This environmental limitation is recorded separately from the successful
automated checks and practical Wokwi validation.
