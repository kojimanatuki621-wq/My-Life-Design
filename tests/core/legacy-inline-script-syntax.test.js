import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const htmlPath = resolve(here, "../../index.html");

test("inline JavaScript in index.html parses before browser execution", async () => {
  const html = await readFile(htmlPath, "utf8");
  const scripts = [...html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi)]
    .map(match => match[1])
    .filter(source => source.trim());

  assert.ok(scripts.length > 0, "expected at least one inline script");
  for (const [index, source] of scripts.entries()) {
    assert.doesNotThrow(
      () => new Function(source),
      "inline script " + index + " must be valid JavaScript"
    );
  }
});
