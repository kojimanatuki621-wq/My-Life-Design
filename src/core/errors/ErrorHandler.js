import { AppError } from "./AppError.js";

/**
 * Centralizes error normalization and notification.
 * The default reporter is intentionally console-only; persistent logging
 * will be added with the database/history layer.
 */
export class ErrorHandler {
  #reporter;

  constructor({ reporter = (error) => console.error("[MY LIFE DESIGN]", error) } = {}) {
    if (typeof reporter !== "function") {
      throw new TypeError("Error reporter must be a function.");
    }
    this.#reporter = reporter;
  }

  handle(error, options = {}) {
    const normalized = AppError.from(error, options);
    try {
      this.#reporter(normalized);
    } catch (reportingError) {
      // A failing reporter must never hide the original application error.
      console.error("[MY LIFE DESIGN] Error reporter failed.", reportingError);
    }
    return normalized;
  }
}
