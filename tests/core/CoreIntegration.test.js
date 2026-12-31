import test from "node:test";
import assert from "node:assert/strict";
import { AppLifecycle } from "../../src/core/app/AppLifecycle.js";
import { EventBus } from "../../src/core/app/EventBus.js";
import { ModuleRegistry } from "../../src/core/app/ModuleRegistry.js";
import { ErrorHandler } from "../../src/core/errors/ErrorHandler.js";

test("lifecycle, module registry, event bus, and error handler work together", async () => {
  const events = new EventBus();
  const registry = new ModuleRegistry();
  const reported = [];
  const errors = new ErrorHandler({ reporter: (error) => reported.push(error) });
  const lifecycle = new AppLifecycle();
  const calls = [];

  registry.register({
    id: "core",
    init: () => calls.push("core:init"),
    start: () => events.emit("core:ready", { ready: true }),
    stop: () => calls.push("core:stop")
  });
  registry.register({
    id: "feature",
    dependencies: ["core"],
    init: () => calls.push("feature:init"),
    start: () => calls.push("feature:start"),
    stop: () => calls.push("feature:stop")
  });

  let readyPayload;
  events.on("core:ready", (payload) => { readyPayload = payload; });

  lifecycle.addStartupHook(async () => registry.start());
  await lifecycle.start();

  assert.equal(lifecycle.state, "started");
  assert.deepEqual(readyPayload, { ready: true });
  assert.deepEqual(calls, ["core:init", "feature:init", "feature:start"]);

  const appError = errors.handle(new Error("integration test"), {
    code: "INTEGRATION_TEST"
  });
  assert.equal(reported[0], appError);
  assert.equal(appError.code, "INTEGRATION_TEST");

  await registry.stop();
  assert.deepEqual(calls.slice(-2), ["feature:stop", "core:stop"]);
});
