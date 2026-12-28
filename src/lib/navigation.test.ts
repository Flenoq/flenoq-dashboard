import { describe, expect, test } from "bun:test";
import { blockEditorUrl, canonicalWorkspacePath, connectionsUrl, currentProfileSection, currentWorkspaceView, editorFromPath, legacyConsolePath, membersFromPath, messageComposeFromPath, messageComposeUrl, messageHistoryFromPath, messageHistoryUrl, overviewUrl, profileUrl, templateEditorUrl, tenantFromPath, tenantPickerUrl, tenantSettingsUrl, workspaceFromPath, workspaceUrl } from "./navigation";

describe("console navigation", () => {
  test("preserves tenant and workspace scope in links", () => {
    const url = new URL(workspaceUrl("tenant & one", "workspace/one", "templates"), "https://example.test");
    expect(url.pathname).toBe("/tenants/tenant%20%26%20one/workspaces/workspace%2Fone/templates");
    expect(url.search).toBe("");
    expect(tenantFromPath(url.pathname)).toBe("tenant & one");
    expect(workspaceFromPath(url.pathname)).toBe("workspace/one");
    expect(currentWorkspaceView(url.pathname)).toBe("templates");
  });
  test("returns to the selected tenant's membership view", () => {
    expect(overviewUrl("tenant-1", true)).toBe("/tenants/tenant-1/members");
    expect(overviewUrl()).toBe("/");
    expect(tenantPickerUrl()).toBe("/");
    expect(connectionsUrl()).toBe("/settings/oauth");
    expect(profileUrl()).toBe("/settings/profile");
    expect(profileUrl("security")).toBe("/settings/security");
    expect(currentProfileSection("/settings/profile")).toBe("profile");
    expect(currentProfileSection("/settings/mcp")).toBe("oauth");
    expect(currentProfileSection("/tenants/tenant-1")).toBeNull();
    expect(tenantSettingsUrl("tenant-1")).toBe("/tenants/tenant-1");
    expect(membersFromPath("/tenants/tenant-1/members")).toBe(true);
    expect(membersFromPath("/tenants/tenant-1")).toBe(false);
  });
  test("keeps the current workspace view when switching workspaces", () => {
    expect(currentWorkspaceView("/tenants/t/workspaces/w/contacts")).toBe("contacts");
    expect(currentWorkspaceView("/tenants/t/workspaces/w/unknown")).toBe("home");
    expect(currentWorkspaceView("/tenants/t/workspaces/w")).toBe("home");
    expect(currentWorkspaceView("/tenants/t/workspaces/w/metrics")).toBe("home");
    expect(currentWorkspaceView("/tenants/t/workspaces/w/blocks")).toBe("blocks");
    expect(currentWorkspaceView("/tenants/t/workspaces/w/notifications")).toBe("notifications");
    expect(currentWorkspaceView("/tenants/t/workspaces/w/advanced")).toBe("advanced");
    expect(workspaceUrl("tenant-1", "workspace-1")).toBe("/tenants/tenant-1/workspaces/workspace-1");
  });
  test("rewrites legacy query URLs onto path routes", () => {
    expect(legacyConsolePath("/workspace", "?tenant=t1&workspace=w1&view=messages")).toBe("/tenants/t1/workspaces/w1/messages");
    expect(legacyConsolePath("/workspace", "?workspace=w1&view=contacts", "t1")).toBe("/tenants/t1/workspaces/w1/contacts");
    expect(legacyConsolePath("/workspace", "?tenant=t1&workspace=w1&view=metrics")).toBe("/tenants/t1/workspaces/w1");
    expect(legacyConsolePath("/", "?tenant=t1&view=members")).toBe("/tenants/t1/members");
    expect(legacyConsolePath("/", "?tenant=t1")).toBe("/tenants/t1");
    expect(legacyConsolePath("/tenants/t1/workspaces/w1/messages", "")).toBe("");
  });
  test("keeps template and block editor routes inside the workspace view", () => {
    expect(templateEditorUrl("t1", "w1")).toBe("/tenants/t1/workspaces/w1/templates/new");
    expect(blockEditorUrl("t1", "w1", "header")).toBe("/tenants/t1/workspaces/w1/blocks/header");
    expect(currentWorkspaceView("/tenants/t1/workspaces/w1/templates/abc")).toBe("templates");
    expect(editorFromPath("/tenants/t1/workspaces/w1/blocks/header")).toEqual({ view: "blocks", id: "header" });
    expect(canonicalWorkspacePath("/tenants/t1/workspaces/w1/templates/abc", "t1", "w1")).toBe("/tenants/t1/workspaces/w1/templates/abc");
  });
  test("keeps a notification send path inside messages", () => {
    expect(messageComposeUrl("t1", "w1", "welcome")).toBe("/tenants/t1/workspaces/w1/messages/send/welcome");
    expect(messageComposeFromPath("/tenants/t1/workspaces/w1/messages/send/welcome")).toEqual({ notification: "welcome" });
    expect(currentWorkspaceView("/tenants/t1/workspaces/w1/messages/send/welcome")).toBe("messages");
    expect(canonicalWorkspacePath("/tenants/t1/workspaces/w1/messages/send/welcome", "t1", "w1")).toBe("/tenants/t1/workspaces/w1/messages/send/welcome");
  });
  test("keeps a notification history path inside messages", () => {
    expect(messageHistoryUrl("t1", "w1", "welcome")).toBe("/tenants/t1/workspaces/w1/messages/notification/welcome");
    expect(messageHistoryFromPath("/tenants/t1/workspaces/w1/messages/notification/welcome")).toEqual({ notification: "welcome" });
    expect(currentWorkspaceView("/tenants/t1/workspaces/w1/messages/notification/welcome")).toBe("messages");
    expect(canonicalWorkspacePath("/tenants/t1/workspaces/w1/messages/notification/welcome", "t1", "w1")).toBe("/tenants/t1/workspaces/w1/messages/notification/welcome");
  });
});
