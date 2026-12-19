#include <WiFi.h>
#include <PubSubClient.h>

const int DEVICE_ID = 4;

// Wi-Fi configuration
const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASSWORD = "";

// MQTT configuration
const char* MQTT_SERVER = "test.mosquitto.org";
const int MQTT_PORT = 1883;
const char* TOPIC_PREFIX = "seatsense/t18-demo-8f42";

WiFiClient espClient;
PubSubClient mqtt(espClient);

char clientId[80];
char statusTopic[100];
char heartbeatTopic[100];

// Timing configuration
unsigned long lastWiFiAttempt = 0;
unsigned long lastMQTTAttempt = 0;
unsigned long lastHeartbeat = 0;
unsigned long lastPublish = 0;

const unsigned long HEARTBEAT_INTERVAL = 10000;
const unsigned long PUBLISH_INTERVAL = 2000;

// Occupancy thresholds
const float OCCUPIED_THRESHOLD = 25.0;
const float AVAILABLE_THRESHOLD = 35.0;

// Sensor calibration
const float CALIBRATION_SCALE = 1.0;
const float CALIBRATION_OFFSET = 0.0;

// Debouncing
const int REQUIRED_READINGS = 3;

// Seat structure
struct Seat {
  int id;
  int trigPin;
  int echoPin;
  int ledPin;
  bool occupied;
  int stableCount;
  float rawDistance;
  float calibratedDistance;
  bool valid;
};

// Two seats per ESP32
Seat seats[] = {
  {(DEVICE_ID - 1) * 2 + 1,
   5, 18, 23, false, 0, 0, 0, false},

  {(DEVICE_ID - 1) * 2 + 2,
   25, 26, 27, false, 0, 0, 0, false}
};

const int SEAT_COUNT = 2;

// Connect to Wi-Fi
void connectWiFi() {
  Serial.println("Connecting to Wi-Fi...");

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD, 6);

  unsigned long startTime = millis();

  while (WiFi.status() != WL_CONNECTED &&
         millis() - startTime < 10000) {
    delay(250);
    Serial.print(".");
  }

  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("Wi-Fi Connected!");
    Serial.print("IP Address: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("Wi-Fi connection failed.");
  }
}

// Automatic Wi-Fi reconnection
void checkWiFi() {
  if (WiFi.status() != WL_CONNECTED &&
      millis() - lastWiFiAttempt >= 5000) {

    lastWiFiAttempt = millis();

    Serial.println("Reconnecting to Wi-Fi...");
    WiFi.reconnect();
  }
}

// Connect to MQTT
void connectMQTT() {
  if (WiFi.status() != WL_CONNECTED) {
    return;
  }

  if (mqtt.connected()) {
    return;
  }

  if (millis() - lastMQTTAttempt < 5000) {
    return;
  }

  lastMQTTAttempt = millis();

  Serial.println("Connecting to MQTT...");

  // Last Will message
  char offlinePayload[100];

  snprintf(
    offlinePayload,
    sizeof(offlinePayload),
    "{\"deviceId\":%d,\"status\":\"OFFLINE\"}",
    DEVICE_ID
  );

  if (mqtt.connect(
        clientId,
        statusTopic,
        1,
        true,
        offlinePayload
      )) {

    Serial.println("MQTT Connected!");

    char onlinePayload[100];

    snprintf(
      onlinePayload,
      sizeof(onlinePayload),
      "{\"deviceId\":%d,\"status\":\"ONLINE\"}",
      DEVICE_ID
    );

    mqtt.publish(statusTopic, onlinePayload, true);

  } else {
    Serial.print("MQTT failed. Error: ");
    Serial.println(mqtt.state());
  }
}

// Read sensor distance
float readDistance(Seat &seat) {
  digitalWrite(seat.trigPin, LOW);
  delayMicroseconds(2);

  digitalWrite(seat.trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(seat.trigPin, LOW);

  long duration = pulseIn(
    seat.echoPin, HIGH, 30000
  );

  if (duration == 0) {
    return -1;
  }

  return duration * 0.0343 / 2;
}

// Process seat data
void processSeat(Seat &seat) {

  float rawDistance = readDistance(seat);

  // Validation
  if (rawDistance < 1.8 || rawDistance > 405) {
    seat.stableCount = 0;
    seat.valid = false;

    Serial.printf(
      "Seat %d | Invalid reading\n",
      seat.id
    );

    return;
  }

  seat.valid = true;
  seat.rawDistance = rawDistance;

  // Calibration
  float distance =
      rawDistance * CALIBRATION_SCALE
      + CALIBRATION_OFFSET;

  seat.calibratedDistance = distance;

  // Hysteresis
  bool newState = seat.occupied;

  if (distance <= OCCUPIED_THRESHOLD) {
    newState = true;
  } else if (distance >= AVAILABLE_THRESHOLD) {
    newState = false;
  }

  // Debouncing
  if (newState != seat.occupied) {
    seat.stableCount++;

    if (seat.stableCount >= REQUIRED_READINGS) {
      seat.occupied = newState;
      seat.stableCount = 0;
    }
  } else {
    seat.stableCount = 0;
  }

  // LED control
  digitalWrite(
    seat.ledPin,
    seat.occupied ? HIGH : LOW
  );
}

// Publish JSON data
void publishSeat(Seat &seat) {

  char topic[120];
  char payload[350];

  snprintf(
    topic,
    sizeof(topic),
    "%s/seats/%d/telemetry",
    TOPIC_PREFIX,
    seat.id
  );

  if (!seat.valid) {
    snprintf(
      payload,
      sizeof(payload),
      "{\"deviceId\":%d,"
      "\"seatId\":%d,"
      "\"error\":\"INVALID_READING\"}",
      DEVICE_ID,
      seat.id
    );
  } else {
    snprintf(
      payload,
      sizeof(payload),
      "{\"deviceId\":%d,"
      "\"seatId\":%d,"
      "\"rawDistance\":%.2f,"
      "\"calibratedDistance\":%.2f,"
      "\"occupied\":%s,"
      "\"status\":\"%s\","
      "\"wifiConnected\":%s,"
      "\"uptimeMs\":%lu}",
      DEVICE_ID,
      seat.id,
      seat.rawDistance,
      seat.calibratedDistance,
      seat.occupied ? "true" : "false",
      seat.occupied ? "OCCUPIED" : "AVAILABLE",
      WiFi.status() == WL_CONNECTED
        ? "true" : "false",
      millis()
    );
  }

  Serial.println(payload);

  if (mqtt.connected()) {
    if (mqtt.publish(topic, payload)) {
      Serial.print("Published: ");
      Serial.println(topic);
    } else {
      Serial.println("Publish failed!");
    }
  }
}

// Send heartbeat
void sendHeartbeat() {

  if (!mqtt.connected()) {
    return;
  }

  if (millis() - lastHeartbeat <
      HEARTBEAT_INTERVAL) {
    return;
  }

  lastHeartbeat = millis();

  char payload[150];

  snprintf(
    payload,
    sizeof(payload),
    "{\"deviceId\":%d,"
    "\"status\":\"ONLINE\","
    "\"uptimeMs\":%lu}",
    DEVICE_ID,
    millis()
  );

  if (mqtt.publish(heartbeatTopic, payload)) {
    Serial.println("Heartbeat sent!");
  } else {
    Serial.println("Heartbeat failed!");
  }
}

// Setup
void setup() {

  Serial.begin(115200);

  for (int i = 0; i < SEAT_COUNT; i++) {
    pinMode(seats[i].trigPin, OUTPUT);
    pinMode(seats[i].echoPin, INPUT);
    pinMode(seats[i].ledPin, OUTPUT);

    digitalWrite(seats[i].ledPin, LOW);
  }

  snprintf(
    clientId,
    sizeof(clientId),
    "SeatSense-8f42-device-%d",
    DEVICE_ID
  );

  snprintf(
    statusTopic,
    sizeof(statusTopic),
    "%s/devices/%d/status",
    TOPIC_PREFIX,
    DEVICE_ID
  );

  snprintf(
    heartbeatTopic,
    sizeof(heartbeatTopic),
    "%s/devices/%d/heartbeat",
    TOPIC_PREFIX,
    DEVICE_ID
  );

  Serial.println("SeatSense IoT Started");

  Serial.print("Device ID: ");
  Serial.println(DEVICE_ID);

  connectWiFi();

  mqtt.setServer(MQTT_SERVER, MQTT_PORT);
  mqtt.setBufferSize(512);
  mqtt.setKeepAlive(30);
  mqtt.setSocketTimeout(3);
}

// Main loop
void loop() {

  checkWiFi();
  connectMQTT();

  mqtt.loop();

  // Process sensor readings
  for (int i = 0; i < SEAT_COUNT; i++) {
    processSeat(seats[i]);
    delay(60);
  }

  // Publish every 2 seconds
  if (millis() - lastPublish >= PUBLISH_INTERVAL) {

    lastPublish = millis();

    for (int i = 0; i < SEAT_COUNT; i++) {
      publishSeat(seats[i]);
    }
  }

  sendHeartbeat();

  delay(500);
}