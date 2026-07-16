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
    setNotice("Waiting for a measurement from your ARDUINO UNO…");

    const stream = new EventSource(`${API_URL}/api/measurements/stream`);

    stream.onopen = () => {
      setConnection("online");
      setNotice("Connected to the DeepCool backend.");
    };

    stream.onmessage = (event) => {
      const data = JSON.parse(event.data) as Reading;
      recordReading(data);
      setConnection("online");
      setNotice(`Receiving ${data.deviceId ?? "ARDUINO UNO"} measurements.`);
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
      <style>{`
        /* Refined Iso-Flow roof illustration. These rules intentionally live
           in this component so this one file can replace the existing file. */
        .building .roof-green {
          left: 37px;
          top: 14px;
          width: 380px;
          height: 146px;
          background: linear-gradient(145deg, #5f8748 0%, #4d753b 62%, #426735 100%);
          clip-path: polygon(50% 0, 100% 100%, 0 100%);
          filter: drop-shadow(0 7px 2px rgba(38, 61, 34, .18));
          z-index: 4;
        }

        .building .roof-back {
          left: 227px;
          top: 14px;
          width: 250px;
          height: 146px;
          background: linear-gradient(155deg, #426d3a 0%, #365f36 100%);
          clip-path: polygon(0 0, 100% 72%, 76% 100%, 0 100%);
          filter: drop-shadow(0 7px 2px rgba(38, 61, 34, .14));
          z-index: 3;
        }

        .building .roof-back::after {
          content: "";
          position: absolute;
          left: 0;
          right: 0;
          bottom: 0;
          height: 14px;
          background: #62442f;
          opacity: .9;
        }

        .building .substrate {
          top: 150px;
          height: 24px;
          transform: skewX(14deg);
          box-shadow: 0 5px 9px rgba(65, 45, 28, .14);
        }

        .dc-irrigation {
          position: absolute;
          inset: 0;
          z-index: 9;
          pointer-events: none;
        }

        .dc-pump {
          position: absolute;
          right: -5px;
          bottom: 17px;
          width: 78px;
          height: 50px;
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 7px 8px;
          color: #52645f;
          background: #edf1e7;
          border: 3px solid #71857f;
          border-radius: 11px;
          box-shadow: 0 6px 0 #7f8d79, 0 9px 15px rgba(54, 70, 60, .18);
        }

        .dc-pump-wheel {
          width: 25px;
          height: 25px;
          flex: 0 0 25px;
          border: 4px solid #8ea19b;
          border-radius: 50%;
          background: radial-gradient(circle, #71857f 0 3px, transparent 4px);
        }

        .dc-pump b {
          font-size: 8px;
          line-height: 1;
          letter-spacing: .12em;
        }

        .dc-irrigation.is-on .dc-pump {
          color: #2f7398;
          border-color: #4f91b5;
          background: #e9f5f8;
        }

        .dc-irrigation.is-on .dc-pump-wheel {
          border-color: #5aa0c4;
          background: radial-gradient(circle, #3f82a8 0 3px, transparent 4px);
        }

        .dc-pipe-rise,
        .dc-pipe-run,
        .dc-nozzle-post,
        .dc-nozzle-head {
          position: absolute;
          background: #71857f;
          box-shadow: inset 1px 1px 0 rgba(255,255,255,.28);
        }

        .dc-pipe-rise {
          right: 27px;
          bottom: 65px;
          width: 7px;
          height: 165px;
          border-radius: 5px 5px 0 0;
        }

        .dc-pipe-run {
          right: 27px;
          bottom: 224px;
          width: 149px;
          height: 7px;
          border-radius: 5px 0 0 5px;
        }

        .dc-nozzle-post {
          right: 170px;
          bottom: 224px;
          width: 7px;
          height: 77px;
          border-radius: 5px 5px 0 0;
        }

        .dc-nozzle-head {
          right: 157px;
          bottom: 296px;
          width: 33px;
          height: 10px;
          border-radius: 7px 7px 4px 4px;
        }

        .dc-nozzle-head::after {
          content: "";
          position: absolute;
          left: 12px;
          bottom: -6px;
          width: 9px;
          height: 7px;
          border-radius: 0 0 7px 7px;
          background: #536a64;
        }

        .dc-static-mist {
          position: absolute;
          right: 126px;
          bottom: 249px;
          width: 96px;
          height: 48px;
          opacity: 0;
          transition: opacity .25s ease;
        }

        .dc-irrigation.is-on .dc-static-mist { opacity: .9; }

        .dc-static-mist i {
          position: absolute;
          width: 5px;
          height: 8px;
          border-radius: 50% 50% 55% 45%;
          background: #70b7da;
          transform: rotate(20deg);
          box-shadow: 0 0 5px rgba(75, 148, 185, .25);
        }

        .dc-static-mist i:nth-child(1) { left: 44px; top: 2px; }
        .dc-static-mist i:nth-child(2) { left: 29px; top: 12px; transform: rotate(35deg) scale(.85); }
        .dc-static-mist i:nth-child(3) { left: 57px; top: 13px; transform: rotate(-20deg) scale(.85); }
        .dc-static-mist i:nth-child(4) { left: 15px; top: 27px; transform: rotate(45deg) scale(.7); }
        .dc-static-mist i:nth-child(5) { left: 42px; top: 31px; transform: scale(.75); }
        .dc-static-mist i:nth-child(6) { left: 72px; top: 28px; transform: rotate(-35deg) scale(.7); }
        .dc-static-mist i:nth-child(7) { left: 3px; top: 39px; transform: rotate(50deg) scale(.55); }
        .dc-static-mist i:nth-child(8) { left: 86px; top: 40px; transform: rotate(-45deg) scale(.55); }

        @media (max-width: 650px) {
          .dc-pump { right: 0; }
        }
      `}</style>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="DeepCool dashboard home">
          <span className="brand-mark"><i /><i /><i /></span>
          <span>Iso-Flow</span>
        </a>
        <div className="mode-switch" aria-label="Data source">
          <button className={mode === "simulation" ? "active" : ""} onClick={() => setMode("simulation")}>Simulation</button>
          <button className={mode === "live" ? "active" : ""} onClick={() => setMode("live")}>ARDUINO UNO</button>
        </div>
      </header>

      <section className="hero" id="top">
        <div>
          <p className="eyebrow">SMART COOLING SYSTEM · LIVE PROTOTYPE</p>
          <h1>REAL-TIME<br /><span style={{ color: '#6b4f2d' }}>MONITORING SYSTEM</span></h1>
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
              </div>
              <div className="substrate"><span>BIOCHAR SUBSTRATE</span></div>
              <div className="building-face">
                <div className="temperature-haze" style={{ opacity: heatLevel / 170 }} />
                <div className="window"><span /></div>
                <div className="door" />
              </div>
              <div className="building-side" />
              <div className={`dc-irrigation ${reading.pumpOn ? "is-on" : ""}`} aria-hidden="true">
                <div className="dc-pump">
                  <span className="dc-pump-wheel" />
                  <b>PUMP</b>
                </div>
                <div className="dc-pipe-rise" />
                <div className="dc-pipe-run" />
                <div className="dc-nozzle-post" />
                <div className="dc-nozzle-head" />
                <div className="dc-static-mist">
                  <i /><i /><i /><i /><i /><i /><i /><i />
                </div>
              </div>
            </div>
            <div className="ground" />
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
          <div className={`live-device ${connection}`}><i /><div><small>DEVICE</small><b>{reading.deviceId ?? "Waiting for ARDUINO UNO"}</b>{typeof reading.rssi === "number" && <span>Wi-Fi {reading.rssi} dBm</span>}</div></div>
        )}
      </section>

      <section className="data-path">
        <div><span className="step-number">01</span><i className="path-icon">⌁</i><b>Roof sensors</b><p>DS18B20 + YL-69 measure the prototype.</p></div>
        <span className="path-arrow">→</span>
        <div><span className="step-number">02</span><i className="path-icon">▣</i><b>ARDUINO UNO</b><p>Reads sensors and controls the relay.</p></div>
        <span className="path-arrow">→</span>
        <div><span className="step-number">03</span><i className="path-icon">⌁</i><b>USB Bridge</b><p>Receives a small JSON update every 2 seconds.</p></div>
        <span className="path-arrow">→</span>
        <div><span className="step-number">04</span><i className="path-icon">◫</i><b>This dashboard</b><p>Displays live measurements and pump state.</p></div>
      </section>

      <footer>
        <span>Iso-Flow · Engineering prototype dashboard</span>
        <span>Temperature-responsive cooling with PKS biochar substrate</span>
      </footer>
    </main>
  );
}
