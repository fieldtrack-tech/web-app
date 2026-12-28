import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";

test("admin events stream promptly through the proxy and close on client abort", { timeout: 5000 }, async () => {
  const upstream = createServer();
  let requestCount = 0;
  upstream.on("request", () => { requestCount++; });
  upstream.listen(0, "127.0.0.1");
  await once(upstream, "listening");
  process.env.API_DESTINATION_URL = `http://127.0.0.1:${upstream.address().port}`;
  const proxy = await import("../src/app/api/proxy/[...path]/route.ts");
  const cancel = new AbortController();

  try {
    const received = once(upstream, "request");
    const request = new Request("http://localhost/api/proxy/admin/events", {
      headers: { Authorization: "Bearer test-token", Accept: "text/event-stream", Cookie: "private=1" },
      signal: cancel.signal,
    });
    const pending = proxy.GET(request, { params: Promise.resolve({ path: ["admin", "events"] }) });
    const [incoming, stream] = await received;
    const closed = once(stream, "close");
    assert.equal(incoming.url, "/admin/events");
    assert.equal(incoming.headers.authorization, "Bearer test-token");
    assert.equal(incoming.headers.cookie, undefined);

    stream.writeHead(200, { "content-type": "text/event-stream" });
    stream.write("event: connected\ndata: {}\n\n");
    const response = await pending;
    assert.equal(response.headers.get("x-accel-buffering"), "no");
    const reader = response.body.getReader();
    assert.equal(new TextDecoder().decode((await reader.read()).value), "event: connected\ndata: {}\n\n");

    stream.write("event: session.checkin\ndata: {}\n\n");
    assert.equal(new TextDecoder().decode((await reader.read()).value), "event: session.checkin\ndata: {}\n\n");
    cancel.abort();
    await closed;

    upstream.once("request", (incoming, reply) => {
      assert.equal(incoming.url, "/check?reference=first%3Fsecond");
      reply.writeHead(204).end();
    });
    const empty = await proxy.DELETE(new Request("http://localhost/api/proxy/check?reference=first%3Fsecond", { method: "DELETE" }), {
      params: Promise.resolve({ path: ["check"] }),
    });
    assert.equal(empty.status, 204);
    assert.equal(empty.body, null);

    for (const [method, status] of [["HEAD", 200], ["GET", 205], ["GET", 304]]) {
      upstream.once("request", (_incoming, reply) => reply.writeHead(status).end());
      const response = await proxy[method](new Request("http://localhost/api/proxy/check", { method }), {
        params: Promise.resolve({ path: ["check"] }),
      });
      assert.equal(response.status, status);
      assert.equal(response.body, null);
    }

    const payload = Buffer.alloc(1_000_000, 42);
    payload[600_000] = 17;
    for (const chunks of [
      [payload.subarray(0, 600_000), payload.subarray(600_000)],
      [Buffer.concat([Buffer.from("prefix"), payload, Buffer.from("suffix")]).subarray(6, 1_000_006)],
      [new Uint8Array(payload)],
    ]) {
      upstream.once("request", async (incoming, reply) => {
        assert.equal(incoming.headers["transfer-encoding"], undefined);
        assert.equal(incoming.headers["content-length"], String(payload.length));
        const received = [];
        for await (const chunk of incoming) received.push(chunk);
        assert.deepEqual(Buffer.concat(received), payload);
        reply.writeHead(200).end("accepted");
      });
      const forwarded = await proxy.POST(new Request("http://localhost/api/proxy/expenses", {
        method: "POST",
        headers: { "transfer-encoding": "chunked" },
        body: new ReadableStream({
          start(controller) {
            for (const chunk of chunks) controller.enqueue(chunk);
            controller.close();
          },
        }),
        duplex: "half",
      }), { params: Promise.resolve({ path: ["expenses"] }) });
      assert.equal(forwarded.status, 200);
      assert.equal(await forwarded.text(), "accepted");
    }

    const beforeOversize = requestCount;
    const declaredOversize = await proxy.POST(new Request("http://localhost/api/proxy/expenses", {
      method: "POST",
      headers: { "content-length": "1000001" },
      body: "x",
    }), { params: Promise.resolve({ path: ["expenses"] }) });
    assert.equal(declaredOversize.status, 413);

    const chunkedOversize = await proxy.POST(new Request("http://localhost/api/proxy/expenses", {
      method: "POST",
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(600_000));
          controller.enqueue(new Uint8Array(600_000));
          controller.close();
        },
      }),
      // A stream body deliberately has no Content-Length; enforce the actual-byte bound.
      duplex: "half",
    }), { params: Promise.resolve({ path: ["expenses"] }) });
    assert.equal(chunkedOversize.status, 413);
    assert.equal(requestCount, beforeOversize, "oversized bodies must be rejected before upstream forwarding");
  } finally {
    cancel.abort();
    upstream.closeAllConnections();
    await new Promise((resolve) => upstream.close(resolve));
    delete process.env.API_DESTINATION_URL;
  }
});
