import { describe, expect, test } from "bun:test";
import { firstActiveWorkspace, resolveTenant } from "./tenancy";

const tenants = [{ id: "tenant-a" }, { id: "tenant-b" }];

describe("tenant entry", () => {
  test("enters the only tenant without a prior selection", () => {
    expect(resolveTenant([{ id: "only" }], "")).toEqual({ kind: "enter", id: "only" });
  });
  test("asks to pick when several tenants exist and none is selected", () => {
    expect(resolveTenant(tenants, "")).toEqual({ kind: "pick" });
  });
  test("keeps a requested tenant the user belongs to", () => {
    expect(resolveTenant(tenants, "tenant-b")).toEqual({ kind: "enter", id: "tenant-b" });
  });
  test("does not silently enter another tenant when the request is unknown", () => {
    expect(resolveTenant(tenants, "missing")).toEqual({ kind: "pick" });
    expect(resolveTenant([{ id: "only" }], "missing")).toEqual({ kind: "enter", id: "only" });
  });
  test("reports an empty membership list", () => {
    expect(resolveTenant([], "tenant-a")).toEqual({ kind: "empty" });
  });
  test("opens the first active workspace", () => {
    expect(firstActiveWorkspace([
      { id: "pending", state: "provisioning" },
      { id: "ready", state: "active" },
      { id: "later", state: "active" },
    ])?.id).toBe("ready");
    expect(firstActiveWorkspace([{ id: "pending", state: "provisioning" }])).toBeUndefined();
  });
});
