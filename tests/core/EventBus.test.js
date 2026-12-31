import test from "node:test";
import assert from "node:assert/strict";
import { EventBus } from "../../src/core/app/EventBus.js";

test("delivers payload to subscribers", () => {
  const bus = new EventBus();
  let received;
  bus.on("record:created", (payload) => { received = payload; });
  const payload = { id: "record-1" };

  const result = bus.emit("record:created", payload);

  assert.equal(received, payload);
  assert.equal(result.delivered, 1);
  assert.deepEqual(result.errors, []);
});

test("unsubscribe prevents future delivery", () => {
  const bus = new EventBus();
  let calls = 0;
  const unsubscribe = bus.on("refresh", () => { calls += 1; });
  unsubscribe();
  bus.emit("refresh");

  assert.equal(calls, 0);
  assert.equal(bus.listenerCount("refresh"), 0);
});

test("once listener is called only once", () => {
  const bus = new EventBus();
  let calls = 0;
  bus.once("ready", () => { calls += 1; });
  bus.emit("ready");
  bus.emit("ready");

  assert.equal(calls, 1);
});

test("one failing listener does not block other listeners", () => {
  const bus = new EventBus();
  let laterListenerCalled = false;
  bus.on("update", () => { throw new Error("listener failure"); });
  bus.on("update", () => { laterListenerCalled = true; });

  const result = bus.emit("update");

  assert.equal(laterListenerCalled, true);
  assert.equal(result.errors.length, 1);
});
