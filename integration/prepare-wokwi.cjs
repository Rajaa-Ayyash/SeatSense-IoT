const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

const sketch = fs.readFileSync(
    path.join(root, "embedded/firmware/sketch.ino"),
    "utf8"
);

for (let i = 1; i <= 4; i++) {
    const device = "SeatSense-Device-0" + i;

    const destination = path.join(
        root, "embedded/simulation", device
    );

    fs.writeFileSync(
        path.join(destination, "sketch.ino"),
        sketch.replace(
            "DEVICE_NUMBER = 1;",
            `DEVICE_NUMBER = ${i};`
        ),
        "utf8"
    );

    for (const file of [
        "MqttConfig.h",
        "MqttCommunication.h",
        "MqttCommunication.cpp"
    ]) {
        fs.copyFileSync(
            path.join(root, "middleware/esp32-communication", file),
            path.join(destination, file)
        );
    }

    console.log("Prepared:", device);
}
