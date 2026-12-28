import { expect, test } from "bun:test";
import { formatDateTime } from "./date-time";
test("formats the selected locale and time zone", () => {
  const value = "2026-01-02T12:00:00Z";
  expect(formatDateTime(value, "es-ES", "UTC")).not.toBe(formatDateTime(value, "en-US", "UTC"));
  expect(formatDateTime(value, "en-US", "UTC")).not.toBe(formatDateTime(value, "en-US", "America/New_York"));
  expect(formatDateTime("invalid", "en")).toBe("—");
});
