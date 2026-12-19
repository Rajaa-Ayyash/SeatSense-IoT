# SeatSense IoT

An IoT-based smart seat occupancy monitoring system designed to improve
study space utilization through real-time monitoring, intelligent
automation, and historical data analytics.

## Project Overview

SeatSense monitors the occupancy of eight seats using simulated IoT
devices. The system collects sensor readings, processes occupancy
states, and provides real-time information to students and university
administrators.

## Key Features

- Real-time seat occupancy monitoring
- Interactive seat availability map
- MQTT-based device communication
- Edge computing and sensor calibration
- Automatic device reconnection and heartbeat monitoring
- Offline device detection
- Data validation and duplicate detection
- Historical occupancy data storage
- Smart notifications and recommendations
- Occupancy analytics and peak-hour analysis
- Student and administrator dashboards

## System Architecture

The system follows a five-layer IoT architecture:

| Layer | Components |
|---|---|
| Perception | ESP32, occupancy sensors, LEDs |
| Transport | Wi-Fi, MQTT, Mosquitto Broker |
| Processing | Node-RED, SQLite |
| Application | Student and Admin Dashboards |
| Business | Space utilization, analytics, decision support |

## Technology Stack

| Technology | Purpose |
|---|---|
| ESP32 | IoT device controller |
| C++ / Arduino | Embedded firmware |
| Wokwi | Hardware simulation |
| Wi-Fi | Network connectivity |
| MQTT | Device communication |
| Mosquitto | Local MQTT broker and bridge |
| HiveMQ Public | External MQTT broker for academic simulation |
| Node-RED | Data processing and automation |
| SQLite | Data persistence |
| FlowFuse Dashboard 2.0 | User interfaces |

## Repository Structure

```text
SeatSense-IoT/
|-- embedded/
|   |-- firmware/
|   |-- simulation/
|   `-- tests/
|-- middleware/
|   |-- mqtt/
|   |-- esp32-communication/
|   |-- node-red/
|   |-- database/
|   `-- tests/
|-- application/
|   |-- automation/
|   |-- dashboard/
|   |-- analytics/
|   |-- database/
|   `-- tests/
|-- shared/
|   |-- schemas/
|   |-- mqtt-contracts/
|   `-- config/
|-- integration/
|-- docs/
|   |-- architecture/
|   |-- setup/
|   |-- integration/
|   `-- progress/
|-- .env.example
|-- .gitattributes
|-- .gitignore
`-- README.md
```

## Integration Documentation

- [Application Setup and Testing Guide](docs/setup/application.md)

- [MQTT Integration Contract](shared/mqtt-contracts/README.md)
- [Application Integration Contract](docs/integration/application-contract.md)

The planned integration uses HiveMQ for Wokwi connectivity and a local Eclipse Mosquitto bridge for Node-RED communication.
The integration contracts are subject to team approval and testing.


## Team Responsibilities

### Student 1 - Embedded Systems

- Hardware simulation and ESP32 firmware
- Sensor calibration and edge processing
- Seat occupancy detection and LED control

### Student 2 - Communication and Data Processing

- MQTT broker configuration and communication
- Device connectivity and reliability
- Node-RED data processing
- Device and seat state management
- SQLite database and historical data storage

### Student 3 - Automation and Smart Applications

- Smart automation and notifications
- Recommendation logic
- Student and administrator dashboards
- Historical analytics and reporting

## Development Workflow

- `main`: Stable project releases.
- `develop`: Integration and testing.
- `feature/embedded`: Embedded systems development.
- `feature/middleware`: Communication and data processing.
- `feature/application`: Smart application development.

All components must follow the shared MQTT contracts and data schemas.
Changes should be integrated into the develop branch through pull requests.

## Project Status

Under active development.

- [x] Repository structure and draft integration contracts.
- [x] Standalone application implementation.
- [x] Application regression tests reported by Student 3.
- [ ] Integrated embedded and middleware communication.
- [ ] Shared SQLite schema and persistence integration.
- [ ] End-to-end testing and final documentation.

## Academic Context

Developed as an academic project for the Internet of Things course
at An-Najah National University.
