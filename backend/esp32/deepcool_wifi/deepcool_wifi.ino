/*
 * DeepCool Roof System: ESP32 telemetry + timed pump control
 *
 * Connections used by this sketch:
 *   DS18B20 DATA -> GPIO 4, with 4.7k resistor from DATA to 3V3
 *   YL-69 AO     -> GPIO 34, module powered from 3V3
 *   Relay IN     -> GPIO 33, relay module powered from 5V/VIN
 *
 * Install Arduino libraries: OneWire and DallasTemperature.
 * Replace WIFI_NAME, WIFI_PASSWORD and LAPTOP_IP before uploading.
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <OneWire.h>
#include <DallasTemperature.h>

const char* WIFI_NAME = "YOUR_WIFI_NAME";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* SERVER_URL = "http://YOUR_LAPTOP_IP:8787/api/measurements";

const int ONE_WIRE_PIN = 4;
const int RELAY_PIN = 33;
const int MOISTURE_PIN = 34;

const float TEMP_ON_C = 33.0;
const float TEMP_OFF_C = 31.0;
const int RAW_DRY = 3500;  // Replace after calibration in dry substrate.
const int RAW_WET = 1500;  // Replace after calibration in wet, drained substrate.
const int MAX_MOISTURE_PERCENT = 80;

const unsigned long MIST_DURATION_MS = 10UL * 1000UL;
const unsigned long REST_DURATION_MS = 20UL * 1000UL;  // Demo: use 120 seconds outdoors.
const unsigned long SENSOR_INTERVAL_MS = 2000UL;
const bool RELAY_ACTIVE_LOW = true;

OneWire oneWire(ONE_WIRE_PIN);
DallasTemperature sensors(&oneWire);

bool coolingDemand = false;
bool pumpOn = false;
bool firstMistAllowed = true;
unsigned long pumpStartTime = 0;
unsigned long lastPumpStopTime = 0;
unsigned long lastSensorTime = 0;
float temperatureC = 0;
int moisturePercent = 0;

void setPump(bool on) {
  pumpOn = on;
  digitalWrite(RELAY_PIN, RELAY_ACTIVE_LOW ? (on ? LOW : HIGH) : (on ? HIGH : LOW));
}

int readMoisture() {
  long total = 0;
  for (int i = 0; i < 10; i++) {
    total += analogRead(MOISTURE_PIN);
    delay(5);
  }
  int raw = total / 10;
  return constrain(map(raw, RAW_DRY, RAW_WET, 0, 100), 0, 100);
}

bool validTemperature(float value) {
  return value != DEVICE_DISCONNECTED_C && !isnan(value) && value >= -55 && value <= 125;
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_NAME, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");
  unsigned long started = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - started < 15000) {
    delay(400);
    Serial.print(".");
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? " connected" : " timed out");
}

void sendMeasurement() {
  connectWiFi();
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  http.begin(SERVER_URL);
  http.addHeader("Content-Type", "application/json");

  String json = "{\"temperature\":" + String(temperatureC, 2) +
                ",\"moisture\":" + String(moisturePercent) +
                ",\"pumpOn\":" + String(pumpOn ? "true" : "false") +
                ",\"deviceId\":\"DeepCool ESP32\"" +
                ",\"rssi\":" + String(WiFi.RSSI()) + "}";

  int status = http.POST(json);
  Serial.printf("Dashboard update: HTTP %d | %s\n", status, json.c_str());
  http.end();
}

void controlPump() {
  unsigned long now = millis();
  bool tooWet = moisturePercent >= MAX_MOISTURE_PERCENT;

  if (!coolingDemand || tooWet) {
    if (pumpOn) {
      setPump(false);
      lastPumpStopTime = now;
    }
    return;
  }

  if (pumpOn && now - pumpStartTime >= MIST_DURATION_MS) {
    setPump(false);
    lastPumpStopTime = now;
    return;
  }

  bool restComplete = now - lastPumpStopTime >= REST_DURATION_MS;
  if (!pumpOn && (firstMistAllowed || restComplete)) {
    setPump(true);
    pumpStartTime = now;
    firstMistAllowed = false;
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  setPump(false);
  analogReadResolution(12);
  sensors.begin();
  connectWiFi();
}

void loop() {
  unsigned long now = millis();
  controlPump();

  if (now - lastSensorTime < SENSOR_INTERVAL_MS) return;
  lastSensorTime = now;

  sensors.requestTemperatures();
  float nextTemperature = sensors.getTempCByIndex(0);
  if (!validTemperature(nextTemperature)) {
    setPump(false);
    coolingDemand = false;
    Serial.println("Temperature sensor error. Pump disabled.");
    return;
  }

  temperatureC = nextTemperature;
  moisturePercent = readMoisture();

  if (temperatureC >= TEMP_ON_C) coolingDemand = true;
  else if (temperatureC <= TEMP_OFF_C) coolingDemand = false;

  controlPump();
  sendMeasurement();
}
