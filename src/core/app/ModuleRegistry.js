/**
 * Registers and starts feature modules in dependency order.
 *
 * A module has a unique id, optional dependency ids, and optional async
 * init/start/stop/dispose hooks. Registration is intentionally closed once
 * initialization begins so the dependency graph cannot change mid-startup.
 */
export class ModuleRegistry {
  #modules = new Map();
  #orderedIds = [];
  #state = "idle";
  #initialized = [];

  get state() {
    return this.#state;
  }

  get size() {
    return this.#modules.size;
  }

  register(moduleDefinition) {
    if (this.#state !== "idle") {
      throw new Error("Modules can only be registered before initialization.");
    }
    if (!moduleDefinition || typeof moduleDefinition !== "object") {
      throw new TypeError("Module definition must be an object.");
    }

    const { id, dependencies = [] } = moduleDefinition;
    if (typeof id !== "string" || id.trim() === "") {
      throw new TypeError("Module id must be a non-empty string.");
    }
    if (this.#modules.has(id)) {
      throw new Error(`Module already registered: ${id}`);
    }
    if (!Array.isArray(dependencies) ||
        dependencies.some((dependency) => typeof dependency !== "string" || !dependency.trim())) {
      throw new TypeError(`Dependencies for module "${id}" must be an array of non-empty ids.`);
    }

    for (const hook of ["init", "start", "stop", "dispose"]) {
      if (moduleDefinition[hook] !== undefined && typeof moduleDefinition[hook] !== "function") {
        throw new TypeError(`Module hook "${hook}" for "${id}" must be a function.`);
      }
    }

    this.#modules.set(id, Object.freeze({
      ...moduleDefinition,
      dependencies: Object.freeze([...new Set(dependencies)])
    }));
    return this;
  }

  get(id) {
    return this.#modules.get(id);
  }

  list() {
    return [...this.#modules.values()];
  }

  resolveOrder() {
    const visiting = new Set();
    const visited = new Set();
    const ordered = [];

    const visit = (id, trail = []) => {
      if (visited.has(id)) return;
      if (visiting.has(id)) {
        throw new Error(`Circular module dependency: ${[...trail, id].join(" -> ")}`);
      }

      const definition = this.#modules.get(id);
      if (!definition) {
        const owner = trail.at(-1);
        throw new Error(owner
          ? `Module "${owner}" depends on missing module "${id}".`
          : `Module not registered: ${id}`);
      }

      visiting.add(id);
      for (const dependency of definition.dependencies) {
        if (!this.#modules.has(dependency)) {
          throw new Error(`Module "${id}" depends on missing module "${dependency}".`);
        }
        visit(dependency, [...trail, id]);
      }
      visiting.delete(id);
      visited.add(id);
      ordered.push(id);
    };

    for (const id of this.#modules.keys()) visit(id);
    this.#orderedIds = ordered;
    return [...ordered];
  }

  async initialize(context = {}) {
    if (this.#state === "initialized") return this.listInitialized();
    if (this.#state !== "idle") {
      throw new Error(`Cannot initialize module registry from state: ${this.#state}`);
    }

    this.#state = "initializing";
    const order = this.resolveOrder();

    try {
      for (const id of order) {
        const definition = this.#modules.get(id);
        await definition.init?.(context);
        this.#initialized.push(id);
      }
      this.#state = "initialized";
      return this.listInitialized();
    } catch (error) {
      this.#state = "failed";
      await this.#rollback(context);
      throw error;
    }
  }

  async start(context = {}) {
    if (this.#state === "idle") await this.initialize(context);
    if (this.#state === "started") return this.listInitialized();
    if (this.#state !== "initialized") {
      throw new Error(`Cannot start module registry from state: ${this.#state}`);
    }

    this.#state = "starting";
    try {
      for (const id of this.#orderedIds) {
        await this.#modules.get(id).start?.(context);
      }
      this.#state = "started";
      return this.listInitialized();
    } catch (error) {
      this.#state = "failed";
      await this.#rollback(context);
      throw error;
    }
  }

  async stop(context = {}) {
    if (this.#state === "stopped") return;
    this.#state = "stopping";
    const errors = [];

    for (const id of [...this.#initialized].reverse()) {
      const definition = this.#modules.get(id);
      try {
        await definition.stop?.(context);
      } catch (error) {
        errors.push(error);
      }
    }

    this.#state = "stopped";
    if (errors.length) {
      throw new AggregateError(errors, "One or more modules failed to stop.");
    }
  }

  listInitialized() {
    return [...this.#initialized];
  }

  async #rollback(context) {
    for (const id of [...this.#initialized].reverse()) {
      const definition = this.#modules.get(id);
      try {
        await definition.dispose?.(context);
      } catch {
        // Preserve the startup error; cleanup failures are secondary.
      }
    }
    this.#initialized = [];
  }
}
