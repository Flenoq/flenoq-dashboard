export type WorkspaceView = "home" | "messages" | "notifications" | "templates" | "blocks" | "smtp" | "contacts" | "segments" | "events" | "delivery" | "campaigns" | "operations" | "advanced" | "resources" | "metrics" | "webhooks" | "automations" | "analytics";
const workspaceViews: WorkspaceView[] = ["home", "messages", "notifications", "templates", "blocks", "smtp", "contacts", "segments", "events", "delivery", "campaigns", "operations", "advanced", "resources", "metrics", "webhooks", "automations", "analytics"];
export function tenantPickerUrl() {
  return "/";
}
export type ProfileSection = "profile" | "security" | "oauth";
export function profileUrl(section: ProfileSection = "profile") {
  return section === "profile" ? "/settings/profile" : "/settings/" + section;
}
export function connectionsUrl() {
  return profileUrl("oauth");
}
export function currentProfileSection(pathname = location.pathname): ProfileSection | null {
  if (pathname === "/settings/profile") return "profile";
  if (pathname === "/settings/security") return "security";
  if (pathname === "/settings/oauth" || pathname === "/settings/mcp") return "oauth";
  return null;
}
function encodeId(id: string) {
  return encodeURIComponent(id);
}
export function tenantSettingsUrl(tenant: string, members = false) {
  return overviewUrl(tenant, members);
}
export function overviewUrl(tenant?: string, members = false) {
  if (!tenant) return "/";
  return "/tenants/" + encodeId(tenant) + (members ? "/members" : "");
}
export function workspaceUrl(tenant: string, workspace: string, view: WorkspaceView = "home") {
  const path = "/tenants/" + encodeId(tenant) + "/workspaces/" + encodeId(workspace);
  return view === "home" || view === "metrics" ? path : path + "/" + view;
}
export function templateEditorUrl(tenant: string, workspace: string, template = "new") {
  return workspaceUrl(tenant, workspace, "templates") + "/" + encodeId(template);
}
export function messageComposeUrl(tenant: string, workspace: string, notification = "") {
  const path = workspaceUrl(tenant, workspace, "messages") + "/send";
  return notification ? path + "/" + encodeId(notification) : path;
}
export function messageComposeFromPath(pathname = location.pathname): { notification: string } | null {
  const parts = pathParts(pathname);
  if (parts[0] !== "tenants" || parts[2] !== "workspaces" || !parts[3] || parts[4] !== "messages" || parts[5] !== "send") return null;
  if (parts.length === 6) return { notification: "" };
  if (parts.length === 7 && parts[6]) return { notification: parts[6] };
  return null;
}
export function messageHistoryUrl(tenant: string, workspace: string, notification = "") {
  const path = workspaceUrl(tenant, workspace, "messages");
  return notification ? path + "/notification/" + encodeId(notification) : path;
}
export function messageHistoryFromPath(pathname = location.pathname): { notification: string } | null {
  const parts = pathParts(pathname);
  if (parts[0] !== "tenants" || parts[2] !== "workspaces" || !parts[3] || parts[4] !== "messages" || parts[5] !== "notification") return null;
  if (parts.length === 7 && parts[6]) return { notification: parts[6] };
  return null;
}
export function blockEditorUrl(tenant: string, workspace: string, block = "new") {
  return workspaceUrl(tenant, workspace, "blocks") + "/" + encodeId(block);
}
export function editorFromPath(pathname = location.pathname): { view: "templates" | "blocks"; id: string } | null {
  const parts = pathParts(pathname);
  if (parts[0] !== "tenants" || parts[2] !== "workspaces" || !parts[3] || !parts[5] || parts.length !== 6) return null;
  if (parts[4] !== "templates" && parts[4] !== "blocks") return null;
  return { view: parts[4], id: parts[5] };
}
export function canonicalWorkspacePath(pathname: string, tenant: string, workspace: string) {
  const editor = editorFromPath(pathname);
  if (editor?.view === "templates") return templateEditorUrl(tenant, workspace, editor.id);
  if (editor?.view === "blocks") return blockEditorUrl(tenant, workspace, editor.id);
  const compose = messageComposeFromPath(pathname);
  if (compose) return messageComposeUrl(tenant, workspace, compose.notification);
  const history = messageHistoryFromPath(pathname);
  if (history) return messageHistoryUrl(tenant, workspace, history.notification);
  return workspaceUrl(tenant, workspace, currentWorkspaceView(pathname));
}
function pathParts(pathname: string) {
  return pathname.split("/").filter(Boolean).map(part => {
    try { return decodeURIComponent(part); } catch { return part; }
  });
}
export function tenantFromPath(pathname = location.pathname) {
  const parts = pathParts(pathname);
  return parts[0] === "tenants" && parts[1] ? parts[1] : "";
}
export function workspaceFromPath(pathname = location.pathname) {
  const parts = pathParts(pathname);
  return parts[0] === "tenants" && parts[2] === "workspaces" && parts[3] ? parts[3] : "";
}
export function currentWorkspaceView(pathname = location.pathname): WorkspaceView {
  const parts = pathParts(pathname);
  if (parts[0] !== "tenants" || parts[2] !== "workspaces" || !parts[3]) return "home";
  const view = parts[4];
  if (!view || view === "metrics") return "home";
  if ((view === "templates" || view === "blocks") && parts[5]) return view;
  if (view === "messages") return "messages";
  return workspaceViews.includes(view as WorkspaceView) ? view as WorkspaceView : "home";
}
export function membersFromPath(pathname = location.pathname) {
  const parts = pathParts(pathname);
  return parts[0] === "tenants" && !!parts[1] && parts[2] === "members" && parts.length === 3;
}
export function legacyConsolePath(pathname: string, search: string, fallbackTenant = "") {
  const params = new URLSearchParams(search);
  if (pathname === "/workspace") {
    const tenant = params.get("tenant") || fallbackTenant;
    const workspace = params.get("workspace") || "";
    if (!tenant) return "/";
    if (!workspace) return tenantSettingsUrl(tenant);
    const requested = params.get("view") || "home";
    const view = requested === "metrics" || workspaceViews.includes(requested as WorkspaceView) ? requested as WorkspaceView : "home";
    return workspaceUrl(tenant, workspace, view);
  }
  if (pathname === "/" && params.get("tenant")) {
    return tenantSettingsUrl(params.get("tenant") || "", params.get("view") === "members");
  }
  return "";
}
