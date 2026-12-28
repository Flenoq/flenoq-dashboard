import { describe, expect, test } from "bun:test";
import { cookieValue } from "./cookies";

describe("CSRF cookie", () => {
  test("matches only the exact name", () => {
    expect(cookieValue("other=1; __Host-flenoq-csrf=abc%3D; suffix=2", "__Host-flenoq-csrf")).toBe("abc=");
    expect(cookieValue("__Host-flenoq-csrf-extra=abc", "__Host-flenoq-csrf")).toBe("");
  });
  test("handles malformed values", () => {
    expect(cookieValue("__Host-flenoq-csrf=%zz", "__Host-flenoq-csrf")).toBe("");
  });
});
