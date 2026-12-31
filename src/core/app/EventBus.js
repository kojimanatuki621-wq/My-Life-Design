/**
 * Small in-process event bus for communication between core services.
 * Payloads are passed by reference; subscribers should treat them as read-only.
 */
export class EventBus {
  #listeners = new Map();

  on(eventName, listener) {
    this.#assertEventName(eventName);
    if (typeof listener !== "function") {
      throw new TypeError("Event listener must be a function.");
    }

    const listeners = this.#listeners.get(eventName) ?? new Set();
    listeners.add(listener);
    this.#listeners.set(eventName, listeners);

    let active = true;
    return () => {
      if (!active) return;
      active = false;
      listeners.delete(listener);
      if (listeners.size === 0) this.#listeners.delete(eventName);
    };
  }

  once(eventName, listener) {
    let unsubscribe;
    const wrapped = (payload) => {
      unsubscribe();
      listener(payload);
    };
    unsubscribe = this.on(eventName, wrapped);
    return unsubscribe;
  }

  emit(eventName, payload) {
    this.#assertEventName(eventName);
    const listeners = [...(this.#listeners.get(eventName) ?? [])];
    const errors = [];

    for (const listener of listeners) {
      try {
        listener(payload);
      } catch (error) {
        errors.push(error);
      }
    }

    return { delivered: listeners.length, errors };
  }

  clear(eventName) {
    if (eventName === undefined) {
      this.#listeners.clear();
      return;
    }
    this.#assertEventName(eventName);
    this.#listeners.delete(eventName);
  }

  listenerCount(eventName) {
    this.#assertEventName(eventName);
    return this.#listeners.get(eventName)?.size ?? 0;
  }

  #assertEventName(eventName) {
    if (typeof eventName !== "string" || eventName.trim() === "") {
      throw new TypeError("Event name must be a non-empty string.");
    }
  }
}
