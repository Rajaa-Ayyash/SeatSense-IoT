#ifndef SEATSENSE_MQTT_COMMUNICATION_H
#define SEATSENSE_MQTT_COMMUNICATION_H

#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include "MqttConfig.h"

namespace SeatSense {

    enum class SeatStatus : uint8_t {
        AVAILABLE,
        OCCUPIED,
        INVALID_READING
    };

    class MqttCommunication {
    public:
        explicit MqttCommunication(uint8_t deviceNumber = 1);

        void begin();
        void update();

        bool setSeatStatus(
            uint8_t seatNumber,
            SeatStatus status
        );

        bool isConnected();

        // Opt-in Wokwi demonstration: pause only MQTT, not sensor sampling.
        void setDemoMqttPaused(bool paused);

    private:
        struct SeatState {
            SeatStatus status;
            bool initialized;
            bool dirty;
            uint32_t lastPublishedAt;
            uint32_t lastReadingAt;
            uint64_t lastArchivedAt;
        };

        struct BufferedReading {
            uint64_t capturedUptimeMs;
            uint32_t sequence;
            uint8_t seatNumber;
            SeatStatus status;
            bool offlineAtCapture;
        };

        enum : uint16_t { ARCHIVE_CAPACITY = 128 };
        BufferedReading archive_[ARCHIVE_CAPACITY];
        uint16_t archiveHead_ = 0;
        uint16_t archiveCount_ = 0;
        uint32_t nextSequence_ = 1;
        uint32_t droppedTotal_ = 0;
        uint64_t lastArchiveSend_ = 0;
        bool archiveSentAny_ = false;
        bool archiveHeadAttempted_ = false;
        bool archiveSubscribed_ = false;
        bool archiveSubscribeAttempted_ = false;
        uint64_t lastArchiveSubscribe_ = 0;
        bool demoMqttPaused_ = false;
        char bootId_[17] = {};
        char archiveTopic_[128] = {};
        char ackTopic_[128] = {};

        uint8_t firstSeat_;
        char deviceId_[16];
        char clientId_[64];

        WiFiClient wifiClient_;
        PubSubClient mqttClient_;

        SeatState seats_[SeatSenseConfig::SEAT_COUNT];

        uint32_t lastWifiAttempt_;
        uint32_t lastMqttAttempt_;
        uint32_t lastHeartbeat_;

        bool wifiAttempted_;
        bool mqttAttempted_;

        void maintainWiFi(uint32_t now);
        void maintainMqtt(uint32_t now);

        bool publishConnectionStatus();
        bool publishHeartbeat();
        bool publishSeat(uint8_t index);

        void markSeatsForRepublish();
        void sampleArchive();
        void refreshSeatFreshness();
        void enqueueArchive(uint8_t index);
        void flushArchive();
        void onArchiveAck(char* topic, uint8_t* payload, unsigned int length);
        static uint64_t uptimeMs();

        static const char* statusToString(
            SeatStatus status
        );
    };

}

#endif
