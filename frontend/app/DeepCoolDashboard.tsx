"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Reading = {
  temperature: number;
  moisture: number;
  pumpOn: boolean;
  receivedAt: string;
  deviceId?: string;
  rssi?: number;
};

type Mode = "simulation" | "live";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ??
  "http://localhost:8787";

const initialReading: Reading = {
  temperature: 31.8,
  moisture: 58,
  pumpOn: false,
  receivedAt: "2026-01-01T00:00:00.000Z",
  deviceId: "DeepCool Simulator",
};

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-MY", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: "Asia/Kuala_Lumpur",
  }).format(new Date(value));
}

export function DeepCoolDashboard() {
  const [mode, setMode] = useState<Mode>("simulation");
  const [reading, setReading] = useState<Reading>(initialReading);
  const [history, setHistory] = useState<Reading[]>([initialReading]);
  const [connection, setConnection] = useState<"online" | "waiting" | "offline">("online");
  const [notice, setNotice] = useState("Simulation is producing live sample data.");

  const recordReading = useCallback((next: Reading) => {
    setReading(next);
    setHistory((current) => [...current.slice(-23), next]);
  }, []);

  useEffect(() => {
    if (mode !== "simulation") return;

    setConnection("online");
    setNotice("Simulation is producing live sample data.");

    const timer = window.setInterval(() => {
      setReading((current) => {
        const heatDrift = current.pumpOn ? -0.22 : 0.1;
        const temperature = Math.min(
          39,
          Math.max(24, current.temperature + heatDrift + (Math.random() - 0.5) * 0.18),
        );
        const pumpOn = temperature >= 33 && current.moisture < 80;
        const moisture = Math.min(
          100,
          Math.max(0, current.moisture + (pumpOn ? 1.5 : -0.16)),
        );
        const next = {
          ...current,
          temperature: Number(temperature.toFixed(1)),
          moisture: Number(moisture.toFixed(0)),
          pumpOn,
          receivedAt: new Date().toISOString(),
        };
        setHistory((items) => [...items.slice(-23), next]);
        return next;
      });
    }, 2000);

    return () => window.clearInterval(timer);
  }, [mode]);

  useEffect(() => {
    if (mode !== "live") return;

    setConnection("waiting");
    setNotice("Waiting for a measurement from your ESP32…");

    const stream = new EventSource(`${API_URL}/api/measurements/stream`);

    stream.onopen = () => {
      setConnection("online");
      setNotice("Connected to the DeepCool backend.");
    };

    stream.onmessage = (event) => {
      const data = JSON.parse(event.data) as Reading;
      recordReading(data);
      setConnection("online");
      setNotice(`Receiving ${data.deviceId ?? "ESP32"} measurements.`);
    };

    stream.onerror = () => {
      setConnection("offline");
      setNotice(`Backend not found at ${API_URL}. Start it, then leave this mode selected.`);
    };

    return () => stream.close();
  }, [mode, recordReading]);

  const heatLevel = Math.min(100, Math.max(0, ((reading.temperature - 20) / 20) * 100));
  const statusText = reading.pumpOn ? "Cooling active" : reading.temperature >= 33 ? "Cooling queued" : "System stable";

  const chartMax = useMemo(
    () => Math.max(35, ...history.map((item) => item.temperature)),
    [history],
  );

  function addHeat() {
    if (mode !== "simulation") return;
    recordReading({
      ...reading,
      temperature: Math.min(39, Number((reading.temperature + 2.5).toFixed(1))),
      receivedAt: new Date().toISOString(),
    });
  }

  function drySoil() {
    if (mode !== "simulation") return;
    recordReading({
      ...reading,
      moisture: Math.max(5, reading.moisture - 18),
      receivedAt: new Date().toISOString(),
    });
  }

  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="DeepCool dashboard home">
          <span className="brand-mark"><i /><i /><i /></span>
          <span>DeepCool <b>Roof System</b></span>
        </a>
        <div className="mode-switch" aria-label="Data source">
          <button className={mode === "simulation" ? "active" : ""} onClick={() => setMode("simulation")}>Simulation</button>
          <button className={mode === "live" ? "active" : ""} onClick={() => setMode("live")}>ESP32 Live</button>
        </div>
      </header>

      <section className="hero" id="top">
        <div>
          <p className="eyebrow">SMART BIOCHAR COOLING · LIVE PROTOTYPE</p>
          <h1>A cooler roof,<br /><em>visible in real time.</em></h1>
        </div>
        <div className={`connection-pill ${connection}`}>
          <span />
          {connection === "online" ? "Data connected" : connection === "waiting" ? "Waiting for data" : "Backend offline"}
        </div>
      </section>

      <section className="dashboard-grid">
        <div className="prototype-card">
          <div className="card-heading">
            <div>
              <p className="section-label">VIRTUAL PROTOTYPE</p>
              <h2>{statusText}</h2>
            </div>
            <span className="update-time">Updated {formatTime(reading.receivedAt)}</span>
          </div>

          <div className={`building-scene ${reading.pumpOn ? "misting" : ""}`}>
            <div className="sun" style={{ opacity: 0.35 + heatLevel / 180 }}><span /></div>
            <div className="cloud cloud-a" />
            <div className="cloud cloud-b" />
            <div className="building">
              <div className="roof-back" />
              <div className="roof-green">
                <span className="plant plant-1" /><span className="plant plant-2" />
                <span className="plant plant-3" /><span className="plant plant-4" />
                <span className="plant plant-5" />
                <div className="mister"><i /><i /><i /><i /><i /></div>
              </div>
              <div className="substrate"><span>BIOCHAR SUBSTRATE</span></div>
              <div className="building-face">
                <div className="temperature-haze" style={{ opacity: heatLevel / 170 }} />
                <div className="window"><span /></div>
                <div className="door" />
                <div className="sensor-tag temp-tag"><i /> DS18B20 <b>{reading.temperature.toFixed(1)}°C</b></div>
              </div>
              <div className="building-side" />
              <div className={`pump-unit ${reading.pumpOn ? "on" : ""}`}>
                <span className="pump-icon">↻</span>
                <div><small>MISTING PUMP</small><b>{reading.pumpOn ? "ON" : "OFF"}</b></div>
              </div>
              <div className="pipe" />
            </div>
            <div className="ground" />
            <div className="scene-caption">Indoor sensor beneath roof · Soil probe inside substrate</div>
          </div>

          <div className="system-logic">
            <span><i className="dot amber" /> Heat threshold <b>33°C</b></span>
            <span><i className="dot blue" /> Wet lockout <b>80%</b></span>
            <span><i className={`dot ${reading.pumpOn ? "green pulse" : "gray"}`} /> Pump <b>{reading.pumpOn ? "running" : "standby"}</b></span>
          </div>
        </div>

        <aside className="measurements">
          <div className="measurement-card temperature-card">
            <div className="metric-top"><span>INDOOR TEMPERATURE</span><i className="thermometer">●</i></div>
            <div className="metric-value">{reading.temperature.toFixed(1)}<small>°C</small></div>
            <div className="meter"><i style={{ width: `${heatLevel}%` }} /></div>
            <p>{reading.temperature >= 33 ? "Above cooling threshold" : `${(33 - reading.temperature).toFixed(1)}°C below pump threshold`}</p>
          </div>

          <div className="measurement-card moisture-card">
            <div className="metric-top"><span>SOIL MOISTURE</span><i className="droplet">◆</i></div>
            <div className="metric-value">{reading.moisture.toFixed(0)}<small>%</small></div>
            <div className="meter"><i style={{ width: `${reading.moisture}%` }} /></div>
            <p>{reading.moisture >= 80 ? "Wet lockout is active" : "Substrate can receive mist"}</p>
          </div>

          <div className={`measurement-card pump-card ${reading.pumpOn ? "active" : ""}`}>
            <div className="pump-status-icon">{reading.pumpOn ? "↻" : "Ⅱ"}</div>
            <div><span>WATER PUMP</span><div className="pump-value">{reading.pumpOn ? "ON" : "OFF"}</div><p>{reading.pumpOn ? "Misting the green roof" : "Waiting for cooling demand"}</p></div>
          </div>

          <div className="history-card">
            <div className="history-head"><span>LAST 48 SECONDS</span><b>Temperature</b></div>
            <div className="mini-chart" aria-label="Recent temperature history">
              {history.map((item, index) => (
                <i key={`${item.receivedAt}-${index}`} style={{ height: `${Math.max(10, (item.temperature / chartMax) * 100)}%` }} title={`${item.temperature}°C`} />
              ))}
            </div>
          </div>
        </aside>
      </section>

      <section className="control-strip">
        <div>
          <p className="section-label">{mode === "simulation" ? "DEMONSTRATION CONTROLS" : "LIVE CONNECTION"}</p>
          <h2>{mode === "simulation" ? "Test how the roof responds" : notice}</h2>
          <p>{mode === "simulation" ? "Add heat or dry the substrate. The pump turns on automatically at 33°C when moisture is below 80%." : `Listening through ${API_URL}`}</p>
        </div>
        {mode === "simulation" ? (
          <div className="demo-buttons">
            <button onClick={addHeat}><span>↑</span> Add 2.5°C heat</button>
            <button onClick={drySoil}><span>−</span> Dry soil 18%</button>
          </div>
        ) : (
          <div className={`live-device ${connection}`}><i /><div><small>DEVICE</small><b>{reading.deviceId ?? "Waiting for ESP32"}</b>{typeof reading.rssi === "number" && <span>Wi-Fi {reading.rssi} dBm</span>}</div></div>
        )}
      </section>

      <section className="data-path">
        <div><span className="step-number">01</span><i className="path-icon">⌁</i><b>Roof sensors</b><p>DS18B20 + YL-69 measure the prototype.</p></div>
        <span className="path-arrow">→</span>
        <div><span className="step-number">02</span><i className="path-icon">▣</i><b>ESP32</b><p>Reads sensors and controls the relay.</p></div>
        <span className="path-arrow">→</span>
        <div><span className="step-number">03</span><i className="path-icon">⌁</i><b>Wi-Fi backend</b><p>Receives a small JSON update every 2 seconds.</p></div>
        <span className="path-arrow">→</span>
        <div><span className="step-number">04</span><i className="path-icon">◫</i><b>This dashboard</b><p>Displays live measurements and pump state.</p></div>
      </section>

      <footer>
        <span>DeepCool Roof System · Engineering prototype dashboard</span>
        <span>Temperature-responsive cooling with PKS biochar substrate</span>
      </footer>
    </main>
  );
}
