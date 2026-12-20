import assert from "node:assert/strict";
import test from "node:test";
import { briefPdf } from "./desk-file.ts";

test("the brief is a real PDF", () => {
  const pdf = briefPdf(["Senda", "Paper buy SOL at 1.00", "Not signed."]);
  assert.ok(pdf.startsWith("%PDF-1.4"));
  assert.ok(pdf.includes("Senda"));
  assert.ok(pdf.trimEnd().endsWith("%%EOF"));
});
