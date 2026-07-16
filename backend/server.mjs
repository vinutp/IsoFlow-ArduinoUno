import { createServer } from "node:http";

const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "0.0.0.0";
const clients = new Set();

let latest = {
  temperature: 31.8,
  moisture: 58,
  pumpOn: false,
  deviceId: "Waiting for ARDUINO UNO",
  rssi: null,
  receivedAt: new Date().toISOString(),
};

function headers(contentType = "application/json; charset=utf-8") {
  return {
    "Access-Control-Allow-Origin": process.env.ALLOWED_ORIGIN || "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
    "Content-Type": contentType,
  };
}

function json(response, status, body) {
  response.writeHead(status, headers());
  response.end(JSON.stringify(body));
}

function broadcast(measurement) {
  const message = `data: ${JSON.stringify(measurement)}\n\n`;
  for (const client of clients) client.write(message);
}

function isNumber(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function validate(input) {
  if (!input || typeof input !== "object") return "Body must be a JSON object.";
  if (!isNumber(input.temperature) || input.temperature < -55 || input.temperature > 125) {
    return "temperature must be a number from -55 to 125.";
  }
  if (!isNumber(input.moisture) || input.moisture < 0 || input.moisture > 100) {
    return "moisture must be a number from 0 to 100.";
  }
  if (typeof input.pumpOn !== "boolean") return "pumpOn must be true or false.";
  return null;
}

const server = createServer((request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);

  if (request.method === "OPTIONS") {
    response.writeHead(204, headers());
    return response.end();
  }

  if (request.method === "GET" && url.pathname === "/api/health") {
    return json(response, 200, { ok: true, service: "DeepCool telemetry", clients: clients.size });
  }

  if (request.method === "GET" && url.pathname === "/api/measurements/latest") {
    return json(response, 200, latest);
  }

  if (request.method === "GET" && url.pathname === "/api/measurements/stream") {
    response.writeHead(200, {
      ...headers("text/event-stream"),
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    response.write(`data: ${JSON.stringify(latest)}\n\n`);
    clients.add(response);
    request.on("close", () => clients.delete(response));
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/measurements") {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 16_384) request.destroy();
    });
    request.on("end", () => {
      try {
        const input = JSON.parse(body);
        const error = validate(input);
        if (error) return json(response, 400, { ok: false, error });

        latest = {
          temperature: Number(input.temperature.toFixed(2)),
          moisture: Number(input.moisture.toFixed(1)),
          pumpOn: input.pumpOn,
          deviceId: typeof input.deviceId === "string" ? input.deviceId.slice(0, 64) : "DeepCool ARDUINO UNO",
          rssi: isNumber(input.rssi) ? Math.round(input.rssi) : null,
          receivedAt: new Date().toISOString(),
        };

        broadcast(latest);
        return json(response, 202, { ok: true, receivedAt: latest.receivedAt });
      } catch {
        return json(response, 400, { ok: false, error: "Invalid JSON body." });
      }
    });
    return;
  }

  return json(response, 404, {
    ok: false,
    error: "Not found",
    endpoints: ["GET /api/health", "GET /api/measurements/latest", "GET /api/measurements/stream", "POST /api/measurements"],
  });
});

const heartbeat = setInterval(() => {
  for (const client of clients) client.write(": keep-alive\n\n");
}, 20_000);

server.listen(PORT, HOST, () => {
  console.log(`DeepCool backend is ready on http://localhost:${PORT}`);
  console.log(`ESP32 POST endpoint: http://YOUR_LAPTOP_IP:${PORT}/api/measurements`);
});

function shutdown() {
  clearInterval(heartbeat);
  for (const client of clients) client.end();
  server.close(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
