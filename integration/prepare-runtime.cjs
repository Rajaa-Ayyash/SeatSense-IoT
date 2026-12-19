const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");

const runtimeArg = process.argv[2];
assert.ok(runtimeArg, "Usage: node integration/prepare-runtime.cjs <runtime-directory> [--replace]");

const runtime = path.resolve(runtimeArg);
const target = path.join(runtime, "flows.json");

const source = path.join(root, "integration", "complete-flows.json");

const flows = JSON.parse(fs.readFileSync(source, "utf8"));

const databases = flows.filter(n => n.type === "sqlitedb");
assert.equal(databases.length, 1);

const db = path.join(root, "data", "seatsense.db");
databases[0].db = db;

fs.mkdirSync(path.dirname(db), { recursive: true });
fs.mkdirSync(runtime, { recursive: true });

if (fs.existsSync(target)) {
    assert.ok(
        process.argv.includes("--replace"),
        "Runtime already exists. Stop Node-RED before using --replace."
    );

    const backup = target + ".backup-" + Date.now();
    fs.copyFileSync(target, backup);

    console.log("Backup:", backup);
}

fs.writeFileSync(target, JSON.stringify(flows, null, 4) + "\n");

console.log("Runtime:", runtime);
console.log("Database:", db);
console.log("SUCCESS: Runtime flow prepared.");
