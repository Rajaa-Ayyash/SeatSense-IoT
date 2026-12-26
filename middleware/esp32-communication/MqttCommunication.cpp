#include "MqttCommunication.h"
#include <cstdio>
#include <cstring>
#include <esp_system.h>
#include <esp_timer.h>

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

    snprintf(bootId_, sizeof(bootId_), "%08lx%08lx",
        static_cast<unsigned long>(esp_random()),
        static_cast<unsigned long>(esp_random()));
    // begin() is called only once per boot, after the sketch is initialized.
    snprintf(archiveTopic_, sizeof(archiveTopic_), "%s/devices/%s/buffered", BASE_TOPIC, deviceId_);
    snprintf(ackTopic_, sizeof(ackTopic_), "%s/devices/%s/buffer-ack", BASE_TOPIC, deviceId_);
    mqttClient_.setCallback([this](char* topic, uint8_t* payload, unsigned int length) {
        onArchiveAck(topic, payload, length);
    });

    maintainWiFi(millis());
}

void MqttCommunication::update() {
    if (firstSeat_ == 0) {
        return;
    }
    // Keep sampling even when Wi-Fi/MQTT is disconnected.
    refreshSeatFreshness();
    sampleArchive();
    uint32_t now = millis();

    if (demoMqttPaused_) return;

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

    refreshSeatFreshness();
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

        bool periodicUpdate =
            millis() - seat.lastPublishedAt >= SEAT_UPDATE_INTERVAL_MS;

        if (seat.dirty || periodicUpdate) {
            if (publishSeat(i)) {
                seat.dirty = false;
                seat.lastPublishedAt = millis();
            }
        }
    }

    // Existing live messages always take priority over the archive.
    if (!archiveSubscribed_) {
        const uint64_t at = uptimeMs();
        if (!archiveSubscribeAttempted_ || at - lastArchiveSubscribe_ >= 5000ULL) {
            archiveSubscribeAttempted_ = true;
            lastArchiveSubscribe_ = at;
            archiveSubscribed_ = mqttClient_.subscribe(ackTopic_, 1);
            if (!archiveSubscribed_) Serial.println("[BUFFER] ACK subscription unavailable; retry pending");
        }
    }
    if (archiveSubscribed_) flushArchive();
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

    // Clean session: renew the archive subscription independently of live.
    archiveSubscribed_ = false;
    archiveSubscribeAttempted_ = false;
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
        enqueueArchive(seatNumber - firstSeat_);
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
    return !demoMqttPaused_ && WiFi.status() == WL_CONNECTED &&
           mqttClient_.connected();
}

uint64_t MqttCommunication::uptimeMs() {
    // 64-bit monotonic ESP32 timer avoids the millis() rollover for archive ages.
    return static_cast<uint64_t>(esp_timer_get_time()) / 1000ULL;
}

void MqttCommunication::setDemoMqttPaused(bool paused) {
    if (demoMqttPaused_ == paused) return;
    demoMqttPaused_ = paused;
    mqttAttempted_ = false;
    if (paused) {
        wifiClient_.stop(); // Simulate lost transport, NOT a stopped ESP32.
        Serial.println("[BUFFER] Demo MQTT link paused; sensors still running");
    } else {
        Serial.println("[BUFFER] Demo MQTT link resumed");
    }
}

void MqttCommunication::refreshSeatFreshness() {
    for (uint8_t i = 0; i < SEAT_COUNT; ++i) {
        SeatState& seat = seats_[i];
        if (seat.initialized && seat.status != SeatStatus::INVALID_READING &&
            millis() - seat.lastReadingAt >= SENSOR_FRESHNESS_MS) {
            seat.status = SeatStatus::INVALID_READING;
            seat.dirty = true;
            enqueueArchive(i);
        }
    }
}

void MqttCommunication::sampleArchive() {
    const uint64_t now = uptimeMs();
    for (uint8_t i = 0; i < SEAT_COUNT; ++i) {
        if (seats_[i].initialized && now - seats_[i].lastArchivedAt >= SEAT_UPDATE_INTERVAL_MS) {
            enqueueArchive(i);
        }
    }
}

void MqttCommunication::enqueueArchive(uint8_t index) {
    const uint64_t captured = uptimeMs();
    seats_[index].lastArchivedAt = captured;
    // Drop newest on overflow rather than evict an unacknowledged head.
    // The next transmitted record reports the cumulative loss for this boot.
    const uint32_t seq = nextSequence_++;
    if (archiveCount_ == ARCHIVE_CAPACITY) {
        if (droppedTotal_ != UINT32_MAX) ++droppedTotal_;
        Serial.printf("[BUFFER] Full; dropped new record (total=%lu)\n",
            static_cast<unsigned long>(droppedTotal_));
        return;
    }
    const uint16_t tail = (archiveHead_ + archiveCount_) % ARCHIVE_CAPACITY;
    archive_[tail] = {captured, seq, static_cast<uint8_t>(firstSeat_ + index),
        seats_[index].status, !isConnected()};
    ++archiveCount_;
    if (archive_[tail].offlineAtCapture) {
        Serial.printf("[BUFFER] Queued S%u seq=%lu pending=%u\n",
            static_cast<unsigned>(archive_[tail].seatNumber),
            static_cast<unsigned long>(seq), static_cast<unsigned>(archiveCount_));
    }
}

void MqttCommunication::flushArchive() {
    if (!archiveCount_ || !mqttClient_.connected() || !bootId_[0]) return;
    const uint64_t now = uptimeMs();
    // Stop-and-wait ACK. Pace backlog at most four records/second,
    // and retry an unacknowledged record no faster than every three seconds.
    if (archiveSentAny_ && now - lastArchiveSend_ <
        (archiveHeadAttempted_ ? 3000ULL : 250ULL)) return;
    const BufferedReading& reading = archive_[archiveHead_];
    const char* state = reading.status == SeatStatus::INVALID_READING
        ? "INVALID_READING" : statusToString(reading.status);
    char payload[320];
    const int length = snprintf(payload, sizeof(payload),
        "{\"v\":1,\"deviceId\":\"%s\",\"seatId\":\"S%u\",\"bootId\":\"%s\","
        "\"seq\":%lu,\"state\":\"%s\",\"capturedUptimeMs\":%llu,\"sentUptimeMs\":%llu,"
        "\"offlineAtCapture\":%s,\"droppedTotal\":%lu}",
        deviceId_, static_cast<unsigned>(reading.seatNumber), bootId_,
        static_cast<unsigned long>(reading.sequence), state,
        static_cast<unsigned long long>(reading.capturedUptimeMs),
        static_cast<unsigned long long>(now), reading.offlineAtCapture ? "true" : "false",
        static_cast<unsigned long>(droppedTotal_));
    if (length < 0 || static_cast<size_t>(length) >= sizeof(payload)) return;
    archiveSentAny_ = true;
    archiveHeadAttempted_ = true;
    lastArchiveSend_ = now;
    // PubSubClient sends at QoS 0. Publishing successfully is NOT an ACK.
    mqttClient_.publish(archiveTopic_, payload, false);
}

void MqttCommunication::onArchiveAck(char* topic, uint8_t* payload, unsigned int length) {
    if (!archiveCount_ || !archiveHeadAttempted_ || !topic || !payload ||
        strcmp(topic, ackTopic_) != 0) return;
    char expected[40];
    const int n = snprintf(expected, sizeof(expected), "%s:%lu", bootId_,
        static_cast<unsigned long>(archive_[archiveHead_].sequence));
    if (n <= 0 || static_cast<unsigned>(n) != length ||
        memcmp(expected, payload, length) != 0) return;
    archiveHead_ = (archiveHead_ + 1) % ARCHIVE_CAPACITY;
    --archiveCount_;
    archiveHeadAttempted_ = false;
    Serial.printf("[BUFFER] Stored ACK %s pending=%u\n", expected,
        static_cast<unsigned>(archiveCount_));
}

const char* MqttCommunication::statusToString(
    SeatStatus status
) {
    return status == SeatStatus::OCCUPIED
        ? "OCCUPIED"
        : "AVAILABLE";
}

}
