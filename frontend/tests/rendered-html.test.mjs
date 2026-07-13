import assert from "node:assert/strict";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);

  return worker.fetch(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

test("server-renders the DeepCool dashboard", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.match(html, /<title>DeepCool Roof System \| Live Prototype<\/title>/i);
  assert.match(html, /A cooler roof/);
  assert.match(html, /VIRTUAL PROTOTYPE/);
  assert.match(html, /INDOOR TEMPERATURE/);
  assert.match(html, /SOIL MOISTURE/);
  assert.match(html, /WATER PUMP/);
  assert.doesNotMatch(html, /codex-preview|react-loading-skeleton/i);
});
