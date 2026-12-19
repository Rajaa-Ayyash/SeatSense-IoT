#include "MqttCommunication.h"

using namespace SeatSense;

MqttCommunication communication;

uint32_t lastChange = 0;
bool occupied = false;

void setup() {
    Serial.begin(115200);

    Serial.println("[TEST] SeatSense MQTT Communication");

    communication.begin();

    // Initialize all eight simulated seats
    for (uint8_t seat = 1; seat <= 8; seat++) {
        communication.setSeatStatus(
            seat,
            SeatStatus::AVAILABLE
        );
    }

    lastChange = millis();
}

void loop() {
    uint32_t now = millis();

    // Simulate occupancy changes every 5 seconds
    if (now - lastChange >= 5000) {
        lastChange = now;
        occupied = !occupied;

        communication.setSeatStatus(
            1,
            occupied
                ? SeatStatus::OCCUPIED
                : SeatStatus::AVAILABLE
        );

        communication.setSeatStatus(
            5,
            occupied
                ? SeatStatus::AVAILABLE
                : SeatStatus::OCCUPIED
        );

        Serial.println("[TEST] Simulated seat state change");
    }

    communication.update();

    delay(10);
}
