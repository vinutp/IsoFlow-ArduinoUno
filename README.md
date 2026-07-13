# DeepCool Roof System — virtual prototype

This package has two parts:

- `frontend/` is the visual dashboard. It includes a self-running simulation and an **ESP32 Live** mode.
- `backend/` receives temperature, moisture, and pump-status updates from the ESP32 over Wi-Fi and sends them to the dashboard in real time.

## Run it on your laptop

You need Node.js 22 or newer.

Open one terminal in `backend/`:

```text
npm start
```

Open a second terminal in `frontend/`:

```text
npm install
npm run dev
```

Then open `http://localhost:3000`. The default **Simulation** mode works without any hardware.

## Connect the physical prototype

Yes — the connection is through the **ESP32**. The ESP32 reads the DS18B20 and YL-69, controls the relay, and sends one JSON measurement over Wi-Fi every two seconds.

```text
DS18B20 + YL-69 + relay status
               ↓
             ESP32
               ↓ Wi-Fi HTTP POST
       backend on your laptop
               ↓ live data stream
        frontend dashboard
```

1. Put the laptop and ESP32 on the same Wi-Fi network.
2. Start the backend.
3. Find the laptop's IPv4 address (for example, `192.168.1.25`).
4. Open `backend/esp32/deepcool_wifi/deepcool_wifi.ino` in Arduino IDE.
5. Replace the Wi-Fi name, password, and `YOUR_LAPTOP_IP` in the sketch.
6. Check that `RELAY_PIN` matches the actual relay IN wire. This package uses GPIO 33.
7. Upload the sketch and open Arduino Serial Monitor at 115200 baud.
8. In the dashboard, choose **ESP32 Live**.

The ESP32 sends data to:

```text
http://YOUR_LAPTOP_IP:8787/api/measurements
```

If Windows asks about network access, allow Node.js on **private networks** only. Do not expose this prototype backend directly to the public internet.

## Expected ESP32 data

```json
{
  "temperature": 33.4,
  "moisture": 52,
  "pumpOn": true,
  "deviceId": "DeepCool ESP32",
  "rssi": -61
}
```

## Important hardware note

The web app only displays data; it does not power the pump. The ESP32 controls the relay's `IN` pin. The pump is powered separately by the protected 3S battery circuit through relay `COM` and `NO`.

Keep the 12 V pump circuit off the breadboard, install the 1N4007 across the pump terminals (stripe to pump positive), and use the 3S BMS, a fuse, and secure insulated wiring.
