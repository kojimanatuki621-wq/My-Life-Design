import test from "node:test";
import assert from "node:assert/strict";
import { AppError } from "../../src/core/errors/AppError.js";
import { ErrorHandler } from "../../src/core/errors/ErrorHandler.js";

test("normalizes and reports errors", () => {
  const reported = [];
  const handler = new ErrorHandler({ reporter: (error) => reported.push(error) });
  const result = handler.handle(new Error("storage unavailable"), {
    code: "STORAGE_UNAVAILABLE",
    severity: "critical"
  });

  assert.ok(result instanceof AppError);
  assert.equal(result.code, "STORAGE_UNAVAILABLE");
  assert.equal(result.severity, "critical");
  assert.equal(reported[0], result);
});

test("reporter failure does not replace the application error", () => {
  const handler = new ErrorHandler({ reporter: () => { throw new Error("reporter failed"); } });
  const original = new Error("original failure");
  const result = handler.handle(original);

  assert.equal(result.message, "original failure");
  assert.equal(result.cause, original);
});
