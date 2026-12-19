#include "MqttCommunication.h"

using namespace SeatSense;

constexpr uint8_t DEVICE_NUMBER = 3;
constexpr uint8_t FIRST_SEAT = (DEVICE_NUMBER - 1) * 2 + 1;

MqttCommunication communication(DEVICE_NUMBER);

constexpr float OCCUPIED_THRESHOLD = 25.0;
constexpr float AVAILABLE_THRESHOLD = 35.0;
constexpr float CALIBRATION_SCALE = 1.0;
constexpr float CALIBRATION_OFFSET = 0.0;

constexpr uint8_t REQUIRED_READINGS = 3;
constexpr uint32_t SENSOR_INTERVAL_MS = 1000;

struct Seat {
    uint8_t id;
    uint8_t trigPin;
    uint8_t echoPin;
    uint8_t ledPin;
    bool known;
    bool occupied;
    bool candidateOccupied;
    uint8_t stableCount;
    float rawDistance;
    float calibratedDistance;
};

Seat seats[] = {
    {FIRST_SEAT, 5, 18, 23, false, false, false, 0, 0, 0},
    {FIRST_SEAT + 1, 25, 26, 27, false, false, false, 0, 0, 0}
};

uint32_t lastReading = 0;

float readDistance(Seat& seat) {
    digitalWrite(seat.trigPin, LOW);
    delayMicroseconds(2);
    digitalWrite(seat.trigPin, HIGH);
    delayMicroseconds(10);
    digitalWrite(seat.trigPin, LOW);

    unsigned long duration =
        pulseIn(seat.echoPin, HIGH, 30000);

    if (duration == 0) {
        return -1;
    }

    return duration * 0.0343f / 2;
}

void processSeat(Seat& seat) {
    float raw = readDistance(seat);

    if (raw < 1.8 || raw > 405) {
        seat.known = false;
        seat.stableCount = 0;

        communication.setSeatStatus(
            seat.id, SeatStatus::INVALID_READING
        );

        Serial.printf("S%u | Invalid reading\n", seat.id);
        return;
    }

    seat.rawDistance = raw;

    float distance =
        raw * CALIBRATION_SCALE + CALIBRATION_OFFSET;

    seat.calibratedDistance = distance;

    bool decisive =
        distance <= OCCUPIED_THRESHOLD ||
        distance >= AVAILABLE_THRESHOLD;

    bool candidate = distance <= OCCUPIED_THRESHOLD;

    if (!decisive ||
        (seat.known && candidate == seat.occupied)) {

        seat.stableCount = 0;

    } else {
        if (seat.stableCount == 0 ||
            seat.candidateOccupied != candidate) {

            seat.candidateOccupied = candidate;
            seat.stableCount = 1;

        } else {
            seat.stableCount++;
        }

        if (seat.stableCount >= REQUIRED_READINGS) {
            seat.occupied = candidate;
            seat.known = true;
            seat.stableCount = 0;
        }
    }

    if (seat.known) {
        communication.setSeatStatus(
            seat.id,
            seat.occupied
                ? SeatStatus::OCCUPIED
                : SeatStatus::AVAILABLE
        );
    }

    Serial.printf(
        "S%u | Raw: %.2f cm | Calibrated: %.2f cm | %s\n",
        seat.id,
        raw,
        distance,
        !seat.known ? "UNKNOWN" :
        seat.occupied ? "OCCUPIED" : "AVAILABLE"
    );
}

void setup() {
    Serial.begin(115200);

    for (Seat& seat : seats) {
        pinMode(seat.trigPin, OUTPUT);
        pinMode(seat.echoPin, INPUT);
        pinMode(seat.ledPin, OUTPUT);
    }

    communication.begin();
}

void loop() {
    uint32_t now = millis();

    if (now - lastReading >= SENSOR_INTERVAL_MS) {
        lastReading = now;

        for (Seat& seat : seats) {
            processSeat(seat);
            delay(60);
        }
    }

    for (Seat& seat : seats) {
        bool ledOn = seat.known
            ? seat.occupied
            : (millis() / 500) % 2;

        digitalWrite(seat.ledPin, ledOn ? HIGH : LOW);
    }

    communication.update();

    delay(10);
}
