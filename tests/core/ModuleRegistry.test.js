import test from "node:test";
import assert from "node:assert/strict";
import { ModuleRegistry } from "../../src/core/app/ModuleRegistry.js";

test("resolves dependencies before dependants", () => {
  const registry = new ModuleRegistry();
  registry.register({ id: "feature", dependencies: ["records"] });
  registry.register({ id: "records", dependencies: ["database"] });
  registry.register({ id: "database" });

  assert.deepEqual(registry.resolveOrder(), ["database", "records", "feature"]);
});

test("rejects missing dependencies and circular dependencies", () => {
  const missing = new ModuleRegistry();
  missing.register({ id: "feature", dependencies: ["unknown"] });
  assert.throws(() => missing.resolveOrder(), /missing module/);

  const circular = new ModuleRegistry();
  circular.register({ id: "a", dependencies: ["b"] });
  circular.register({ id: "b", dependencies: ["a"] });
  assert.throws(() => circular.resolveOrder(), /Circular module dependency/);
});

test("initializes and starts modules in dependency order", async () => {
  const registry = new ModuleRegistry();
  const calls = [];
  registry.register({
    id: "feature",
    dependencies: ["core"],
    init: () => calls.push("init-feature"),
    start: () => calls.push("start-feature")
  });
  registry.register({
    id: "core",
    init: () => calls.push("init-core"),
    start: () => calls.push("start-core")
  });

  await registry.start();

  assert.deepEqual(calls, [
    "init-core", "init-feature",
    "start-core", "start-feature"
  ]);
  assert.equal(registry.state, "started");
});

test("rolls back initialized modules in reverse order after init failure", async () => {
  const registry = new ModuleRegistry();
  const calls = [];
  registry.register({
    id: "base",
    init: () => calls.push("init-base"),
    dispose: () => calls.push("dispose-base")
  });
  registry.register({
    id: "broken",
    dependencies: ["base"],
    init: () => { throw new Error("init failed"); }
  });

  await assert.rejects(registry.initialize(), /init failed/);
  assert.deepEqual(calls, ["init-base", "dispose-base"]);
  assert.equal(registry.state, "failed");
});

test("stops modules in reverse dependency order", async () => {
  const registry = new ModuleRegistry();
  const calls = [];
  registry.register({ id: "base", stop: () => calls.push("base") });
  registry.register({
    id: "feature",
    dependencies: ["base"],
    stop: () => calls.push("feature")
  });

  await registry.start();
  await registry.stop();

  assert.deepEqual(calls, ["feature", "base"]);
  assert.equal(registry.state, "stopped");
});

test("rejects duplicate ids and registration after initialization", async () => {
  const registry = new ModuleRegistry();
  registry.register({ id: "core" });
  assert.throws(() => registry.register({ id: "core" }), /already registered/);
  await registry.initialize();
  assert.throws(() => registry.register({ id: "later" }), /before initialization/);
});
