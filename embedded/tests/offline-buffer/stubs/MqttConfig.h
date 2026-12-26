// Host test fixture only; deliberately contains no real network configuration.
#pragma once
#include "Arduino.h"
namespace SeatSenseConfig {
constexpr char WIFI_SSID[]="stub";
constexpr char WIFI_PASSWORD[]="";
constexpr char MQTT_HOST[]="stub.invalid";
constexpr uint16_t MQTT_PORT=1883;
constexpr uint8_t DEVICE_COUNT=4,SEAT_COUNT=2;
constexpr char BASE_TOPIC[]="test/seat";
constexpr uint32_t HEARTBEAT_INTERVAL_MS=10000,SEAT_UPDATE_INTERVAL_MS=10000,
    WIFI_RETRY_INTERVAL_MS=5000,MQTT_RETRY_INTERVAL_MS=5000,SENSOR_FRESHNESS_MS=5000;
constexpr uint16_t MQTT_KEEP_ALIVE_SECONDS=15,MQTT_SOCKET_TIMEOUT_SECONDS=3,MQTT_BUFFER_SIZE=512;
}
