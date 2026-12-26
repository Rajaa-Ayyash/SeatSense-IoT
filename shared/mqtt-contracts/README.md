# SeatSense MQTT Integration Contract

Version: 1.3 (Draft - Four-device integration)

## Broker Configuration

| Component | Host | Port |
|---|---|---|
| ESP32 / Wokwi | broker.hivemq.com | 1883 |
| Local Mosquitto | 127.0.0.1 | 1884 |
| Node-RED MQTT | 127.0.0.1 | 1884 |

- Local broker: Eclipse Mosquitto
- External broker: HiveMQ Public Broker
- Protocol: MQTT 3.1.1
- QoS: 0
- Keep Alive: 15 seconds
- Base topic: seatsense/nnu/demo-7f39a/v1

Communication path:

ESP32 (Wokwi) -> HiveMQ -> Mosquitto Bridge -> Node-RED

The MQTT bridge subscribes to SeatSense topics on the external
broker and forwards incoming messages to the local broker.

Configuration file: middleware/mqtt/mosquitto.conf

External-to-local message delivery has been verified using
MQTT CLI tools and Node-RED. Wokwi MQTT communication has also been verified using simulated seat states.

The public broker is restricted to non-sensitive academic
demonstration data and must not be used for production.


## Device and Seat Mapping

| Device ID | Seats | Zone |
|---|---|---|
| ESP32-01 | S1, S2 | A |
| ESP32-02 | S3, S4 | A |
| ESP32-03 | S5, S6 | B |
| ESP32-04 | S7, S8 | B |

Every device has a unique MQTT client ID and may publish
only readings belonging to its assigned seats.


## MQTT Topics

| Topic suffix | Publisher | Subscriber |
|---|---|---|
| seats/+/status | ESP32 | Middleware |
| devices/+/heartbeat | ESP32 | Middleware |
| devices/+/status | ESP32 | Middleware |

All topics use the configured base topic.

## Seat Status Payload

```json
{
  "deviceId": "ESP32-01",
  "seatId": "S1",
  "zone": "A",
  "status": "AVAILABLE"
}
```

Valid incoming states: AVAILABLE, OCCUPIED.

UNKNOWN is assigned by the middleware when data becomes unreliable.

## Sensor Fault Payload

```json
{
  "deviceId": "ESP32-01",
  "seatId": "S1",
  "zone": "A",
  "error": "INVALID_READING"
}
```

Sensor faults use the normal seat status topic without a
status field. The middleware immediately marks the affected
seat UNKNOWN. Other seats remain unaffected.

Only a fresh validated AVAILABLE or OCCUPIED reading
can restore the affected seat when its device is online.


## Heartbeat and Connection Payload

```json
{
  "deviceId": "ESP32-01",
  "status": "ONLINE"
}
```

## Last Will Payload

```json
{
  "deviceId": "ESP32-01",
  "status": "OFFLINE"
}
```

## Timing and Reliability

| Parameter | Value |
|---|---|
| Sensor reading interval | 1 second |
| State change publishing | Immediately |
| Periodic seat update | 10 seconds |
| Heartbeat interval | 10 seconds |
| Device timeout | 30 seconds |
| Seat timeout | 30 seconds |
| Seat snapshot interval | 30 seconds |
| Seat status retain | False |
| Connection status retain | True |
| Automatic reconnection | Enabled |

## Failure Handling

- Missing heartbeat or OFFLINE status marks affected seats UNKNOWN.
- Broker disconnection invalidates affected seat states.
- Stale seat readings mark the affected seat UNKNOWN.
- Recovery requires fresh validated seat readings.
- Heartbeat alone must not restore seat availability.
- UNKNOWN seats must not be counted as available.

## Security

- Do not publish personal information over MQTT.
- Do not commit passwords or credentials.
- Unencrypted MQTT is restricted to controlled development environments.
- Remote broker access must be configured securely.

## Buffered telemetry extension (v1 archive protocol)

The original live topic and payload contracts are unchanged.
This extension is independent of the Central State Manager.

| Topic suffix | Publisher | Subscriber | QoS |
|---|---|---|---|
| devices/+/buffered | ESP32 | Archive bridge | 0 (application ACK/retry) |
| devices/+/buffer-ack | Archive bridge | Owning ESP32 | 1 |

Both topics are unretained. The Mosquitto bridge forwards
buffered events inbound and acknowledgements outbound.

Example observation:

```json
{
  "v": 1,
  "deviceId": "ESP32-01",
  "seatId": "S1",
  "bootId": "aabbccddeeff0011",
  "seq": 16,
  "state": "OCCUPIED",
  "capturedUptimeMs": 49000,
  "sentUptimeMs": 95000,
  "offlineAtCapture": true,
  "droppedTotal": 0
}
```

The ESP32 records state changes and periodic ten-second samples
in a bounded, volatile RAM FIFO (128 records per device). The
queue stops accepting new observations when full and reports
the cumulative number dropped for this boot. A device reset
or power loss can lose unacknowledged records.

An acknowledgement is the plain string `bootId:seq`, for example
`aabbccddeeff0011:16`. It is emitted only after SQLite accepts
the observation or confirms an identical original observation
was previously committed. Each event is uniquely identified
by device ID, random boot ID and sequence number. Retry metadata
may change; conflicting original data is rejected.

The ESP32 retries the oldest pending observation until it
receives its matching storage ACK. The live MQTT path takes
priority and does not replay archived readings.

The capture uptime is preserved. The server estimates wall
clock capture time as receipt time minus the difference
between sent and captured uptime. It is not a synchronized
device timestamp and can be late by transport latency or
affected by simulator timing.

Individual observations are written to `telemetry_archive`,
not `seat_history`. They do not change live occupancy,
eight-seat snapshot KPIs, historical availability estimates,
health incidents or student notifications. The admin
dashboard reports stored, offline/delayed (age ≥15 seconds
or offline at capture) and reported dropped observations.

This is an academic demonstration over the existing public
MQTT namespace, not an authenticated production telemetry
protocol. A public broker cannot guarantee authenticity,
confidentiality or delivery. Use private authenticated MQTT,
TLS and authorized publishers for real deployments.
