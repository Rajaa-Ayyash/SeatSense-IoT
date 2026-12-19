#include "MqttCommunication.h"

using namespace SeatSense;

// Standalone test for ESP32-01 (S1 and S2).
// Do not run alongside SeatSense-Device-01.
MqttCommunication communication(1);

uint32_t lastChange = 0;
uint32_t lastRefresh = 0;
bool occupied = false;

void setup() {
    Serial.begin(115200);
    communication.begin();

    communication.setSeatStatus(1, SeatStatus::AVAILABLE);
    communication.setSeatStatus(2, SeatStatus::OCCUPIED);

    lastChange = millis();
    lastRefresh = millis();
}

void loop() {
    uint32_t now = millis();

    if (now - lastChange >= 5000) {
        lastChange = now;
        occupied = !occupied;
        Serial.println("[TEST] Simulated seat state change");
    }

    if (now - lastRefresh >= 1000) {
        lastRefresh = now;

        communication.setSeatStatus(
            1, occupied ? SeatStatus::OCCUPIED : SeatStatus::AVAILABLE
        );

        communication.setSeatStatus(
            2, occupied ? SeatStatus::AVAILABLE : SeatStatus::OCCUPIED
        );
    }

    communication.update();
    delay(10);
}
