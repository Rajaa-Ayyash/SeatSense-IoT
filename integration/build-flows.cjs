const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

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

fs.writeFileSync(
    path.join(root, "integration/complete-flows.json"),
    JSON.stringify(flows, null, 4) + "\n",
    "utf8"
);

console.log("PASS: Application snapshot compatibility");
console.log("SUCCESS: Integrated Node-RED flow generated.");
