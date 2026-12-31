/**
 * Minimal application lifecycle coordinator.
 * Startup hooks run once in registration order. A failed hook rejects start()
 * and leaves the lifecycle in the failed state rather than pretending startup
 * succeeded.
 */
export class AppLifecycle {
  #hooks = [];
  #state = "idle";
  #startPromise = null;

  get state() {
    return this.#state;
  }

  addStartupHook(hook) {
    if (this.#state !== "idle") {
      throw new Error("Startup hooks can only be added before startup.");
    }
    if (typeof hook !== "function") {
      throw new TypeError("Startup hook must be a function.");
    }
    this.#hooks.push(hook);
  }

  start(context) {
    if (this.#state === "started") return Promise.resolve();
    if (this.#state === "starting") return this.#startPromise;
    if (this.#state === "failed" || this.#state === "stopped") {
      return Promise.reject(new Error(`Cannot start application from state: ${this.#state}`));
    }

    this.#state = "starting";
    this.#startPromise = (async () => {
      try {
        for (const hook of this.#hooks) {
          await hook(context);
        }
        this.#state = "started";
      } catch (error) {
        this.#state = "failed";
        throw error;
      }
    })();

    return this.#startPromise;
  }

  stop() {
    if (this.#state === "stopped") return;
    this.#state = "stopped";
  }
}
