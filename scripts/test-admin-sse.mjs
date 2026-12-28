import assert from "node:assert/strict";
import { test } from "node:test";
import { createAdminEventHandler, readAdminEvents } from "../src/lib/api/admin-event-invalidation.ts";

const sessionKeys = [
  ["sessions"], ["adminMap"], ["field", "report"], ["employees", "list"],
  ["employees", "detail"], ["adminDashboard"], ["employees", "profile"],
];
const allKeys = [...sessionKeys, ["expenses"]];

function observe(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const invalidated = [];
  const events = createAdminEventHandler((key) => invalidated.push(key));
  return { ...events, invalidated };
}

test("first connection is quiet, but reconnect after a token change refreshes missed events", (t) => {
  const { handle, cancel, invalidated } = observe(t);
  handle("connected");
  t.mock.timers.runAll();
  assert.deepEqual(invalidated, []);
  handle("session.checkin");
  t.mock.timers.runAll();
  assert.deepEqual(invalidated, sessionKeys);

  invalidated.length = 0;
  handle("expense.created");
  cancel();
  t.mock.timers.runAll();
  assert.deepEqual(invalidated, []);
  handle("connected");
  t.mock.timers.runAll();
  assert.deepEqual(invalidated, allKeys);
});

test("subscriber recovery refreshes affected views without needing a new HTTP stream", (t) => {
  const { handle, invalidated } = observe(t);
  handle("connected");
  handle("system.refresh");
  t.mock.timers.runAll();
  assert.deepEqual(invalidated, allKeys);
});

test("a mixed burst refreshes each affected view once without delaying the first event indefinitely", (t) => {
  const { handle, invalidated } = observe(t);
  handle("session.checkout");
  t.mock.timers.tick(75);
  handle("expense.created");
  handle("session.checkin");
  assert.deepEqual(invalidated, []);
  t.mock.timers.tick(25);
  assert.deepEqual(invalidated, allKeys);

  invalidated.length = 0;
  handle("expense.status");
  t.mock.timers.runAll();
  assert.deepEqual(invalidated, [["expenses"], ["adminDashboard"], ["employees", "profile"]]);
});

test("fragmented UTF-8 and CRLF event names are parsed once; comments and payloads are ignored", async () => {
  const bytes = new TextEncoder().encode(": ping\nevent: connected\r\ndata: event: session.checkin\n\nevent: café\nevent:expense.status\n\n");
  const stream = new ReadableStream({
    start(controller) {
      for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
      controller.close();
    },
  });
  const seen = [];
  await readAdminEvents(stream, (event) => seen.push(event));
  assert.deepEqual(seen, ["connected", "café", "expense.status"]);
  assert.equal(stream.locked, false);
});

test("a failed stream releases the reader for cleanup", async () => {
  const stream = new ReadableStream({ pull(controller) { controller.error(new Error("offline")); } });
  await assert.rejects(readAdminEvents(stream, assert.fail), /offline/);
  assert.equal(stream.locked, false);
});
