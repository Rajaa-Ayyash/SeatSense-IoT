#ifndef SEATSENSE_MQTT_COMMUNICATION_H
#define SEATSENSE_MQTT_COMMUNICATION_H

#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include "MqttConfig.h"

namespace SeatSense {

    enum class SeatStatus : uint8_t {
        AVAILABLE,
        OCCUPIED
    };

    class MqttCommunication {
    public:
        MqttCommunication();

        void begin();
        void update();

        bool setSeatStatus(
            uint8_t seatNumber,
            SeatStatus status
        );

        bool isConnected();

    private:
        struct SeatState {
            SeatStatus status;
            bool initialized;
            bool dirty;
            uint32_t lastPublishedAt;
        };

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

        static const char* statusToString(
            SeatStatus status
        );
    };

}

#endif
