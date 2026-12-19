#include "MqttCommunication.h"
#include <cstdio>

using namespace SeatSenseConfig;

namespace SeatSense {

MqttCommunication::MqttCommunication(uint8_t deviceNumber)
    : firstSeat_(
          deviceNumber >= 1 && deviceNumber <= DEVICE_COUNT
              ? (deviceNumber - 1) * SEAT_COUNT + 1
              : 0
      ),
      deviceId_{},
      clientId_{},
      mqttClient_(wifiClient_),
      seats_{},
      lastWifiAttempt_(0),
      lastMqttAttempt_(0),
      lastHeartbeat_(0),
      wifiAttempted_(false),
      mqttAttempted_(false) {
    if (firstSeat_ == 0) {
        return;
    }

    snprintf(deviceId_, sizeof(deviceId_),
        "ESP32-%02u", static_cast<unsigned int>(deviceNumber));

    snprintf(clientId_, sizeof(clientId_),
        "seatsense-nnu-demo-7f39a-%s", deviceId_);
}

void MqttCommunication::begin() {
    if (firstSeat_ == 0) {
        Serial.println("[MQTT] Invalid device number");
        return;
    }
    WiFi.mode(WIFI_STA);
    WiFi.setAutoReconnect(true);

    mqttClient_.setServer(MQTT_HOST, MQTT_PORT);
    mqttClient_.setKeepAlive(MQTT_KEEP_ALIVE_SECONDS);
    mqttClient_.setSocketTimeout(MQTT_SOCKET_TIMEOUT_SECONDS);

    if (!mqttClient_.setBufferSize(MQTT_BUFFER_SIZE)) {
        Serial.println("[MQTT] Buffer allocation failed");
    }

    maintainWiFi(millis());
}

void MqttCommunication::update() {
    if (firstSeat_ == 0) {
        return;
    }
    uint32_t now = millis();

    maintainWiFi(now);

    if (WiFi.status() != WL_CONNECTED) {
        if (wifiClient_.connected()) {
            wifiClient_.stop();
        }

        mqttAttempted_ = false;
        return;
    }

    maintainMqtt(now);

    if (!mqttClient_.connected()) {
        return;
    }

    if (!mqttClient_.loop()) {
        return;
    }

    now = millis();

    if (now - lastHeartbeat_ >= HEARTBEAT_INTERVAL_MS) {
        if (publishHeartbeat()) {
            lastHeartbeat_ = now;
        }
    }

    for (uint8_t i = 0; i < SEAT_COUNT; i++) {
        SeatState& seat = seats_[i];

        if (!seat.initialized) {
            continue;
        }

        if (seat.status != SeatStatus::INVALID_READING &&
            millis() - seat.lastReadingAt >= SENSOR_FRESHNESS_MS) {
            seat.status = SeatStatus::INVALID_READING;
            seat.dirty = true;
        }

        bool periodicUpdate =
            millis() - seat.lastPublishedAt >= SEAT_UPDATE_INTERVAL_MS;

        if (seat.dirty || periodicUpdate) {
            if (publishSeat(i)) {
                seat.dirty = false;
                seat.lastPublishedAt = millis();
            }
        }
    }
}

void MqttCommunication::maintainWiFi(uint32_t now) {
    if (WiFi.status() == WL_CONNECTED) {
        wifiAttempted_ = false;
        return;
    }

    if (wifiAttempted_ &&
        now - lastWifiAttempt_ < WIFI_RETRY_INTERVAL_MS) {
        return;
    }

    wifiAttempted_ = true;
    lastWifiAttempt_ = now;

    Serial.println("[WiFi] Connecting...");

    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

void MqttCommunication::maintainMqtt(uint32_t now) {
    if (mqttClient_.connected()) {
        return;
    }

    if (mqttAttempted_ &&
        now - lastMqttAttempt_ < MQTT_RETRY_INTERVAL_MS) {
        return;
    }

    mqttAttempted_ = true;
    lastMqttAttempt_ = now;

    char statusTopic[128];
    char willPayload[128];

    snprintf(
        statusTopic,
        sizeof(statusTopic),
        "%s/devices/%s/status",
        BASE_TOPIC,
        deviceId_
    );

    snprintf(
        willPayload,
        sizeof(willPayload),
        "{\"deviceId\":\"%s\",\"status\":\"OFFLINE\"}",
        deviceId_
    );

    Serial.println("[MQTT] Connecting...");

    bool connected = mqttClient_.connect(
        clientId_,
        statusTopic,
        0,
        true,
        willPayload
    );

    if (!connected) {
        Serial.printf(
            "[MQTT] Connection failed. State: %d\n",
            mqttClient_.state()
        );
        return;
    }

    Serial.println("[MQTT] Connected");

    if (!publishConnectionStatus() || !publishHeartbeat()) {
        wifiClient_.stop();
        return;
    }

    lastHeartbeat_ = millis();

    markSeatsForRepublish();
}

bool MqttCommunication::setSeatStatus(
    uint8_t seatNumber,
    SeatStatus status
) {
    if (firstSeat_ == 0 ||
        seatNumber < firstSeat_ ||
        seatNumber >= firstSeat_ + SEAT_COUNT) {
        return false;
    }

    if (status != SeatStatus::AVAILABLE &&
        status != SeatStatus::OCCUPIED &&
        status != SeatStatus::INVALID_READING) {
        return false;
    }

    SeatState& seat = seats_[seatNumber - firstSeat_];
    seat.lastReadingAt = millis();

    if (!seat.initialized || seat.status != status) {
        seat.status = status;
        seat.initialized = true;
        seat.dirty = true;
    }

    return true;
}

bool MqttCommunication::publishConnectionStatus() {
    char topic[128];
    char payload[128];

    snprintf(
        topic,
        sizeof(topic),
        "%s/devices/%s/status",
        BASE_TOPIC,
        deviceId_
    );

    snprintf(
        payload,
        sizeof(payload),
        "{\"deviceId\":\"%s\",\"status\":\"ONLINE\"}",
        deviceId_
    );

    return mqttClient_.publish(topic, payload, true);
}

bool MqttCommunication::publishHeartbeat() {
    char topic[128];
    char payload[128];

    snprintf(
        topic,
        sizeof(topic),
        "%s/devices/%s/heartbeat",
        BASE_TOPIC,
        deviceId_
    );

    snprintf(
        payload,
        sizeof(payload),
        "{\"deviceId\":\"%s\",\"status\":\"ONLINE\"}",
        deviceId_
    );

    bool published = mqttClient_.publish(
        topic,
        payload,
        false
    );

    if (published) {
        Serial.println("[MQTT] Heartbeat sent");
    }

    return published;
}

bool MqttCommunication::publishSeat(uint8_t index) {
    unsigned int seatNumber = firstSeat_ + index;
    char zone = seatNumber <= 4 ? 'A' : 'B';

    char topic[128];
    char payload[192];

    snprintf(topic, sizeof(topic),
        "%s/seats/S%u/status", BASE_TOPIC, seatNumber);

    if (seats_[index].status == SeatStatus::INVALID_READING) {
        snprintf(payload, sizeof(payload),
            "{\"deviceId\":\"%s\",\"seatId\":\"S%u\","
            "\"zone\":\"%c\",\"error\":\"INVALID_READING\"}",
            deviceId_, seatNumber, zone);
    } else {
        snprintf(payload, sizeof(payload),
            "{\"deviceId\":\"%s\",\"seatId\":\"S%u\","
            "\"zone\":\"%c\",\"status\":\"%s\"}",
            deviceId_, seatNumber, zone,
            statusToString(seats_[index].status));
    }

    bool published = mqttClient_.publish(topic, payload, false);

    if (published) {
        Serial.printf("[MQTT] %s\n", payload);
    }

    return published;
}

void MqttCommunication::markSeatsForRepublish() {
    for (uint8_t i = 0; i < SEAT_COUNT; i++) {
        if (seats_[i].initialized) {
            seats_[i].dirty = true;
        }
    }
}

bool MqttCommunication::isConnected() {
    return WiFi.status() == WL_CONNECTED &&
           mqttClient_.connected();
}

const char* MqttCommunication::statusToString(
    SeatStatus status
) {
    return status == SeatStatus::OCCUPIED
        ? "OCCUPIED"
        : "AVAILABLE";
}

}
