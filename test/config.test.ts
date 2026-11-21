import assert from "node:assert/strict";
import { test } from "node:test";
import { defineConfig } from "../src/index.ts";

test("defineConfig returns the object it is given", () => {
  const config = { site: "https://example.com" };
  assert.equal(defineConfig(config), config);
});
