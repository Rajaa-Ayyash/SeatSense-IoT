const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { addBufferBridge } = require("./add-buffer-bridge.cjs");
const { addHealthBridge } = require("./add-health-bridge.cjs");

const root = path.resolve(__dirname, "..");

function load(file) {
    return JSON.parse(
        fs.readFileSync(
            path.join(root, file), "utf8"
        ).replace(/^\uFEFF/, "")
    );
}

const middleware = load(
    "middleware/node-red/seatsense-middleware.json"
);

const application = load(
    "application/automation/SeatSense_Flows.json"
);

const databases = application.filter(
    n => n.type === "sqlitedb"
);

assert.equal(databases.length, 1);

databases[0].db = "./data/seatsense.db";

const flows = [...middleware, ...application];

const ids = flows.map(n => n.id);

assert.equal(
    new Set(ids).size,
    ids.length,
    "Duplicate Node-RED node IDs"
);

const manager = middleware.find(
    n => n.name === "Central State Manager"
);

const occupancy = application.find(
    n => n.name === "Calculate Seat Occupancy"
);

assert.ok(manager && occupancy);

// Locate existing application input nodes
const sources = application.filter(
    n => n.wires?.some(
        output => output.includes(occupancy.id)
    )
);

// Disconnect standalone test inputs
for (const source of sources) {
    assert.equal(
        source.type,
        "inject",
        `Unexpected application input: ${source.name}`
    );

    source.wires = source.wires.map(
        output => output.filter(id => id !== occupancy.id)
    );

    source.d = true;

    console.log("Disabled test input:", source.name);
}

const outId = "bafe98c014d23001";
const inId = "bafe98c014d23002";

assert.ok(!ids.includes(outId));
assert.ok(!ids.includes(inId));

assert.equal(manager.wires.length, 1);

// Middleware output link
manager.wires[0].push(outId);

flows.push({
    id: outId,
    type: "link out",
    z: manager.z,
    name: "Validated Seat Snapshot",
    mode: "link",
    links: [inId],
    x: manager.x + 200,
    y: manager.y + 100,
    wires: []
});

// Application input link
flows.push({
    id: inId,
    type: "link in",
    z: occupancy.z,
    name: "Live Middleware Snapshot",
    links: [outId],
    x: Math.max(80, occupancy.x - 180),
    y: occupancy.y + 100,
    wires: [[occupancy.id]]
});

// Verify the application input contract
const sample = Array.from({ length: 8 }, (_, i) => ({
    seatId: `S${i + 1}`,
    status: [2, 3].includes(i) ? "UNKNOWN" : "AVAILABLE"
}));

const result = new Function("msg", occupancy.func)({
    payload: sample
});

assert.equal(result.payload.total, 8);
assert.equal(result.payload.available, 6);
assert.equal(result.payload.unknown, 2);

const alertFunctionId = "bafe98c014d23003";
const alertHttpId = "bafe98c014d23004";

manager.wires[0].push(alertFunctionId);

flows.push({
    id: alertFunctionId,
    type: "function",
    z: manager.z,
    name: "Prepare Admin Device Alerts",
    func: `
const changes = Array.isArray(msg.deviceChanges)
    ? msg.deviceChanges.filter(c =>
        c &&
        /^ESP32-0[1-4]$/.test(c.deviceId || "") &&
        ["ONLINE", "OFFLINE"].includes(c.newStatus) &&
        ["ONLINE", "OFFLINE", "UNKNOWN"].includes(c.previousStatus) &&
        c.previousStatus !== c.newStatus
    )
    : [];

if (!changes.length) return null;

msg.headers = {"content-type": "application/json"};
msg.payload = {deviceChanges: changes};
return msg;
`,
    outputs: 1,
    timeout: 0,
    noerr: 0,
    initialize: "",
    finalize: "",
    libs: [],
    x: manager.x + 450,
    y: manager.y + 220,
    wires: [[alertHttpId]]
});

flows.push({
    id: alertHttpId,
    type: "http request",
    z: manager.z,
    name: "Send Device Events to Admin Portal",
    method: "POST",
    ret: "obj",
    paytoqs: "ignore",
    url: "http://127.0.0.1:1882/internal/device-events",
    tls: "",
    persist: false,
    proxy: "",
    insecureHTTPParser: false,
    authType: "",
    senderr: false,
    x: manager.x + 700,
    y: manager.y + 220,
    wires: [[]]
});

console.log("SUCCESS: Admin device alert bridge added.");
addHealthBridge(flows, manager);
console.log("SUCCESS: Independent health snapshot bridge added.");
addBufferBridge(flows);
console.log("SUCCESS: Independent buffered telemetry and storage ACK bridge added.");
fs.writeFileSync(
    path.join(root, "integration/complete-flows.json"),
    JSON.stringify(flows, null, 4) + "\n",
    "utf8"
);

console.log("PASS: Application snapshot compatibility");
console.log("SUCCESS: Integrated Node-RED flow generated.");
