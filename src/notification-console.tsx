import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Copy, X } from "lucide-react";
import { api, ApiError } from "./lib/api";
import { messageComposeUrl, messageHistoryUrl, workspaceUrl } from "./lib/navigation";
import { loadTemplates, type TemplateOption } from "./lib/templates";
import { loadTemplateVariables, uniqueNames } from "./lib/template-vars";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Select } from "./components/ui/select";
import { toast } from "./components/ui/toast";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "./components/ui/drawer";

type Definition = { key: string; template_version_id: string; required_variables: string[]; enabled: boolean };
const keyPattern = /^[a-z][a-z0-9_-]{0,63}$/;
const variablePattern = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

function fail(err: unknown, t: (key: string) => string) {
  if (err instanceof ApiError && err.status === 403) return t("denied");
  if (err instanceof ApiError && err.status === 400) return t("notificationInvalid");
  return t("error");
}

export function NotificationConsole({ base, tenant, workspace }: { base: string; tenant: string; workspace: string }) {
  const { t } = useTranslation();
  const templatesHref = workspaceUrl(tenant, workspace, "templates");
  const [items, setItems] = useState<Definition[]>([]);
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [editing, setEditing] = useState<Definition | "new" | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [version, setVersion] = useState("");
  const [variables, setVariables] = useState<string[]>([]);
  const [detected, setDetected] = useState<string[]>([]);
  const [variableDraft, setVariableDraft] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [catalogVars, setCatalogVars] = useState<Record<string, string[]>>({});
  const seededVersion = useRef("");
  const current = editing && editing !== "new" ? editing : undefined;

  useEffect(() => {
    let live = true;
    setLoading(true); setLoadFailed(false);
    Promise.all([api<Definition[]>(base + "/notifications"), loadTemplates(base).catch(() => [] as TemplateOption[])])
      .then(([definitions, catalog]) => { if (live) { setItems(definitions); setTemplates(catalog); } })
      .catch(() => { if (live) setLoadFailed(true); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [base, revision]);

  useEffect(() => {
    if (!editing || !version) { setDetected([]); return; }
    let live = true;
    loadTemplateVariables(base, templates, version).then(names => {
      if (!live) return;
      setDetected(names);
      if (seededVersion.current !== version) {
        const saved = editing !== "new" && editing.template_version_id === version ? editing.required_variables || [] : [];
        setVariables(uniqueNames(names, saved));
        seededVersion.current = version;
      }
    }).catch(() => { if (live) setDetected([]); });
    return () => { live = false; };
  }, [base, editing, templates, version]);

  useEffect(() => {
    let live = true;
    const versions = [...new Set(items.map(item => item.template_version_id))];
    Promise.all(versions.map(async versionId => [versionId, await loadTemplateVariables(base, templates, versionId).catch(() => [] as string[])] as const))
      .then(entries => { if (live) setCatalogVars(Object.fromEntries(entries)); });
    return () => { live = false; };
  }, [base, items, templates]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(item => item.key.includes(needle) || item.template_version_id.includes(needle) || templateName(item.template_version_id, templates).toLowerCase().includes(needle));
  }, [items, query, templates]);

  function openNew() {
    seededVersion.current = "";
    setEditing("new"); setVersion(templates[0]?.version_id || ""); setVariables([]); setDetected([]); setVariableDraft(""); setEnabled(true);
  }
  function openEdit(item: Definition) {
    seededVersion.current = "";
    setEditing(item); setVersion(item.template_version_id); setVariables(item.required_variables || []); setDetected([]); setVariableDraft(""); setEnabled(item.enabled);
  }
  function close() { if (!busy) setEditing(null); }
  function addVariable() {
    const value = variableDraft.trim();
    if (!variablePattern.test(value) || variables.includes(value) || variables.length >= 100) {
      toast.add({ type: "error", title: t("error"), description: t("notificationVariableInvalid"), timeout: 10000 });
      return;
    }
    setVariables(list => [...list, value]); setVariableDraft("");
  }
  async function copyKey(key: string) {
    try { await navigator.clipboard.writeText(key); toast.add({ type: "success", title: t("notificationCopied") }); }
    catch { toast.add({ type: "error", title: t("error"), description: t("notificationCopyFailed"), timeout: 10000 }); }
  }
  function apiExample(key: string, names: string[]) {
    const variables = Object.fromEntries(names.map(name => [name, ""]));
    return [
      "POST " + location.origin + "/v1/tenants/" + tenant + "/workspaces/" + workspace + "/messages",
      "Idempotency-Key: <unique>",
      "Content-Type: application/json",
      "",
      JSON.stringify({ to: "recipient@example.com", notification_id: key, variables }, null, 2),
    ].join("\n");
  }
  async function copyApi(key: string, names: string[]) {
    try { await navigator.clipboard.writeText(apiExample(key, names)); toast.add({ type: "success", title: t("notificationApiCopied") }); }
    catch { toast.add({ type: "error", title: t("error"), description: t("notificationCopyFailed"), timeout: 10000 }); }
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const key = String(new FormData(e.currentTarget).get("key") || "");
    if (!keyPattern.test(key)) { toast.add({ type: "error", title: t("error"), description: t("notificationKeyInvalid"), timeout: 10000 }); return; }
    if (!version) { toast.add({ type: "error", title: t("error"), description: t("notificationTemplateRequired"), timeout: 10000 }); return; }
    setBusy(true);
    try {
      await toast.promise(api(base + "/notifications/" + encodeURIComponent(key), "PUT", { template_version_id: version, required_variables: uniqueNames(variables, detected), enabled }), {
        loading: { title: t("notificationSaving") },
        success: { title: t("saved") },
        error: (err: unknown) => ({ title: t("error"), description: fail(err, t), timeout: 10000 }),
      });
      setEditing(null); setRevision(v => v + 1);
    } catch { /* toast.promise already showed the failure */ } finally { setBusy(false); }
  }
  async function toggle(item: Definition) {
    setBusy(true);
    try {
      await toast.promise(api(base + "/notifications/" + encodeURIComponent(item.key), "PUT", { template_version_id: item.template_version_id, required_variables: item.required_variables, enabled: !item.enabled }), {
        loading: { title: t("notificationSaving") },
        success: { title: item.enabled ? t("notificationDisabled") : t("notificationEnabled") },
        error: (err: unknown) => ({ title: t("error"), description: fail(err, t), timeout: 10000 }),
      });
      setRevision(v => v + 1);
    } catch { /* toast.promise already showed the failure */ } finally { setBusy(false); }
  }

  const selectedTemplate = templates.find(item => item.version_id === version);
  return <section className="notify-view">
    <div className="page-heading"><div><h1>{t("notifications")}</h1><p>{t("notificationsDesc")}</p></div>
      <Button disabled={busy || loading} onClick={openNew}>{t("notificationNew")}</Button></div>
    <ol className="notify-flow" aria-label={t("notificationFlowTitle")}>
      <li><strong>1</strong><span>{t("notificationFlowStep1")}</span></li>
      <li><strong>2</strong><span>{t("notificationFlowStep2")}</span></li>
      <li><strong>3</strong><span>{t("notificationFlowStep3")}</span></li>
    </ol>
    {loading ? <p role="status">{t("loading")}</p> : loadFailed ? <div className="provider-empty">
      <strong>{t("notificationLoadFailed")}</strong>
      <p>{t("error")}</p>
      <Button variant="outline" onClick={() => setRevision(v => v + 1)}>{t("retry")}</Button>
    </div> : !items.length ? <div className="provider-empty">
      <strong>{t("notificationEmpty")}</strong>
      <p>{t("notificationEmptyHint")}</p>
      <div className="workspace-actions">
        <Button onClick={openNew}>{t("notificationNew")}</Button>
        <Button variant="outline" asChild><Link to={templatesHref}>{t("notificationOpenTemplates")}</Link></Button>
      </div>
    </div> : <>
      <label className="notify-search">{t("notificationSearch")}<Input value={query} onChange={e => setQuery(e.target.value)} placeholder={t("notificationSearchHint")} /></label>
      {!visible.length ? <p className="notify-none">{t("notificationNoMatch")}</p> : <div className="notify-list">
        <div className="notify-list-head"><span>{t("notificationKey")}</span><span>{t("notificationTemplate")}</span><span>{t("notificationVariables")}</span><span>{t("actions")}</span></div>
        {visible.map(item => <div className="notify-list-row" key={item.key}>
          <div><strong>{item.key}</strong><small>{item.enabled ? t("notificationActive") : t("notificationInactive")}</small></div>
          <span>{templateName(item.template_version_id, templates)}</span>
          <span className="notify-vars">{uniqueNames(item.required_variables, catalogVars[item.template_version_id]).join(", ") || t("notificationNoVariables")}</span>
          <div className="workspace-actions">
            <Button type="button" variant="ghost" size="icon-sm" aria-label={t("notificationCopy")} onClick={() => void copyKey(item.key)}><Copy size={15} /></Button>
            <Button type="button" variant="outline" asChild><Link to={messageHistoryUrl(tenant, workspace, item.key)}>{t("notificationMessages")}</Link></Button>
            <Button type="button" variant="ghost" onClick={() => void copyApi(item.key, uniqueNames(item.required_variables, catalogVars[item.template_version_id]))}>{t("notificationCopyApi")}</Button>
            {item.enabled ? <Button type="button" variant="outline" asChild><Link to={messageComposeUrl(tenant, workspace, item.key)}>{t("notificationSend")}</Link></Button> : null}
            <Button type="button" variant="outline" disabled={busy} onClick={() => void toggle(item)}>{item.enabled ? t("notificationDisable") : t("notificationEnable")}</Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => openEdit(item)}>{t("edit")}</Button>
          </div>
        </div>)}
      </div>}
    </>}
    <Drawer direction="right" open={editing !== null} onOpenChange={open => { if (!open) close(); }}>
      <DrawerContent className="provider-drawer">
        <header className="provider-drawer-header">
          <div className="provider-drawer-title"><div>
            <DrawerTitle>{current ? t("notificationEdit") : t("notificationNew")}</DrawerTitle>
            <DrawerDescription>{t("notificationDrawerDesc")}</DrawerDescription>
          </div></div>
          <DrawerClose className="dialog-close" disabled={busy} aria-label={t("cancel")}><X size={18} /></DrawerClose>
        </header>
        <form className="provider-drawer-form" key={current?.key || "new"} onSubmit={save}>
          <div className="provider-drawer-body">
            <section>
              <h2>{t("notificationIdentity")}</h2>
              <label className="workspace-field">{t("notificationKey")}
                <Input name="key" required readOnly={!!current} defaultValue={current?.key} pattern="[a-z][a-z0-9_-]{0,63}" autoComplete="off" />
              </label>
              <small>{t("notificationKeyHint")}</small>
            </section>
            <section>
              <h2>{t("notificationTemplate")}</h2>
              {templates.length ? <label className="workspace-field" htmlFor="notification-template">{t("notificationTemplate")}
                <Select id="notification-template" value={selectedTemplate ? version : ""} onValueChange={setVersion} required>
                  {!selectedTemplate && version && <option value="">{t("notificationPickTemplate")}</option>}
                  {templates.map(item => <option key={item.version_id} value={item.version_id}>{item.name} · v{item.version}</option>)}
                </Select>
              </label> : <p>{t("notificationNoTemplates")} <Link to={templatesHref}>{t("notificationOpenTemplates")}</Link></p>}
              {(!templates.length || !selectedTemplate) && <label className="workspace-field">{t("notificationVersionFallback")}
                <Input value={version} onChange={e => setVersion(e.target.value)} required />
              </label>}
            </section>
            <section>
              <h2>{t("notificationVariables")}</h2>
              <small>{t("notificationVariablesHint")}</small>
              {detected.length ? <p className="messages-hint">{t("notificationDetected")}: {detected.join(", ")}</p> : null}
              <div className="notify-chip-row">
                <Input value={variableDraft} onChange={e => setVariableDraft(e.target.value)} placeholder={t("notificationVariableHint")}
                  onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addVariable(); } }} />
                <Button type="button" variant="outline" onClick={addVariable}>{t("notificationAddVariable")}</Button>
              </div>
              {variables.length ? <ul className="notify-chips">{variables.map(name => <li key={name}>
                <span>{name}</span>
                {detected.includes(name) ? null : <button type="button" aria-label={t("notificationRemoveVariable") + " " + name} onClick={() => setVariables(list => list.filter(item => item !== name))}>×</button>}
              </li>)}</ul> : <small>{t("notificationNoVariables")}</small>}
            </section>
            <section>
              <label><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} /> {t("notificationActive")}</label>
            </section>
            {current ? <section>
              <h2>{t("notificationApi")}</h2>
              <small>{t("notificationApiHint")}</small>
              <pre>{apiExample(current.key, uniqueNames(variables, detected))}</pre>
              <Button type="button" variant="outline" onClick={() => void copyApi(current.key, uniqueNames(variables, detected))}>{t("notificationCopyApi")}</Button>
            </section> : null}
          </div>
          <footer className="provider-drawer-footer">
            <DrawerClose asChild><Button type="button" variant="outline" disabled={busy}>{t("cancel")}</Button></DrawerClose>
            <Button type="submit" disabled={busy || (!templates.length && !version)}>{t("save")}</Button>
          </footer>
        </form>
      </DrawerContent>
    </Drawer>
  </section>;
}

function templateName(versionId: string, templates: TemplateOption[]) {
  const found = templates.find(item => item.version_id === versionId);
  return found ? found.name + " · v" + found.version : versionId;
}
