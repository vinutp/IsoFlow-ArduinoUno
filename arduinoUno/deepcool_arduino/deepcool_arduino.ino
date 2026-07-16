#include <OneWire.h>
#include <DallasTemperature.h>

// ---------- Pins ----------
const int DS18B20_PIN = 2;
const int SOIL_PIN = A0;
const int RELAY_PIN = 7;

// ---------- Relay configuration ----------
// This assumes an active-HIGH relay.
const int RELAY_ON = HIGH;
const int RELAY_OFF = LOW;

// ---------- Temperature ----------
const float TEMPERATURE_LIMIT_C = 33.0;

// ---------- Moisture calibration ----------
// Replace these example values with readings from your substrate.
const int RAW_DRY = 850;
const int RAW_WET = 350;

// Pump must stop at 90% moisture.
const int MAX_MOISTURE_PERCENT = 90;

// ---------- Timing ----------
// Pump ON for 2 minutes.
const unsigned long BURST_DURATION_MS =
    2UL * 60UL * 1000UL;

// Pump OFF for 1 minute between bursts.
const unsigned long REST_DURATION_MS =
    1UL * 60UL * 1000UL;

// Read sensors every 2 seconds.
const unsigned long SENSOR_INTERVAL_MS = 2000UL;

// ---------- Sensor objects ----------
OneWire oneWire(DS18B20_PIN);
DallasTemperature sensors(&oneWire);

// ---------- System states ----------
bool pumpOn = false;
bool waitingForRest = false;
bool temperatureSensorValid = false;

unsigned long pumpStartTime = 0;
unsigned long lastPumpStopTime = 0;
unsigned long lastSensorTime = 0;

float latestTemperature = 0.0;
int latestRawMoisture = 0;
int latestMoisturePercent = 0;

// ---------- Pump control ----------
void setPump(bool on) {
  if (pumpOn == on) {
    return;
  }

  pumpOn = on;
  digitalWrite(
      RELAY_PIN,
      on ? RELAY_ON : RELAY_OFF
  );

  Serial.print("Pump: ");
  Serial.println(on ? "ON" : "OFF");
}

// ---------- Moisture conversion ----------
int convertMoistureToPercent(int raw) {
  int percentage =
      map(raw, RAW_DRY, RAW_WET, 0, 100);

  return constrain(percentage, 0, 100);
}

// ---------- Temperature validation ----------
bool temperatureIsValid(float temperatureC) {
  return temperatureC != DEVICE_DISCONNECTED_C &&
         !isnan(temperatureC) &&
         temperatureC >= -55.0 &&
         temperatureC <= 125.0;
}

// ---------- Main pump decision ----------
void controlPump() {
  unsigned long now = millis();

  bool temperatureHigh =
      temperatureSensorValid &&
      latestTemperature >= TEMPERATURE_LIMIT_C;

  bool moistureTooHigh =
      latestMoisturePercent >=
      MAX_MOISTURE_PERCENT;

  /*
   * Stop immediately when:
   * - Temperature is below 33°C
   * - Temperature sensor has failed
   * - Moisture is 90% or higher
   */
  if (!temperatureHigh || moistureTooHigh) {
    if (pumpOn) {
      setPump(false);
      lastPumpStopTime = now;
    }

    /*
     * Cancel the previous rest cycle.
     * A new demand can start immediately later.
     */
    waitingForRest = false;
    return;
  }

  // Stop after the two-minute pump burst.
  if (pumpOn &&
      now - pumpStartTime >=
      BURST_DURATION_MS) {

    setPump(false);
    lastPumpStopTime = now;
    waitingForRest = true;

    return;
  }

  // Check whether the one-minute rest has finished.
  bool restComplete =
      now - lastPumpStopTime >=
      REST_DURATION_MS;

  /*
   * Start immediately when there is no active
   * rest period, or when the rest is complete.
   */
  if (!pumpOn &&
      (!waitingForRest || restComplete)) {

    setPump(true);
    pumpStartTime = now;
    waitingForRest = false;
  }
}

// ---------- JSON output for USB bridge ----------
void sendJsonToLaptop() {
  Serial.print("{\"temperature\":");
  Serial.print(latestTemperature, 2);

  Serial.print(",\"moisture\":");
  Serial.print(latestMoisturePercent);

  Serial.print(",\"pumpOn\":");
  Serial.print(pumpOn ? "true" : "false");

  Serial.print(
      ",\"deviceId\":\"IsoFlow Arduino Uno\""
  );

  Serial.print(",\"rawMoisture\":");
  Serial.print(latestRawMoisture);

  Serial.println("}");
}

void setup() {
  Serial.begin(9600);

  pinMode(RELAY_PIN, OUTPUT);
  digitalWrite(RELAY_PIN, RELAY_OFF);

  sensors.begin();

  Serial.println("IsoFlow Arduino Uno started");
}

void loop() {
  unsigned long now = millis();

  // Continuously check the pump timer.
  controlPump();

  // Wait until the next sensor-reading interval.
  if (now - lastSensorTime <
      SENSOR_INTERVAL_MS) {
    return;
  }

  lastSensorTime = now;

  // Read DS18B20.
  sensors.requestTemperatures();
  latestTemperature =
      sensors.getTempCByIndex(0);

  // Read and convert soil moisture.
  latestRawMoisture =
      analogRead(SOIL_PIN);

  latestMoisturePercent =
      convertMoistureToPercent(
          latestRawMoisture
      );

  temperatureSensorValid =
      temperatureIsValid(
          latestTemperature
      );

  if (!temperatureSensorValid) {
    setPump(false);
    waitingForRest = false;

    Serial.println(
        "DS18B20 error — pump disabled"
    );

    return;
  }

  // Apply new readings before sending data.
  controlPump();
  sendJsonToLaptop();
}
