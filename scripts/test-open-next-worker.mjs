import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";
import { unstable_dev } from "wrangler";

const workerScript = ".open-next/worker.js";
const fixture = createServer();
let worker;
let fixtureOrigin;
let eventStream;
let releaseStream;
const requests = [];

fixture.on("request", (request, response) => {
  if (request.url === "/__test/release") {
    releaseStream?.();
    response.writeHead(204).end();
    return;
  }

  requests.push(request);
  if (request.url?.startsWith("/admin/events")) {
    eventStream = response;
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.write("event: connected\ndata: {}\n\n");
    return;
  }

  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({
      url: request.url,
      authorization: request.headers.authorization,
      cookie: request.headers.cookie,
      bodyBytes: Buffer.concat(chunks).length,
    }));
  });
});

async function startFixture() {
  fixture.listen(0, "127.0.0.1");
  await once(fixture, "listening");
  fixtureOrigin = `http://127.0.0.1:${fixture.address().port}`;
}

async function stopFixture() {
  eventStream?.end();
  fixture.closeAllConnections();
  if (fixture.listening) await new Promise((resolve) => fixture.close(resolve));
}

test("built OpenNext Worker serves login, protects routes, bounds proxy bodies, and streams SSE", {
  timeout: 90_000,
}, async (t) => {
  await startFixture();
  try {
    worker = await unstable_dev(workerScript, {
      config: "wrangler.jsonc",
      envFiles: [],
      local: true,
      logLevel: "error",
      persist: false,
      port: 0,
      vars: { API_DESTINATION_URL: fixtureOrigin },
      experimental: {
        disableDevRegistry: true,
        disableExperimentalWarning: true,
        forceLocal: true,
      },
    });
  } catch (error) {
    await stopFixture();
    throw error;
  }

  t.after(async () => {
    eventStream?.end();
    await worker?.stop();
    await stopFixture();
  });

  const login = await worker.fetch("/login");
  assert.equal(login.status, 200);
  assert.match(await login.text(), /Sign in to your workspace/);

  for (const path of ["/admin/dashboard", "/employee/dashboard"]) {
    const response = await worker.fetch(path, { redirect: "manual" });
    assert.equal(response.status, 307);
    assert.match(response.headers.get("location"), /\/login\?redirectTo=/);
  }

  const marker = "worker-smoke-user-token";
  const proxyResponse = await worker.fetch("/api/proxy/check?reference=first%3Fsecond", {
    headers: {
      authorization: `Bearer ${marker}`,
      cookie: "private=do-not-forward",
    },
  });
  assert.equal(proxyResponse.status, 200);
  assert.deepEqual(await proxyResponse.json(), {
    url: "/check?reference=first%3Fsecond",
    authorization: `Bearer ${marker}`,
    bodyBytes: 0,
  });

  const limitResponse = await worker.fetch("/api/proxy/expenses", {
    method: "POST",
    body: new Uint8Array(1_000_000),
  });
  assert.equal(limitResponse.status, 200);
  assert.equal((await limitResponse.json()).bodyBytes, 1_000_000);

  const beforeOversize = requests.length;
  const oversizedBody = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(600_000));
      controller.enqueue(new Uint8Array(400_001));
      controller.close();
    },
  });
  const rejected = await worker.fetch("/api/proxy/expenses", {
    method: "POST",
    body: oversizedBody,
    duplex: "half",
  });
  assert.equal(rejected.status, 413);
  assert.equal(requests.length, beforeOversize, "oversized request must not reach the API fixture");

  const response = await worker.fetch("/api/proxy/admin/events", {
    headers: { authorization: `Bearer ${marker}`, accept: "text/event-stream" },
    signal: AbortSignal.timeout(10_000),
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-accel-buffering"), "no");
  assert.equal(response.headers.get("cache-control"), "no-cache, no-transform");
  const reader = response.body.getReader();
  const first = new TextDecoder().decode((await reader.read()).value);
  assert.match(first, /event: connected/);
  assert.equal(requests.at(-1).headers.authorization, `Bearer ${marker}`);

  const streamClosed = once(eventStream, "close");
  releaseStream = () => {
    eventStream.write("event: session.checkin\ndata: {}\n\n");
    eventStream.end();
    releaseStream = undefined;
  };
  await fetch(`${fixtureOrigin}/__test/release`);
  const second = new TextDecoder().decode((await reader.read()).value);
  assert.match(second, /event: session\.checkin/);
  await reader.cancel();
  await streamClosed;
});
