import test from "node:test";
import assert from "node:assert/strict";
import { deltaE00, hexToLab, compareHex } from "../src/color-science.js";

test("CIEDE2000 Sharma reference pair", () => {
  const a = [50, 2.6772, -79.7751];
  const b = [50, 0, -82.7485];
  assert.ok(Math.abs(deltaE00(a, b) - 2.0425) < 0.0001);
});
test("identical hex colours have zero distance", () => {
  assert.equal(compareHex("#FFFFFF", "#FFFFFF"), 0);
});
test("HEX converts to a finite Lab triplet", () => {
  const lab = hexToLab("#0055A4");
  assert.equal(lab.length, 3);
  assert.ok(lab.every(Number.isFinite));
});
