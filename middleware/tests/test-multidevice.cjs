const assert = require("node:assert/strict");
const fs = require("node:fs");

const flows = JSON.parse(
    fs.readFileSync(
        "middleware/node-red/seatsense-middleware.json",
        "utf8"
    )
);

const validator = flows.find(
    n => n.name === "Validate MQTT Message"
);

const manager = flows.find(
    n => n.name === "Central State Manager"
);

let now = 100000;
const clock = { now: () => now };

const store = new Map();

const context = {
    get: key => store.get(key),
    set: (key, value) => store.set(key, value)
};

const node = {
    status() {},
    warn() {}
};

new Function("context", "node", manager.initialize)(
    context, node
);

const validate = new Function(
    "msg", "Date", validator.func
);

const processMessage = new Function(
    "msg", "context", "node", "Date", manager.func
);

const BASE = "seatsense/nnu/demo-7f39a/v1";

function send(topic, payload) {
    const [valid, rejected] = validate({
        topic: BASE + "/" + topic,
        payload,
        retain: false
    }, clock);

    assert.ok(valid, rejected?.validationError);

    return processMessage(valid, context, node, clock);
}

function heartbeat(deviceId) {
    return send(`devices/${deviceId}/heartbeat`, {
        deviceId,
        status: "ONLINE"
    });
}

function seat(deviceId, number) {
    return send(`seats/S${number}/status`, {
        deviceId,
        seatId: `S${number}`,
        zone: number <= 4 ? "A" : "B",
        status: "AVAILABLE"
    });
}

function state(number) {
    return store.get("seats")[`S${number}`].status;
}

// Scenario 1: Four devices report all eight seats
for (let i = 1; i <= 4; i++) {
    const id = `ESP32-0${i}`;
    heartbeat(id);
    seat(id, i * 2 - 1);
    seat(id, i * 2);
}

assert.equal(Object.keys(store.get("devices")).length, 4);

for (let i = 1; i <= 8; i++) {
    assert.equal(state(i), "AVAILABLE");
}

console.log("PASS: Four devices and eight seats");

// Scenario 2: Incorrect device ownership
const [valid, rejected] = validate({
    topic: BASE + "/seats/S3/status",
    payload: {
        deviceId: "ESP32-01",
        seatId: "S3",
        zone: "A",
        status: "AVAILABLE"
    }
}, clock);

assert.equal(valid, null);

assert.equal(
    rejected.validationError,
    "Seat belongs to another device"
);

console.log("PASS: Incorrect seat ownership rejected");

// Scenario 3: Device 02 goes offline
const outage = send("devices/ESP32-02/status", {
    deviceId: "ESP32-02",
    status: "OFFLINE"
});

for (let i = 1; i <= 8; i++) {
    assert.equal(
        state(i),
        [3, 4].includes(i) ? "UNKNOWN" : "AVAILABLE"
    );
}

assert.equal(outage.payload.length, 8);
assert.equal(outage.deviceStates.length, 4);

console.log("PASS: Isolated device failure");

// Scenario 4: Heartbeat alone does not restore seats
heartbeat("ESP32-02");

assert.equal(state(3), "UNKNOWN");
assert.equal(state(4), "UNKNOWN");

console.log("PASS: Heartbeat alone does not restore seats");

// Scenario 5: Fresh seat readings restore individual seats
seat("ESP32-02", 3);

assert.equal(state(3), "AVAILABLE");
assert.equal(state(4), "UNKNOWN");

seat("ESP32-02", 4);

assert.equal(state(4), "AVAILABLE");

console.log("PASS: Recovery requires fresh readings");

// Scenario 6: Timeout affects only the silent device
now += 20000;

for (const i of [1, 3, 4]) {
    const id = `ESP32-0${i}`;
    heartbeat(id);
    seat(id, i * 2 - 1);
    seat(id, i * 2);
}

now += 10001;

processMessage(
    { topic: "system/tick" },
    context,
    node,
    clock
);

for (let i = 1; i <= 8; i++) {
    assert.equal(
        state(i),
        [3, 4].includes(i) ? "UNKNOWN" : "AVAILABLE"
    );
}

console.log("PASS: Independent heartbeat timeout");


// Scenario 7: Sensor fault affects only its own seat
send("seats/S1/status", {
    deviceId: "ESP32-01",
    seatId: "S1",
    zone: "A",
    error: "INVALID_READING"
});

assert.equal(state(1), "UNKNOWN");
assert.equal(state(2), "AVAILABLE");

assert.equal(
    store.get("devices")["ESP32-01"].status,
    "ONLINE"
);

seat("ESP32-01", 1);

assert.equal(state(1), "AVAILABLE");

console.log("PASS: Isolated sensor fault and recovery");

console.log("SUCCESS: All seven multi-device scenarios passed.");
