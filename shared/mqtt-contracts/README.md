# SeatSense MQTT Integration Contract

Version: 1.1 (Draft - Mosquitto adaptation)

## Broker Configuration

- Broker: Eclipse Mosquitto
- Local host: localhost
- Port: 1883 (local development)
- Protocol: MQTT 3.1.1
- QoS: 0
- Keep Alive: 15 seconds
- Base topic: seatsense/nnu/demo-7f39a/v1

The broker endpoint for Wokwi will be configured during integration.

## Device and Seat Mapping

- Initial device: ESP32-01
- Zone A: S1, S2, S3, S4
- Zone B: S5, S6, S7, S8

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
