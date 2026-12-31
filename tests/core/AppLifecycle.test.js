import test from "node:test";
import assert from "node:assert/strict";
import { AppLifecycle } from "../../src/core/app/AppLifecycle.js";

test("runs startup hooks once in registration order", async () => {
  const lifecycle = new AppLifecycle();
  const calls = [];
  lifecycle.addStartupHook(async () => { calls.push("first"); });
  lifecycle.addStartupHook(() => { calls.push("second"); });

  await lifecycle.start();

  assert.deepEqual(calls, ["first", "second"]);
  assert.equal(lifecycle.state, "started");
  await lifecycle.start();
  assert.deepEqual(calls, ["first", "second"]);
});

test("marks startup as failed when a hook rejects", async () => {
  const lifecycle = new AppLifecycle();
  lifecycle.addStartupHook(() => { throw new Error("startup failed"); });

  await assert.rejects(lifecycle.start(), /startup failed/);
  assert.equal(lifecycle.state, "failed");
});

test("does not accept hooks after startup begins", async () => {
  const lifecycle = new AppLifecycle();
  await lifecycle.start();
  assert.throws(() => lifecycle.addStartupHook(() => {}), /before startup/);
});
