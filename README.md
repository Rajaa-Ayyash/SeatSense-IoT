# SeatSense IoT
### Smart Campus Seat Finder

An end-to-end Internet of Things system for real-time campus seat occupancy monitoring, personalized availability notifications, and historical space utilization analytics.

Developed for the Internet of Things course at An-Najah National University.

## Project Overview

SeatSense helps university students find available study seats without physically searching for them. It also provides administrators with historical information to support campus space management.

The integrated prototype monitors eight seats across two zones using four simulated ESP32 devices.

## Key Features

- Real-time monitoring of available, occupied, and unknown seats.
- Ultrasonic distance sensing and edge-based occupancy detection.
- Sensor calibration, hysteresis, and stable-reading filtering.
- MQTT communication with automatic reconnection.
- Device heartbeat monitoring and isolated failure recovery.
- Interactive student dashboard and zone recommendations.
- Specific-seat, group, and adjacent-seat preferences.
- Personalized notification schedules.
- Demo email subscriptions and notification previews.
- SQLite historical data persistence.
- Administrative occupancy analytics and estimated seat usage durations.
- Automated regression testing.

## System Architecture

```mermaid
flowchart TD
    A["4 ESP32 Devices / 8 Ultrasonic Sensors"]
    B["Wi-Fi and HiveMQ Public Broker"]
    C["Local Mosquitto Bridge"]
    D["Node-RED Validation and State Management"]
    E["Smart Automation and Recommendation Engine"]
    F["SQLite Database"]
    G["Student Dashboard"]
    H["Admin Dashboard"]
    I["Notification and Email Preview"]

    A --> B --> C --> D --> E
    E --> G
    E --> F
    F --> H
    E --> I
```

### Five-Layer IoT Architecture

| Layer | Implementation |
|---|---|
| Perception | ESP32, HC-SR04 sensors, LEDs |
| Transport | Wi-Fi, MQTT, HiveMQ, Mosquitto bridge |
| Processing | Node-RED validation, state management, SQLite |
| Application | Student dashboard, notifications, admin dashboard |
| Business | Seat availability, campus utilization, decision support |

## Technology Stack

| Technology | Purpose |
|---|---|
| ESP32 / Arduino C++ | Embedded programming and edge processing |
| Wokwi | Hardware simulation |
| MQTT / PubSubClient | Lightweight device communication |
| HiveMQ | External MQTT connectivity |
| Eclipse Mosquitto | Local MQTT broker and bridge |
| Node-RED | Processing, automation, and system integration |
| SQLite | Persistent history and subscriptions |
| FlowFuse Dashboard 2.0 | Interactive user interfaces |
| JavaScript / Python | Automation and regression testing |
| Git / GitHub | Version control and team collaboration |

## Device Mapping and Live Simulations

| Device | Seats | Zone | Verified Simulation |
|---|---|---|---|
| ESP32-01 | S1, S2 | A | [Open Wokwi](https://wokwi.com/projects/483870209224044545) |
| ESP32-02 | S3, S4 | A | [Open Wokwi](https://wokwi.com/projects/483871513069702145) |
| ESP32-03 | S5, S6 | B | [Open Wokwi](https://wokwi.com/projects/483872016442874881) |
| ESP32-04 | S7, S8 | B | [Open Wokwi](https://wokwi.com/projects/483872367021727745) |

Each ESP32 owns two seats and uses a distinct device identifier.

### Seat States

| State | Meaning |
|---|---|
| AVAILABLE | Confirmed available seat |
| OCCUPIED | Confirmed occupied seat |
| UNKNOWN | Missing, stale, or invalid sensor information |

Unknown seats are never recommended as available. When a device disconnects, only its assigned seats become unknown. Recovery requires fresh sensor readings.

## Application Interfaces

### Student Dashboard

- Live seat map.
- Availability and occupancy counters.
- Zone filtering and recommendations.
- Individual and group seating preferences.
- Personalized alerts and notification schedules.
- Demo email subscription management.

### Admin Dashboard

- Historical occupancy statistics.
- Total records and snapshots.
- Average, peak, and minimum occupancy.
- Peak sampled hour.
- Occupancy trend and zone comparison.
- Estimated occupied and available durations per seat.

Historical occupancy statistics use complete snapshots only. Partial readings are identified as confirmed minimum occupancy, while entirely unknown snapshots are displayed as no data.

## Repository Structure

```text
SeatSense-IoT/
|-- embedded/
|   |-- firmware/
|   |-- simulation/
|   `-- tests/
|-- middleware/
|   |-- esp32-communication/
|   |-- mqtt/
|   |-- node-red/
|   |-- database/
|   `-- tests/
|-- application/
|   |-- automation/
|   |-- dashboard/
|   |-- analytics/
|   `-- tests/
|-- integration/
|   |-- build-flows.cjs
|   |-- prepare-wokwi.cjs
|   |-- complete-flows.json
|   `-- prepare-runtime.cjs
|-- shared/
|-- docs/
`-- README.md
```

## Getting Started

### Prerequisites

- Node.js and npm.
- Node-RED.
- Eclipse Mosquitto.
- Python 3.
- Internet access for the Wokwi simulations and MQTT bridge.

### 1. Clone the repository

```powershell
git clone https://github.com/Rajaa-Ayyash/SeatSense-IoT.git
cd SeatSense-IoT
git switch integration/seatsense
```

### 2. Install Node-RED

```powershell
npm install -g node-red
```

### 3. Prepare the integrated flow

```powershell
node integration/build-flows.cjs
```

### 4. Set up an isolated Node-RED runtime

```powershell
$runtime = Join-Path $HOME ".node-red-seatsense-demo"

New-Item -ItemType Directory -Force $runtime | Out-Null

npm install --prefix "$runtime" @flowfuse/node-red-dashboard@1.41.0 node-red-node-sqlite@3.0.0 node-red-node-email@5.5.2

node integration/prepare-runtime.cjs "$runtime"
```

The runtime preparation script creates a local flow file with an absolute SQLite database path. It does not overwrite existing flows unless explicitly requested.

### 5. Initialize the database

```powershell
python -c "import sqlite3,pathlib; p=pathlib.Path('data'); p.mkdir(exist_ok=True); db=sqlite3.connect(p/'seatsense.db'); db.executescript(pathlib.Path('middleware/database/schema.sql').read_text(encoding='utf-8-sig')); db.close()"
```

### 6. Start the MQTT broker

Open a separate terminal and run:

```powershell
mosquitto -c middleware/mqtt/mosquitto.conf -v
```

Keep this terminal running.

### 7. Start Node-RED

```powershell
node-red --userDir "$runtime" --port 1881 flows.json
```

### 8. Create the administrator account

In a new PowerShell terminal, from the project folder, choose a strong password (at least 12 characters) and run:

```powershell
$env:SEATSENSE_ADMIN_EMAIL = "dana.morgan@gmail.com"
$env:SEATSENSE_ADMIN_PASSWORD = "Choose-A-Strong-Password-Here"
node application/auth/create-admin.cjs
Remove-Item Env:\SEATSENSE_ADMIN_PASSWORD
```

The administrator account is stored separately from student accounts. There is no public admin registration or password-reset route. To change the admin password, run the same setup command with a new password.

### 9. Start the administrator portal

Keep Node-RED running. In another PowerShell terminal, from the project folder, run:

```powershell
node application/auth/admin.cjs
```

Open `http://localhost:1883`. The administrator dashboard is served only after a successful sign-in. The old unauthenticated Admin Dashboard page has been removed from the Node-RED Dashboard flow. The admin portal listens on `127.0.0.1` and is intended for the local demo environment. Do not expose the Node-RED editor or either local portal directly to the public internet.

**If you already prepared the demo runtime before this update:** stop Node-RED first, then regenerate the runtime flow so the old admin page is removed (the script creates a backup):

```powershell
node integration/build-flows.cjs
node integration/prepare-runtime.cjs "$runtime" --replace
```

Restart Node-RED after that.

### 10. Open the application

| Interface | Address |
|---|---|
| Node-RED Editor | http://localhost:1881 |
| Student Dashboard | http://localhost:1881/dashboard/page1 |
| Admin Login & Dashboard | http://localhost:1883 |

### 11. Start the Wokwi devices

Open the four simulation links above and start their simulations.

For an initial mixed-occupancy scenario:

| Device | First Sensor | Second Sensor |
|---|---:|---:|
| ESP32-01 | 15 cm | 50 cm |
| ESP32-02 | 50 cm | 15 cm |
| ESP32-03 | 15 cm | 50 cm |
| ESP32-04 | 50 cm | 15 cm |

Expected result: four available seats, four occupied seats, no unknown seats, and 50% occupancy.

Keep the simulation windows visible to reduce browser background throttling.

## MQTT Configuration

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
| Periodic snapshot | 30 seconds |

See the [MQTT Integration Contract](shared/mqtt-contracts/README.md) and [Application Integration Contract](docs/integration/application-contract.md).

## Testing and Validation

The integrated project passed 28 automated checks.

| Test Suite | Result |
|---|---:|
| Middleware and multi-device scenarios | 7/7 |
| Application logic | 12/12 |
| SQLite and historical analytics | 9/9 |
| **Total** | **28/28** |

Run the tests from the repository root:

```powershell
node middleware/tests/test-multidevice.cjs
node application/tests/test_application.cjs
node application/tests/test_admin_portal.cjs
python application/tests/test_analytics.py
```

### End-to-End Verification

The integrated prototype was manually verified for:

- Four-device and eight-seat monitoring.
- Live MQTT telemetry and dashboard updates.
- Device failure isolation and recovery.
- Historical database writes and database integrity.
- Duplicate history-record prevention.
- Historical analytics and unknown-state handling.
- Specific-seat availability matching.
- Demo subscription persistence and email preview generation.

The automated tests additionally cover group adjacency, schedules, overnight notification windows, and repeated-alert suppression.

See [Test Results](application/tests/TEST_RESULTS.md) for details.

## Security and Demo Limitations

This project is an academic simulation prototype.

- Email notifications use the non-deliverable address `demo.student@example.invalid`.
- SMTP is disabled in the shared flow. Email previews appear in Node-RED Debug.
- The public MQTT broker and demo topic namespace must not carry confidential information.
- The local broker accepts anonymous connections on its loopback listener.
- Local databases, credentials, passwords, and runtime files must not be committed.
- Production deployment would require authenticated MQTT, encrypted transport, access control, and verified email enrollment.
- Physical sensor performance has not been validated beyond the simulation.
- Occupancy durations are estimates based on recorded intervals.

## Team Members & Contributions

| Team Member | Role | Contributions |
|---|---|---|
| **Hala Shream** | Embedded Systems and IoT Devices | Wokwi device simulations, ESP32 sensor integration, ultrasonic distance measurement, occupancy detection, calibration, and LED control. |
| **Rajaa Ayyash** | Communication, Middleware and System Integration | MQTT architecture, broker bridge, reusable ESP32 communication module, message validation, heartbeat monitoring, state management, failure recovery, and integration testing. |
| **Dana Morgan** | Smart Applications and Analytics | Student and administrator dashboards, seat recommendations, personalized notifications, subscription management, historical data processing, and occupancy analytics. |

### Shared Team Contributions

System architecture, MQTT data contracts, database integration, debugging, end-to-end validation, and project documentation.

## Development Workflow

| Branch | Purpose |
|---|---|
| main | Stable releases |
| develop | Reviewed team integration |
| feature/embedded | Embedded system implementation |
| feature/middleware | Communication and middleware |
| feature/application | Application functionality |
| integration/seatsense | Integrated prototype and system validation |

Changes are reviewed through pull requests before merging into the shared development branch.

## Project Status

Integrated academic prototype implemented and tested.

The repository includes the source code, sanitized integrated flows, simulation references, database schema, setup instructions, and regression tests.
