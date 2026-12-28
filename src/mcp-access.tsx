import { Select } from "./components/ui/select";
import React, { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "./lib/api";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";

type Space = { tenant_id: string; tenant_name: string; id: string; name: string };
type Consent = { resource: string; client_name: string; redirect_uri: string; scopes: string[]; workspaces: Space[] };
type Connection = { resource: string; id: string; client_name: string; tenant_name: string; workspace_name: string; scopes: string[] };

export function McpConsent() {
  const { t } = useTranslation();
  const request = new URLSearchParams(location.search).get("request") || "";
  const [data, setData] = useState<Consent>();
  const [selected, setSelected] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    api<Consent>("/v1/mcp/consent/" + encodeURIComponent(request))
      .then(x => { if (live) setData(x); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [request]);
  async function decide(approve: boolean) {
    const space = data?.workspaces.find(x => x.id === selected);
    setBusy(true); setError(false);
    try {
      const result = await api<{redirect_uri: string}>("/v1/mcp/consent/" + encodeURIComponent(request), "POST", {
        approve, tenant_id: space?.tenant_id || "", workspace_id: space?.id || "",
      });
      location.assign(result.redirect_uri);
    } catch { setError(true); setBusy(false); }
  }
  return <main className="setup-layout"><Card className="setup-card">
    <h1>{t(data?.resource.endsWith("/v1") ? "cliConsent" : "mcpConsent")}</h1>
    {!data && !error && <p>{t("loading")}</p>}
    {data && <>
      <p className="setup-help">{t("mcpRequest", { client: data.client_name })}</p>
      <p className="break-all text-xs text-[var(--muted-foreground)]">{data.redirect_uri}</p>
      <ul className="my-3 list-disc pl-5">{data.scopes.map(s => <li key={s}>{s === "messages:send" ? t("cliSend") : s === "messages:read" ? t("mcpMessages") : s === "templates:read" ? t("mcpTemplatesRead") : s === "templates:write" ? t("mcpTemplatesWrite") : s === "providers:read" ? t("mcpProvidersRead") : s === "providers:manage" ? t("mcpProvidersManage") : s === "test:read" ? t("mcpTest") : s}</li>)}</ul>
      <label className="grid gap-2">{t("selectWorkspace")}
        <Select value={selected} onValueChange={setSelected}>
          <option value="">{t("selectWorkspace")}</option>
          {data.workspaces.map(x => <option key={x.id} value={x.id}>{x.tenant_name} / {x.name}</option>)}
        </Select>
      </label>
      {!data.workspaces.length && <p>{t("empty")}</p>}
      <div className="mt-4 flex gap-2">
        <Button disabled={!selected || busy} onClick={() => void decide(true)}>{t("mcpApprove")}</Button>
        <Button variant="outline" disabled={busy} onClick={() => void decide(false)}>{t("cancel")}</Button>
      </div>
    </>}
    {error && <p role="alert" className="error">{t("error")}</p>}
    {!data && error && <a href="/">{t("overview")}</a>}
  </Card></main>;
}
export function McpConnections() {
  const { t } = useTranslation();
  const [items, setItems] = useState<Connection[]>();
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    api<Connection[]>("/v1/mcp/connections").then(x => { if (live) setItems(x); })
      .catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [version]);
  async function disconnect(id: string) {
    setBusy(true);
    try { await api("/v1/mcp/connections/" + id, "DELETE"); setError(false); setConfirm(""); setVersion(v => v + 1); }
    catch { setError(true); } finally { setBusy(false); }
  }
  return <>
    <div className="page-heading"><div><h1>{t("profileOauth")}</h1><p>{t("mcpConnectionsDesc")}</p></div></div>
    <section className="data-panel" aria-label={t("mcpConnections")}>
    {!items && !error && <p>{t("loading")}</p>}
    {items?.length === 0 && <p>{t("mcpNoConnections")}</p>}
    {items?.map(x => <div key={x.id} className="connection-row">
      <div><strong>{x.client_name}</strong><p>{x.tenant_name} / {x.workspace_name}</p>
        <small>{x.resource.endsWith("/v1") ? "CLI" : "MCP"} · {x.scopes.join(", ")}</small></div>
      {confirm === x.id ? <div className="workspace-actions">
        <Button variant="outline" disabled={busy} onClick={() => setConfirm("")}>{t("cancel")}</Button>
        <Button variant="outline" disabled={busy} onClick={() => void disconnect(x.id)}>{t("confirmRevoke")}</Button>
      </div> : <Button variant="outline" onClick={() => setConfirm(x.id)}>{t("mcpDisconnect")}</Button>}
    </div>)}
    {error && <p role="alert" className="error">{t("error")}</p>}
    </section>
  </>;
}
