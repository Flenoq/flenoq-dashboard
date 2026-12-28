import { describe, expect, test } from "bun:test";
import { sendAttempt } from "./send-attempt";

describe("send attempts", () => {
  test("reuses a key only for unchanged content", () => {
    let count = 0;
    const issue = () => String(++count);
    const first = sendAttempt(null, "first", issue);
    expect(sendAttempt(first, "first", issue)).toBe(first);
    expect(sendAttempt(first, "changed", issue).key).toBe("2");
    expect(sendAttempt(null, "first", issue).key).toBe("3");
  });
});
