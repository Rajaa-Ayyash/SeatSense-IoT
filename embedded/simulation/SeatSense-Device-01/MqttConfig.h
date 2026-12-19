#ifndef SEATSENSE_MQTT_CONFIG_H
#define SEATSENSE_MQTT_CONFIG_H

#include <Arduino.h>

namespace SeatSenseConfig {

    // Wokwi Wi-Fi
    constexpr char WIFI_SSID[] = "Wokwi-GUEST";
    constexpr char WIFI_PASSWORD[] = "";

    // External MQTT broker
    constexpr char MQTT_HOST[] = "broker.hivemq.com";
    constexpr uint16_t MQTT_PORT = 1883;

    // Device identity
    constexpr uint8_t DEVICE_COUNT = 4;

    // Shared topic namespace
    constexpr char BASE_TOPIC[] =
        "seatsense/nnu/demo-7f39a/v1";

    // Communication timing
    constexpr uint32_t HEARTBEAT_INTERVAL_MS = 10000;
    constexpr uint32_t SEAT_UPDATE_INTERVAL_MS = 10000;
    constexpr uint32_t WIFI_RETRY_INTERVAL_MS = 5000;
    constexpr uint32_t MQTT_RETRY_INTERVAL_MS = 5000;

    constexpr uint16_t MQTT_KEEP_ALIVE_SECONDS = 15;
    constexpr uint16_t MQTT_SOCKET_TIMEOUT_SECONDS = 3;
    constexpr uint16_t MQTT_BUFFER_SIZE = 512;

    // Seat configuration
    constexpr uint8_t SEAT_COUNT = 2;
    constexpr uint32_t SENSOR_FRESHNESS_MS = 5000;

}

#endif
