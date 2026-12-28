import { describe, expect, test } from "bun:test";
import { customPeriod, fillDailySeries, presetPeriod, rate, utcDateValue } from "./metrics-series";

describe("workspace metrics series", () => {
  test("fills missing UTC days with zero", () => {
    expect(fillDailySeries(
      [{ day: "2026-01-02", count: 4 }],
      new Date("2026-01-01T12:00:00Z"),
      new Date("2026-01-03T08:00:00Z"),
    )).toEqual([
      { day: "2026-01-01", count: 0 },
      { day: "2026-01-02", count: 4 },
      { day: "2026-01-03", count: 0 },
    ]);
  });
  test("returns no rate when the total is zero", () => {
    expect(rate(3, 10)).toBe(0.3);
    expect(rate(0, 0)).toBeNull();
  });
  test("builds a rolling preset window from now", () => {
    const now = new Date("2026-12-28T12:00:00.000Z");
    expect(presetPeriod(7, now)).toEqual({
      from: new Date("2026-12-21T12:00:00.000Z"),
      to: now,
    });
  });
  test("accepts an inclusive custom UTC range", () => {
    const now = new Date("2026-12-28T12:00:00.000Z");
    expect(customPeriod("2026-12-01", "2026-12-07", now)).toEqual({
      from: new Date("2026-12-01T00:00:00.000Z"),
      to: new Date("2026-12-07T23:59:59.999Z"),
    });
  });
  test("caps a custom range that ends today at now", () => {
    const now = new Date("2026-12-28T12:00:00.000Z");
    expect(customPeriod("2026-12-28", "2026-12-28", now)).toEqual({
      from: new Date("2026-12-28T00:00:00.000Z"),
      to: now,
    });
  });
  test("rejects inverted, future and oversized custom ranges", () => {
    const now = new Date("2026-12-28T12:00:00.000Z");
    expect(customPeriod("2026-12-10", "2026-12-01", now)).toEqual({ error: "order" });
    expect(customPeriod("2026-12-29", "2026-12-30", now)).toEqual({ error: "future" });
    expect(customPeriod("2025-12-01", "2026-12-28", now)).toEqual({ error: "tooLong" });
    expect(customPeriod("2026-13-01", "2026-12-28", now)).toEqual({ error: "invalid" });
    expect(utcDateValue(now)).toBe("2026-12-28");
  });
});
