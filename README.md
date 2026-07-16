# IsoFlow — Arduino Uno Real-Time Monitoring System

IsoFlow is a smart green-roof prototype that monitors indoor roof temperature, soil moisture, and pump status in real time.

The Arduino Uno reads the sensors and controls the relay. Measurements are sent through the USB cable to a serial bridge on the laptop. The backend receives the measurements and streams them to the web dashboard.

## System flow

```text
DS18B20 temperature sensor ─┐
                           ├─> Arduino Uno ─> USB serial bridge
YL-69 moisture sensor ─────┘                         │
                                                     v
12 V pump <─ Relay <─ Arduino Uno              Backend server
                                                     │
                                                     v
                                             Frontend dashboard
```

## Main features

- Real-time indoor temperature measurement
- Real-time soil-moisture display
- Live pump ON/OFF status
- Virtual green-roof building display
- Simulation mode for demonstrations without hardware
- Live mode using an Arduino Uno and USB connection

## Project folders

```text
IsoFlow-ArduinoUno/
├── backend/
│   ├── server.mjs
│   ├── serial-bridge.mjs
│   └── package.json
├── frontend/
│   ├── app/
│   ├── public/
│   └── package.json
└── arduinoUno/
    └── deepcool_arduino/
        └── deepcool_arduino.ino
```

The Arduino sketch may be stored elsewhere, but keeping it inside an `arduino/isoflow_uno/` folder makes the repository easier to understand.

## Soil-moisture readings

The Arduino code sends the YL-69 raw analog reading from `A0`. On an Arduino Uno, this is normally between `0` and `1023`.

The serial bridge can convert that raw value into a percentage before sending it to the backend. Accurate percentage conversion needs dry and wet calibration values, for example:

```js
const RAW_DRY = 850;
const RAW_WET = 350;
```

Replace these examples with readings from the actual green-roof substrate:

1. Record the raw reading when the substrate is dry.
2. Wet the substrate and allow excess water to drain.
3. Record the wet reading.
4. Enter both readings in `serial-bridge.mjs`.

## Software requirements

- Arduino IDE
- Node.js
- OneWire Arduino library
- DallasTemperature Arduino library
- A modern web browser

The backend also requires the serial-port packages:

```powershell
npm install serialport @serialport/parser-readline
```

## Upload the Arduino program

1. Connect the Arduino Uno to the laptop using USB.
2. Open the `.ino` file in Arduino IDE.
3. Select **Arduino Uno** under **Tools → Board**.
4. Select the correct COM port under **Tools → Port**.
5. Install the OneWire and DallasTemperature libraries.
6. Upload the sketch.
7. Close Arduino Serial Monitor before starting the serial bridge.

The sketch and serial bridge must use the same baud rate. The current Arduino code uses:

```cpp
Serial.begin(9600);
```

Therefore, `serial-bridge.mjs` must also use:

```js
baudRate: 9600
```

## Run the live system

Use three PowerShell terminals.

### Terminal 1 — backend

```powershell
cd backend
npm install
npm start
```

The backend normally runs at:

```text
http://localhost:8787
```

### Terminal 2 — Arduino USB serial bridge

Replace `COM14` with the port shown in Arduino IDE or Windows Device Manager:

```powershell
cd backend
$env:ARDUINO_PORT="COM14"
node serial-bridge.mjs
```

The bridge should report that the Arduino is connected. Only one program can use the COM port at a time, so close Arduino Serial Monitor and Serial Plotter first.

### Terminal 3 — frontend

```powershell
cd frontend
npm install
npm run dev
```

Open:

```text
http://localhost:3000
```

Select the dashboard's Arduino Uno live mode to view physical measurements.

## Simulation-only demonstration

Physical hardware is not required for simulation mode. Run only the frontend:

```powershell
cd frontend
npm run dev
```

Then open `http://localhost:3000` and keep the dashboard in simulation mode.

## Serial data compatibility

The current Arduino code prints normal text such as:

```text
Temperature: 33.25 C
Soil Moisture: 612
Pump ON
```

Therefore, `serial-bridge.mjs` must parse these text lines. A bridge that accepts only JSON lines beginning with `{` will ignore the current Arduino output and the dashboard will not update.

After reading one complete measurement, the bridge sends data like this to the backend:

```json
{
  "temperature": 33.25,
  "moisture": 48,
  "pumpOn": true,
  "deviceId": "IsoFlow Arduino Uno"
}
```
