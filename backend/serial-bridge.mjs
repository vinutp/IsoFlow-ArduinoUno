import { SerialPort } from "serialport";
import { ReadlineParser } from "@serialport/parser-readline";

const SERIAL_PORT =
    process.env.ARDUINO_PORT || "COM14";

const BACKEND_URL =
    process.env.BACKEND_URL ||
    "http://localhost:8787/api/measurements";

// Calibration is performed in the bridge,
// so the Arduino code remains unchanged.
const RAW_DRY = 850;
const RAW_WET = 350;

let latestTemperature = null;
let latestRawMoisture = null;
let lastValidTemperature = null;

function convertMoistureToPercent(raw) {
    const percentage =
        ((raw - RAW_DRY) * 100) /
        (RAW_WET - RAW_DRY);

    return Math.max(
        0,
        Math.min(100, Math.round(percentage)),
    );
}

const port = new SerialPort({
    path: SERIAL_PORT,
    baudRate: 9600,
});

const parser = port.pipe(
    new ReadlineParser({
        delimiter: "\r\n",
    }),
);

port.on("open", () => {
    console.log(
        `Arduino connected on ${SERIAL_PORT}`,
    );
});

port.on("error", (error) => {
    console.error(
        "Serial-port error:",
        error.message,
    );
});

async function sendToBackend(pumpOn) {
    if (
        lastValidTemperature === null ||
        latestRawMoisture === null
    ) {
        return;
    }

    const moisturePercent =
        convertMoistureToPercent(
            latestRawMoisture,
        );

    const reading = {
        temperature: lastValidTemperature,
        moisture: moisturePercent,
        pumpOn,
        deviceId: "IsoFlow Arduino Uno",
        rawMoisture: latestRawMoisture,
    };

    try {
        const response = await fetch(
            BACKEND_URL,
            {
                method: "POST",
                headers: {
                    "Content-Type":
                        "application/json",
                },
                body: JSON.stringify(reading),
            },
        );

        if (!response.ok) {
            console.error(
                `Backend rejected reading: HTTP ${response.status}`,
            );

            return;
        }

        console.log(
            `Sent: ${reading.temperature}°C, ` +
            `${reading.moisture}%, ` +
            `pump ${pumpOn ? "ON" : "OFF"}`,
        );
    } catch (error) {
        console.error(
            "Bridge error:",
            error.message,
        );
    }
}

parser.on("data", async (line) => {
    const text = line.trim();

    console.log("Arduino:", text);

    // Example: Temperature: 32.50 C
    const temperatureMatch =
        text.match(
            /^Temperature:\s*(-?\d+(?:\.\d+)?)\s*C$/i,
        );

    if (temperatureMatch) {
        latestTemperature =
            Number(temperatureMatch[1]);

        if (
            Number.isFinite(latestTemperature) &&
            latestTemperature >= -55 &&
            latestTemperature <= 125
        ) {
            lastValidTemperature =
                latestTemperature;
        }

        return;
    }

    // Example: Soil Moisture: 600
    const moistureMatch =
        text.match(
            /^Soil Moisture:\s*(\d+)$/i,
        );

    if (moistureMatch) {
        latestRawMoisture =
            Number(moistureMatch[1]);

        return;
    }

    if (text === "Pump ON") {
        await sendToBackend(true);
        return;
    }

    if (text === "Pump OFF") {
        await sendToBackend(false);
        return;
    }

    if (text === "DS18B20 Error") {
        console.error(
            "Temperature sensor error",
        );

        await sendToBackend(false);
    }
});