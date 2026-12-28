import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { api, ApiError } from "./lib/api";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Select } from "./components/ui/select";
import { toast } from "./components/ui/toast";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "./components/ui/drawer";
import { ProviderMark } from "./provider-marks";
import { ProviderUsage } from "./provider-settings";

type SMTPConfig = { type?: string; region?: string; domain?: string; configuration_set?: string; host: string; port: number; username: string; from: string; tls: string; rate_per_second: number };
type Provider = { id: string; name: string; is_default: boolean; config: SMTPConfig };
type Step = "catalog" | "form" | "saved";
type TestState = "idle" | "ok" | "fail";
const kinds = ["test", "smtp", "ses", "mailgun", "postmark", "sendgrid", "sparkpost", "mailjet"] as const;
type Kind = typeof kinds[number];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="workspace-field"><span>{label}</span>{children}</label>;
}
function Text({ name, value, type = "text", required = true }: { name: string; value?: string | number; type?: string; required?: boolean }) {
  return <Input name={name} defaultValue={value} type={type} required={required} autoComplete={type === "password" ? "new-password" : "off"} />;
}
function kindOf(config?: SMTPConfig): Kind {
  const type = config?.type || "smtp";
  return (kinds as readonly string[]).includes(type) ? type as Kind : "smtp";
}
function summary(config: SMTPConfig) {
  const type = kindOf(config);
  if (type === "smtp") return "smtp · " + config.host + ":" + config.port;
  if (type === "ses") return "ses · " + (config.region || "");
  if (type === "mailgun") return "mailgun · " + (config.domain || "");
  return type;
}
function InfoHint({ label, text }: { label: string; text: string }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  function place() {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(280, window.innerWidth - 24);
    setPos({ top: rect.bottom + 8, left: Math.max(12, Math.min(rect.left, window.innerWidth - width - 12)) });
  }
  function show() { place(); setOpen(true); }
  function hide() { setOpen(false); }
  useEffect(() => {
    if (!open) return;
    const onMove = () => place();
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => { window.removeEventListener("scroll", onMove, true); window.removeEventListener("resize", onMove); };
  }, [open]);
  return <span className="field-info">
    <button ref={button} type="button" className="field-info-button" aria-label={label} aria-describedby={open ? id : undefined}
      onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}>i</button>
    {open && createPortal(<span id={id} role="tooltip" className="field-info-tooltip" style={{ top: pos.top, left: pos.left }}>{text}</span>, document.body)}
  </span>;
}
function formValues(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form));
}
function providerBody(kind: Kind, data: Record<string, FormDataEntryValue>) {
  const body: Record<string, unknown> = { name: data.name, type: kind, from: data.from, rate_per_second: Number(data.rate_per_second) };
  if (kind === "smtp") {
    body.host = data.host; body.port = Number(data.port); body.tls = data.tls; body.username = data.username || "";
  }
  if (kind === "ses") { body.region = data.region; body.username = data.username; if (data.configuration_set) body.configuration_set = data.configuration_set; }
  if (kind === "mailgun") body.domain = data.domain;
  if (kind === "mailjet") body.username = data.username;
  if (typeof data.password === "string" && data.password) body.password = data.password;
  return body;
}
function sameDraftIdentity(current: Provider, body: Record<string, unknown>) {
  const config = current.config;
  return (config.type || "smtp") === body.type && (config.region || "") === (body.region || "") && (config.domain || "") === (body.domain || "") &&
    (config.username || "") === (body.username || "") && (config.host || "") === (body.host || "") && Number(config.port || 0) === Number(body.port || 0) &&
    (config.tls || "") === (body.tls || "");
}

export function ProviderConsole({ base }: { base: string }) {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es");
  const [items, setItems] = useState<Provider[]>([]);
  const [purposes, setPurposes] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Provider | "new" | null>(null);
  const [kind, setKind] = useState<Kind>("smtp");
  const [step, setStep] = useState<Step>("catalog");
  const [savedId, setSavedId] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [tests, setTests] = useState<Record<string, TestState>>({});
  const [draftTest, setDraftTest] = useState<TestState>("idle");
  const [testedKey, setTestedKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const fail = (err?: unknown) => {
    const statusCode = err instanceof ApiError ? String(err.status) : err instanceof Error ? err.message : "";
    const reason = err instanceof ApiError ? err.code : "";
    if (statusCode === "400") return t("providerInvalid");
    if (statusCode === "403") return t("providerForbidden");
    if (statusCode === "409") return t("providerConflict");
    if (statusCode === "502") {
      if (reason === "smtp_unreachable") return t("providerFailUnreachable");
      if (reason === "smtp_tls_failed") return t("providerFailTls");
      if (reason === "smtp_starttls_unavailable") return t("providerFailStarttls");
      if (reason === "smtp_auth_failed") return t("providerFailAuth");
      if (reason === "smtp_protocol_failed") return t("providerFailProtocol");
      if (reason === "smtp_secret_unreadable") return t("providerFailSecret");
      if (reason === "provider_unreachable") return t("providerFailProviderUnreachable");
      if (reason === "provider_auth_failed") return t("providerFailProviderAuth");
      if (reason === "provider_rate_limited") return t("providerFailProviderRate");
      if (reason === "provider_unavailable") return t("providerFailProviderUnavailable");
      if (reason === "provider_rejected") return t("providerFailProviderRejected");
      return t("providerTestFailed");
    }
    return t("error");
  };
  const notifyError = (title: string, description: string) => {
    toast.add({ type: "error", title, description, timeout: 10000 });
  };
  useEffect(() => {
    let live = true; setLoading(true);
    Promise.all([api<{ items: Provider[] }>(base + "/providers"), api<Record<string, string>>(base + "/provider-purposes")])
      .then(([data, roles]) => { if (live) { setItems(data.items); setPurposes(roles); } })
      .catch(err => { if (live) notifyError(t("error"), fail(err)); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [base, revision]);
  function resetDraft() {
    setDraftTest("idle"); setTestedKey("");
  }
  function openNew() {
    setStatus(""); setSavedId(""); setKind("smtp"); setStep("catalog"); setEditing("new"); resetDraft();
  }
  function openEdit(provider: Provider) {
    setStatus(""); setSavedId(provider.id); setKind(kindOf(provider.config)); setStep("form"); setEditing(provider); resetDraft();
  }
  function close() {
    if (busy) return;
    setEditing(null); setStep("catalog"); setSavedId(""); resetDraft(); setRevision(v => v + 1);
  }
  function draftIssue(data: Record<string, FormDataEntryValue>, current?: Provider) {
    const from = String(data.from || "");
    if (!from.includes("@")) return t("providerFromInvalid");
    if (kind === "smtp") {
      const host = String(data.host || "");
      if (!host || /[\s/\\]/.test(host) || host.includes("://")) return t("providerHostInvalid");
      const username = String(data.username || "");
      const password = String(data.password || "");
      if (!username && password) return t("providerUsernameRequired");
      if (username && !password && !(current && sameDraftIdentity(current, providerBody(kind, data)))) return t("providerPasswordRequired");
    }
    return "";
  }
  async function testDraft() {
    const form = formRef.current;
    if (!form) return;
    if (!form.reportValidity()) return;
    const data = formValues(form);
    const current = editing && editing !== "new" ? editing : undefined;
    const issue = draftIssue(data, current);
    if (issue) { notifyError(t("providerTestFailed"), issue); setDraftTest("fail"); setTestedKey(""); return; }
    const body = providerBody(kind, data);
    if (current) body.provider_id = current.id;
    setBusy(true);
    try {
      await toast.promise(api(base + "/providers/check", "POST", body), {
        loading: { title: t("providerTesting") },
        success: { title: t("providerConnected") },
        error: (err: unknown) => ({ title: t("providerTestFailed"), description: fail(err), timeout: 10000 }),
      });
      setDraftTest("ok"); setTestedKey(JSON.stringify(body));
    } catch {
      setDraftTest("fail"); setTestedKey("");
    } finally { setBusy(false); }
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = formValues(e.currentTarget);
    const current = editing && editing !== "new" ? editing : undefined;
    const issue = draftIssue(data, current);
    if (issue) { notifyError(t("error"), issue); return; }
    const body = providerBody(kind, data);
    if (current) body.provider_id = current.id;
    if (draftTest !== "ok" || testedKey !== JSON.stringify(body)) {
      notifyError(t("error"), t("providerTestRequired")); setDraftTest("idle");
      return;
    }
    const payload = { ...body };
    delete payload.provider_id;
    setBusy(true); setStatus("");
    try {
      const saved = await toast.promise(api<{ id: string }>(base + "/providers" + (current ? "/" + current.id : ""), current ? "PUT" : "POST", payload), {
        loading: { title: t("providerSaving") },
        success: { title: t("saved") },
        error: (err: unknown) => ({ title: t("error"), description: fail(err), timeout: 10000 }),
      });
      setSavedId(saved.id); setStep("saved"); setStatus(t("saved")); setTests(state => ({ ...state, [saved.id]: "ok" })); setRevision(v => v + 1); resetDraft();
    } catch { /* toast.promise already showed the failure */ } finally { setBusy(false); }
  }
  async function action(id: string, operation: "default" | "delete") {
    if (operation === "delete" && !window.confirm(es ? "¿Eliminar proveedor?" : "Delete provider?")) return;
    setBusy(true); setStatus("");
    try {
      await toast.promise(api(base + "/providers/" + id + (operation === "delete" ? "" : "/" + operation), operation === "delete" ? "DELETE" : "POST"), {
        loading: { title: t("loading") },
        success: { title: t("saved") },
        error: (err: unknown) => ({ title: t("error"), description: fail(err), timeout: 10000 }),
      });
      setStatus(t("saved")); setRevision(v => v + 1);
    } catch { /* toast.promise already showed the failure */ } finally { setBusy(false); }
  }
  async function testProvider(id: string) {
    setBusy(true);
    try {
      await toast.promise(api(base + "/providers/" + id + "/test", "POST"), {
        loading: { title: t("providerTesting") },
        success: { title: t("providerConnected") },
        error: (err: unknown) => ({ title: t("providerTestFailed"), description: fail(err), timeout: 10000 }),
      });
      setTests(state => ({ ...state, [id]: "ok" }));
    } catch {
      setTests(state => ({ ...state, [id]: "fail" }));
    } finally { setBusy(false); }
  }
  function TestControl({ state, onTest }: { state: TestState; onTest: () => void }) {
    const statusLabel = state === "ok" ? t("providerConnected") : state === "fail" ? t("providerTestFailed") : t("providerUntested");
    const actionLabel = state === "idle" ? t("providerTest") : t("providerRetest");
    return <Button type="button" variant="outline" disabled={busy} aria-label={actionLabel + ". " + statusLabel} onClick={onTest}>
      <span className={"provider-test-dot " + state} aria-hidden="true" />
      {actionLabel}
    </Button>;
  }
  const current = editing && editing !== "new" ? editing : undefined;
  const config = current?.config;
  const catalog = [
    { id: "test" as const, title: t("providerTestRelay"), desc: t("providerTestRelayDesc") },
    { id: "smtp" as const, title: "SMTP", desc: t("providerSmtpDesc") },
    { id: "ses" as const, title: "Amazon SES", desc: t("providerSesDesc") },
    { id: "mailgun" as const, title: "Mailgun", desc: t("providerMailgunDesc") },
    { id: "postmark" as const, title: "Postmark", desc: t("providerPostmarkDesc") },
    { id: "sendgrid" as const, title: "SendGrid", desc: t("providerSendgridDesc") },
    { id: "sparkpost" as const, title: "SparkPost", desc: t("providerSparkpostDesc") },
    { id: "mailjet" as const, title: "Mailjet", desc: t("providerMailjetDesc") },
  ];
  const usageId = savedId || current?.id || "";
  const usageName = current?.name || items.find(item => item.id === usageId)?.name || "";
  return <section className="providers-view">
    <div className="page-heading"><div><h1>{t("outgoingProviders")}</h1><p>{t("smtpDesc")}</p></div>
      <Button disabled={busy || loading} onClick={openNew}>{t("addProvider")}</Button></div>
    {editing === null && status && <p role="status" className="notice">{status}</p>}
    {loading ? <p role="status">{t("loading")}</p> : !items.length ? <div className="provider-empty">
      <strong>{t("noProviders")}</strong><p>{t("providerEmptyHint")}</p>
      <Button variant="outline" onClick={openNew}>{t("addProvider")}</Button>
    </div> : <div className="provider-list">
      <div className="provider-list-head"><span>{t("name")}</span><span>{t("providerFrom")}</span><span>{t("actions")}</span></div>
      {items.map(p => <div className="provider-list-row" key={p.id}>
        <div className="provider-list-identity">
          <ProviderMark kind={kindOf(p.config)} />
          <div><strong>{p.name}</strong>
            {p.is_default && <span className="provider-default">{t("defaultProvider")}</span>}
            {purposes.transactional === p.id && <span className="provider-role">{t("transactional")}</span>}
            {purposes.marketing === p.id && <span className="provider-role">{t("campaigns")}</span>}
            <small>{summary(p.config)}</small></div>
        </div>
        <span className="provider-sender">{p.config.from}</span>
        <div className="workspace-actions">
          <TestControl state={tests[p.id] || "idle"} onTest={() => void testProvider(p.id)} />
          {!p.is_default && <Button variant="outline" disabled={busy} onClick={() => void action(p.id, "default")}>{t("makeDefault")}</Button>}
          <Button variant="ghost" disabled={busy} onClick={() => openEdit(p)}>{es ? "Editar" : "Edit"}</Button>
          <Button variant="ghost" disabled={busy} onClick={() => void action(p.id, "delete")}>{es ? "Eliminar" : "Delete"}</Button>
        </div>
      </div>)}</div>}
    <Drawer direction="right" open={editing !== null} onOpenChange={open => { if (!open) close(); }}>
      <DrawerContent className="provider-drawer">
        <header className="provider-drawer-header">
          <div className="provider-drawer-title">
            {step !== "catalog" && <ProviderMark kind={kind} size={32} />}
            <div>
              <DrawerTitle>{editing && editing !== "new" ? t("editProvider") : t("addProvider")}</DrawerTitle>
              <DrawerDescription>{step === "catalog" ? t("providerCatalogDesc") : step === "saved" ? t("providerSavedDesc") : kind === "test" ? t("providerTestRelayHint") : t("providerDrawerDesc")}</DrawerDescription>
            </div>
          </div>
          <DrawerClose className="dialog-close" disabled={busy} aria-label={t("cancel")}><X size={18} /></DrawerClose>
        </header>
        {step === "catalog" && <div className="provider-drawer-form">
          <div className="provider-drawer-body">
            <div className="provider-catalog" role="list">
              {catalog.map(item => <button type="button" className="provider-catalog-card" key={item.id} onClick={() => { setKind(item.id); setStep("form"); resetDraft(); }}>
                <ProviderMark kind={item.id} />
                <span><strong>{item.title}</strong><small>{item.desc}</small></span>
              </button>)}
            </div>
          </div>
          <footer className="provider-drawer-footer">
            <DrawerClose asChild><Button type="button" variant="outline" disabled={busy}>{t("cancel")}</Button></DrawerClose>
          </footer>
        </div>}
        {step === "form" && editing && <form ref={formRef} className="provider-drawer-form" key={(current?.id || "new") + kind} onSubmit={save} onInput={resetDraft} onChange={resetDraft}>
          <div className="provider-drawer-body">
            <section><h2>{kind === "smtp" ? t("providerConnection") : catalog.find(item => item.id === kind)?.title}</h2>
              <Field label={t("name")}><Text name="name" value={current?.name} /></Field>
              {kind === "smtp" && <>
                <Field label={es ? "Servidor" : "Server"}><Text name="host" value={config?.host} /></Field>
                <div className="provider-field-pair">
                  <Field label={es ? "Puerto" : "Port"}><Input name="port" type="number" min={1} max={65535} required defaultValue={config?.port || 587} /></Field>
                  <div className="workspace-field">
                    <label htmlFor="provider-tls">{es ? "Seguridad TLS" : "TLS security"}</label>
                    <Select id="provider-tls" name="tls" defaultValue={config?.tls || "starttls"} onValueChange={() => resetDraft()}><option value="starttls">STARTTLS</option><option value="implicit">TLS</option></Select>
                  </div>
                </div></>}
              {kind === "ses" && <Field label={es ? "Región AWS" : "AWS region"}><Text name="region" value={config?.region} /></Field>}
              {kind === "ses" && <Field label={es ? "Configuration set (opcional)" : "Configuration set (optional)"}><Text name="configuration_set" value={config?.configuration_set} required={false} /></Field>}
              {kind === "mailgun" && <Field label={es ? "Dominio Mailgun" : "Mailgun domain"}><Text name="domain" value={config?.domain} /></Field>}
            </section>
            {kind !== "test" && <section><h2>{t("providerAuth")}</h2>
              {(kind === "smtp" || kind === "ses" || kind === "mailjet") && <Field label={kind === "ses" ? "AWS Access Key ID" : kind === "mailjet" ? "API Key" : es ? "Usuario" : "Username"}><Text name="username" value={config?.username} required={kind !== "smtp"} /></Field>}
              <Field label={kind === "smtp" ? (es ? "Contraseña SMTP" : "SMTP password") : (es ? "Clave secreta / token" : "Secret key / token")}><Text name="password" type="password" required={!current && kind !== "smtp"} /></Field>
              <small>{current ? t("providerPasswordKeep") : t("providerPasswordHint")}</small>
            </section>}
            {kind === "test" && <section><p>{t("providerTestRelayHint")}</p></section>}
            <section><h2>{t("providerDelivery")}</h2>
              <div className="workspace-field">
                <div className="workspace-field-head">
                  <label htmlFor="provider-from">{t("providerFrom")}</label>
                  <InfoHint label={t("providerFromInfo")} text={t("providerFromHelp")} />
                </div>
                <Input id="provider-from" name="from" defaultValue={config?.from} required autoComplete="off" />
                <small>{t("providerFromHint")}</small>
              </div>
              <Field label={es ? "Máximo por segundo" : "Maximum per second"}><Input name="rate_per_second" type="number" min={0} max={10000} required defaultValue={config?.rate_per_second ?? 10} /></Field>
            </section>
            {current && <ProviderUsage base={base} providerId={current.id} kind={kind} name={current.name} />}
          </div>
          <footer className="provider-drawer-footer">
            {editing === "new" && <Button type="button" variant="outline" disabled={busy} onClick={() => { setStep("catalog"); resetDraft(); }}>{t("providerBack")}</Button>}
            <DrawerClose asChild><Button type="button" variant="outline" disabled={busy}>{t("cancel")}</Button></DrawerClose>
            <TestControl state={draftTest} onTest={() => void testDraft()} />
            <Button type="submit" disabled={busy || draftTest !== "ok"}>{t("save")}</Button>
          </footer>
        </form>}
        {step === "saved" && <div className="provider-drawer-form">
          <div className="provider-drawer-body">
            <p role="status">{status || t("saved")}</p>
            <p>{t("providerSavedDesc")}</p>
            {usageId && <ProviderUsage base={base} providerId={usageId} kind={kind} name={usageName} />}
          </div>
          <footer className="provider-drawer-footer">
            <Button type="button" disabled={busy} onClick={close}>{t("providerDone")}</Button>
          </footer>
        </div>}
      </DrawerContent>
    </Drawer>
  </section>;
}
