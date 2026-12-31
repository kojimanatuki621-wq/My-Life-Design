# CORE SYSTEM — Initial implementation

Status: IN DEVELOPMENT

## Responsibilities

- `AppLifecycle`: coordinates one-time startup hooks and exposes lifecycle state.
- `EventBus`: provides in-process, named-event communication between modules.
- `AppError`: normalizes application errors with a stable code and severity.
- `ErrorHandler`: reports normalized errors through an injectable reporter.

## Boundaries

- Core services do not access browser storage directly.
- Feature modules must not depend on one another directly; shared events and
  core service interfaces are the preferred integration boundary.
- The event bus is synchronous. Subscribers should keep handlers short and
  schedule expensive work separately.
- Event payloads are shared references and must be treated as read-only.
- Event listener exceptions are collected and returned by `emit`; they do not
  prevent remaining listeners from running.
- Error reporting is console-only for this first slice. Persistent error logs
  belong to the later database/history implementation.

## Startup contract

1. Register startup hooks before calling `start()`.
2. Hooks run sequentially in registration order.
3. Concurrent calls to `start()` share the same startup operation.
4. A failed hook rejects startup and moves the lifecycle to `failed`.
5. Restart after `failed` or `stopped` requires a new lifecycle instance.

## Tests

Run `npm test` with Node.js 20 or later. No third-party package is required.
