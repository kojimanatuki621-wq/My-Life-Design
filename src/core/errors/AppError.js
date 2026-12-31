const SEVERITIES = new Set(["info", "warning", "error", "critical"]);

export class AppError extends Error {
  constructor(message, {
    code = "APP_UNEXPECTED",
    severity = "error",
    cause,
    details = null
  } = {}) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "AppError";
    this.code = code;
    this.severity = SEVERITIES.has(severity) ? severity : "error";
    this.details = details;
  }

  static from(error, options = {}) {
    if (error instanceof AppError && Object.keys(options).length === 0) {
      return error;
    }

    const message = error instanceof Error
      ? error.message
      : String(error ?? "An unexpected error occurred.");

    return new AppError(message, {
      ...options,
      cause: options.cause ?? error
    });
  }
}
