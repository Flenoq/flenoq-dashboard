import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Copy, X } from "lucide-react";
import { api, ApiError } from "./lib/api";
import { formatDateTime } from "./lib/date-time";
import { messageComposeFromPath, messageComposeUrl, messageHistoryFromPath, messageHistoryUrl, workspaceUrl } from "./lib/navigation";
import { safePreview } from "./lib/safe-preview";
import { sendAttempt, type SendAttempt } from "./lib/send-attempt";
import { loadTemplates, type TemplateOption } from "./lib/templates";
import { loadTemplateVariables, missingLockedValues, rowsForNames, uniqueNames, type VariableRow } from "./lib/template-vars";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { Select } from "./components/ui/select";
import { Textarea } from "./components/ui/textarea";
import { toast } from "./components/ui/toast";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from "./components/ui/drawer";

type Message = {
  id: string; status: string; created_at: string; delivery_status?: string; provider?: string;
  recipient?: string; subject?: string; notification_key?: string;
};
type History = { items: Message[]; next_cursor: string };
type Definition = { key: string; template_version_id: string; required_variables: string[]; enabled: boolean };
type Detail = Message & { recipient: string; subject: string; created_at: string; failure_code?: string; smtp_code?: number };
type Preview = { to: string; subject: string; html: string };
type Content = { id: string; subject: string; html: string; text?: string };
type SendMode = "direct" | "notification" | "template";
const statuses = ["queued", "processing", "accepted", "failed", "unknown", "held", "discarded"] as const;
const notificationKey = /^[a-z][a-z0-9_-]{0,63}$/;
function historyRequest(base: string, cursor: string, status: string, notification: string, origin: string) {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (status) params.set("status", status);
  if (notification) params.set("notification", notification);
  if (origin) params.set("origin", origin);
  const query = params.toString();
  return base + "/messages" + (query ? "?" + query : "");
}

function fail(err: unknown, t: (key: string) => string) {
  if (err instanceof ApiError && err.status === 403) return t("denied");
  if (err instanceof ApiError && err.status === 400) return t("messageInvalid");
  if (err instanceof ApiError && err.status === 409) return t("messageConflict");
  return t("error");
}
function statusKey(status: string) {
  if (status === "accepted") return "messageAccepted";
  if ((statuses as readonly string[]).includes(status)) return "message" + status[0].toUpperCase() + status.slice(1);
  return "";
}
function failureKey(code: string) {
  const keys: Record<string, string> = {
    smtp_unreachable: "messageFailUnreachable", smtp_tls_failed: "messageFailTls", smtp_starttls_unavailable: "messageFailStarttls",
    smtp_auth_failed: "messageFailAuth", smtp_helo_rejected: "messageFailHelo", smtp_sender_rejected: "messageFailSender",
    smtp_recipient_rejected: "messageFailRecipient", smtp_rejected: "messageFailRejected", smtp_temporary: "messageFailTemporary",
    smtp_protocol_failed: "messageFailProtocol", smtp_secret_unreadable: "messageFailSecret", smtp_config_invalid: "messageFailConfig",
    smtp_outcome_unknown: "messageFailUnknown", provider_unavailable: "messageFailProviderUnavailable",
    provider_unreachable: "messageFailProviderUnreachable", provider_auth_failed: "messageFailProviderAuth",
    provider_rate_limited: "messageFailProviderRate", provider_rejected: "messageFailProviderRejected",
    sender_not_allowed: "messageFailSenderPolicy", operation_failed: "messageFailGeneric",
  };
  return keys[code] || "";
}
function parseObject(raw: string) {
  const value = JSON.parse(raw || "{}");
  if (!value || Array.isArray(value) || typeof value !== "object" || Object.values(value).some(v => typeof v !== "string")) throw new Error("invalid");
  return value as Record<string, string>;
}
function rowsToVars(rows: VariableRow[]) {
  const vars: Record<string, string> = {};
  for (const row of rows) {
    const name = row.name.trim();
    if (!name) continue;
    if (vars[name] !== undefined) throw new Error("duplicate");
    vars[name] = row.value;
  }
  return vars;
}

export function MessagesConsole({ base, tenant, workspace }: { base: string; tenant: string; workspace: string }) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const compose = messageComposeFromPath(location.pathname);
  const composingRoute = !!compose;
  const historyFilter = messageHistoryFromPath(location.pathname);
  const notificationFilter = historyFilter?.notification || "";
  const [items, setItems] = useState<Message[]>([]);
  const [cursor, setCursor] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [filter, setFilter] = useState("");
  const [origin, setOrigin] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [composing, setComposing] = useState(composingRoute);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [content, setContent] = useState<Content | null>(null);
  const [testMode, setTestMode] = useState<boolean | null>(null);
  const retry = useRef<SendAttempt | null>(null);
  const messagesHref = workspaceUrl(tenant, workspace, "messages");

  useEffect(() => { setComposing(composingRoute); }, [composingRoute, location.pathname]);
  useEffect(() => {
    if (historyFilter && !notificationKey.test(notificationFilter)) navigate(messagesHref, { replace: true });
  }, [historyFilter, notificationFilter, messagesHref, navigate]);
  useEffect(() => { setCursor(""); }, [notificationFilter, origin]);
  useEffect(() => {
    let live = true;
    api<{ enabled: boolean }>(base + "/test-mode").then(v => { if (live) setTestMode(v.enabled); }).catch(() => {});
    return () => { live = false; };
  }, [base]);
  useEffect(() => {
    let live = true;
    setLoading(true); setHistoryFailed(false);
    api<History>(historyRequest(base, "", filter, notificationFilter, origin)).then(data => {
      if (live) { setItems(data.items); setCursor(data.next_cursor); }
    }).catch(() => { if (live) setHistoryFailed(true); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [base, revision, filter, notificationFilter, origin]);
  useEffect(() => {
    if (cursor || !items.some(item => item.status === "queued" || item.status === "processing")) return;
    const timer = window.setInterval(() => {
      api<History>(historyRequest(base, "", filter, notificationFilter, origin)).then(data => {
        setItems(data.items); setCursor(data.next_cursor);
      }).catch(() => {});
    }, 4000);
    return () => window.clearInterval(timer);
  }, [base, filter, items, cursor, notificationFilter, origin]);
  useEffect(() => {
    if (!detail || (detail.status !== "queued" && detail.status !== "processing")) return;
    const id = detail.id;
    const timer = window.setInterval(() => {
      api<Detail>(base + "/messages/" + id).then(next => {
        setDetail(current => current?.id === next.id ? next : current);
        setItems(list => list.map(item => item.id === next.id ? { ...item, ...next } : item));
      }).catch(() => {});
    }, 4000);
    return () => window.clearInterval(timer);
  }, [base, detail]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter(item => [item.id, item.recipient, item.subject, item.provider, item.notification_key, item.status]
      .some(value => (value || "").toLowerCase().includes(needle)));
  }, [items, query]);

  function openCompose(notification = "") {
    navigate(messageComposeUrl(tenant, workspace, notification));
  }
  function closeCompose() {
    retry.current = null;
    setComposing(false);
    if (compose?.notification) navigate(messageHistoryUrl(tenant, workspace, compose.notification));
    else if (compose) navigate(messagesHref);
  }

  async function more() {
    setBusy(true);
    try {
      const data = await api<History>(historyRequest(base, cursor, filter, notificationFilter, origin));
      setItems(v => [...v, ...data.items]); setCursor(data.next_cursor);
    } catch (err) { toast.add({ type: "error", title: t("error"), description: fail(err, t), timeout: 10000 }); }
    finally { setBusy(false); }
  }
  async function openDetail(id: string) {
    setBusy(true); setPreview(null); setContent(null);
    try {
      const next = await api<Detail>(base + "/messages/" + id);
      setDetail(next);
      setItems(list => list.map(item => item.id === next.id ? { ...item, ...next } : item));
    }
    catch (err) { toast.add({ type: "error", title: t("error"), description: fail(err, t), timeout: 10000 }); }
    finally { setBusy(false); }
  }
  async function held(id: string, op: "preview" | "release" | "discard") {
    if (op !== "preview" && !window.confirm(op === "release" ? t("messageReleaseConfirm") : t("messageDiscardConfirm"))) return;
    setBusy(true);
    try {
      const result = await api<Preview>(base + "/messages/" + id + "/" + op, op === "preview" ? "GET" : "POST");
      if (op === "preview") setPreview(result);
      else { setDetail(null); setPreview(null); setRevision(v => v + 1); toast.add({ type: "success", title: op === "release" ? t("messageReleased") : t("messageDiscardedToast") }); }
    } catch (err) { toast.add({ type: "error", title: t("error"), description: fail(err, t), timeout: 10000 }); }
    finally { setBusy(false); }
  }
  async function showContent(id: string) {
    setBusy(true);
    try { setContent(await api<Content>(base + "/messages/" + id + "/content")); }
    catch (err) { toast.add({ type: "error", title: t("error"), description: fail(err, t), timeout: 10000 }); }
    finally { setBusy(false); }
  }
  async function copyId(id: string) {
    try { await navigator.clipboard.writeText(id); toast.add({ type: "success", title: t("messageCopied") }); }
    catch { toast.add({ type: "error", title: t("error"), description: t("notificationCopyFailed"), timeout: 10000 }); }
  }
  async function retryFailed(id: string) {
    if (!window.confirm(t("messageRetryConfirm"))) return;
    setBusy(true);
    try {
      await toast.promise(api<{ id: string; status: string }>(base + "/messages/" + id + "/retry", "POST"), {
        loading: { title: t("messageRetrying") },
        success: { title: t("messageRetried") },
        error: (err: unknown) => ({ title: t("error"), description: fail(err, t), timeout: 10000 }),
      });
      const next = await api<Detail>(base + "/messages/" + id);
      setDetail(next);
      setItems(list => list.map(item => item.id === next.id ? { ...item, ...next } : item));
      setRevision(v => v + 1);
    } catch (err) { if (!(err instanceof ApiError)) toast.add({ type: "error", title: t("error"), description: t("error"), timeout: 10000 }); }
    finally { setBusy(false); }
  }

  return <section className="messages-view">
    <div className="page-heading"><div><h1>{t("messages")}</h1><p>{t("messagesDesc")}</p></div>
      <div className="workspace-actions">
        <Button variant="outline" disabled={loading} onClick={() => setRevision(v => v + 1)}>{t("messageRefresh")}</Button>
        <Button variant="outline" disabled={busy} onClick={() => openCompose()}>{t("messageSend")}</Button>
      </div></div>
    {testMode && <p className="messages-banner" role="status">{t("messageTestMode")}</p>}
    {notificationFilter ? <p className="messages-filter" role="status">
      <span>{t("messageFilterKey", { key: notificationFilter })}</span>
      <Button type="button" variant="outline" asChild><Link to={messagesHref}>{t("messageClearFilter")}</Link></Button>
    </p> : null}
    <div className="messages-toolbar">
      <div className="messages-chips" role="tablist" aria-label={t("state")}>
        <button type="button" role="tab" aria-selected={!filter} className={!filter ? "is-active" : ""} onClick={() => { setFilter(""); setCursor(""); }}>{t("messageAll")}</button>
        {statuses.map(status => <button type="button" role="tab" key={status} aria-selected={filter === status} className={filter === status ? "is-active" : ""}
          onClick={() => { setFilter(status); setCursor(""); }}>{t(statusKey(status))}</button>)}
      </div>
      {!notificationFilter ? <div className="messages-chips" role="tablist" aria-label={t("messageOrigin")}>
        <button type="button" role="tab" aria-selected={!origin} className={!origin ? "is-active" : ""} onClick={() => setOrigin("")}>{t("messageAll")}</button>
        <button type="button" role="tab" aria-selected={origin === "transactional"} className={origin === "transactional" ? "is-active" : ""} onClick={() => setOrigin("transactional")}>{t("messageOriginTransactional")}</button>
        <button type="button" role="tab" aria-selected={origin === "other"} className={origin === "other" ? "is-active" : ""} onClick={() => setOrigin("other")}>{t("messageOriginOther")}</button>
      </div> : null}
      <label className="notify-search">{t("messageSearch")}<Input value={query} onChange={e => setQuery(e.target.value)} placeholder={t("messageSearchHint")} /></label>
    </div>
    {loading ? <p role="status">{t("loading")}</p> : historyFailed ? <div className="provider-empty">
      <strong>{t("messageLoadFailed")}</strong>
      <p>{t("error")}</p>
      <Button variant="outline" onClick={() => setRevision(v => v + 1)}>{t("retry")}</Button>
    </div> : !items.length ? <div className="provider-empty">
      <strong>{notificationFilter ? t("messageEmptyKey") : filter || origin ? t("messageEmptyFiltered") : t("messageEmpty")}</strong>
      <p>{notificationFilter ? t("messageEmptyKeyHint") : filter || origin ? t("messageEmptyFilteredHint") : t("messageEmptyHint")}</p>
      <Button variant="outline" onClick={() => openCompose(notificationFilter)}>{t("messageSend")}</Button>
    </div> : !visible.length ? <p className="notify-none">{t("messageNoMatch")}</p> : <div className="message-list">
      <div className="message-list-head"><span>{t("messageSubject")}</span><span>{t("messageRecipient")}</span><span>{t("state")}</span><span>{t("messageDate")}</span></div>
      {visible.map(item => <button type="button" className="message-list-row" key={item.id} disabled={busy} onClick={() => void openDetail(item.id)}>
        <div><strong>{item.subject || t("messageNoSubject")}</strong><small>{item.notification_key || item.id}</small></div>
        <span>{item.recipient || "—"}</span>
        <span className={"message-status message-status-" + item.status}>{statusKey(item.status) ? t(statusKey(item.status)) : item.status}
          {item.delivery_status && item.delivery_status !== "unobserved" ? <small> · {item.delivery_status}</small> : null}</span>
        <time dateTime={item.created_at}>{formatDateTime(item.created_at, i18n.language)}</time>
      </button>)}
    </div>}
    {cursor && <Button variant="outline" disabled={busy} onClick={() => void more()}>{t("messageMore")}</Button>}

    <Drawer direction="right" open={composing} onOpenChange={open => { if (!open && !busy) closeCompose(); }}>
      <DrawerContent className="provider-drawer messages-drawer">
        <header className="provider-drawer-header">
          <div className="provider-drawer-title"><div>
            <DrawerTitle>{t("messageSend")}</DrawerTitle>
            <DrawerDescription>{t("messageSendHint")}</DrawerDescription>
          </div></div>
          <DrawerClose className="dialog-close" disabled={busy} aria-label={t("cancel")}><X size={18} /></DrawerClose>
        </header>
        {composing && <ComposeForm base={base} busy={busy} setBusy={setBusy} retry={retry} initialNotification={compose?.notification || ""} onSent={() => { closeCompose(); setRevision(v => v + 1); }} />}
      </DrawerContent>
    </Drawer>

    <Drawer direction="right" open={detail !== null} onOpenChange={open => { if (!open && !busy) { setDetail(null); setPreview(null); setContent(null); } }}>
      <DrawerContent className="provider-drawer messages-drawer">
        <header className="provider-drawer-header">
          <div className="provider-drawer-title"><div>
            <DrawerTitle>{detail?.subject || t("messageDetail")}</DrawerTitle>
            <DrawerDescription>{detail?.recipient || t("messageDetailDesc")}</DrawerDescription>
          </div></div>
          <DrawerClose className="dialog-close" disabled={busy} aria-label={t("cancel")}><X size={18} /></DrawerClose>
        </header>
        {detail && <div className="provider-drawer-body">
          <section>
            <h2>{t("messageDetail")}</h2>
            <dl className="message-meta">
              <div><dt>{t("messageRecipient")}</dt><dd>{detail.recipient}</dd></div>
              <div><dt>{t("messageSubject")}</dt><dd>{detail.subject || t("messageNoSubject")}</dd></div>
              <div><dt>{t("state")}</dt><dd>{statusKey(detail.status) ? t(statusKey(detail.status)) : detail.status}</dd></div>
              {(detail.status === "failed" || detail.status === "unknown") && <div>
                <dt>{t("messageFailure")}</dt>
                <dd>{detail.failure_code && failureKey(detail.failure_code) ? t(failureKey(detail.failure_code)) : t("messageFailMissing")}</dd>
              </div>}
              {(detail.status === "failed" || detail.status === "unknown") && detail.smtp_code ? <div>
                <dt>{t("messageSmtpCode")}</dt><dd>{detail.smtp_code}</dd>
              </div> : null}
              <div><dt>{t("messageDelivery")}</dt><dd>{detail.delivery_status || "—"}</dd></div>
              <div><dt>{t("messageProvider")}</dt><dd>{detail.provider || "—"}</dd></div>
              <div><dt>{t("messageDate")}</dt><dd>{formatDateTime(detail.created_at, i18n.language)}</dd></div>
              {detail.notification_key ? <div><dt>{t("notificationKey")}</dt><dd>{detail.notification_key}</dd></div> : null}
              <div><dt>{t("messageId")}</dt><dd className="message-id">{detail.id}
                <Button type="button" variant="ghost" size="icon-sm" aria-label={t("messageCopyId")} onClick={() => void copyId(detail.id)}><Copy size={15} /></Button></dd></div>
            </dl>
          </section>
          {detail.status === "failed" && <section>
            <h2>{t("messageRetry")}</h2>
            <p className="messages-hint">{t("messageRetryHintFailed")}</p>
          </section>}
          {detail.status === "held" && <section>
            <h2>{t("messageHeldReview")}</h2>
            <div className="workspace-actions">
              <Button variant="outline" disabled={busy} onClick={() => void held(detail.id, "preview")}>{t("messagePreview")}</Button>
              <Button disabled={busy} onClick={() => void held(detail.id, "release")}>{t("messageRelease")}</Button>
              <Button variant="outline" disabled={busy} onClick={() => void held(detail.id, "discard")}>{t("messageDiscard")}</Button>
            </div>
          </section>}
          {(detail.status === "accepted" || detail.status === "unknown") && <section>
            <h2>{t("messageContent")}</h2>
            <p className="messages-hint">{t("messageContentHint")}</p>
            <Button variant="outline" disabled={busy} onClick={() => void showContent(detail.id)}>{t("messageShowContent")}</Button>
          </section>}
          {preview && <section>
            <h2>{preview.subject}</h2>
            <p>{preview.to}</p>
            <iframe title={t("messagePreview")} sandbox="" srcDoc={safePreview(preview.html)} />
          </section>}
          {content && <section>
            <h2>{content.subject}</h2>
            <iframe title={t("messageContent")} sandbox="" srcDoc={safePreview(content.html)} />
          </section>}
        </div>}
        <footer className="provider-drawer-footer">
          {detail?.status === "failed" && <Button disabled={busy} onClick={() => void retryFailed(detail.id)}>{t("messageRetry")}</Button>}
          <DrawerClose asChild><Button type="button" variant="outline" disabled={busy}>{t("cancel")}</Button></DrawerClose>
        </footer>
      </DrawerContent>
    </Drawer>
  </section>;
}

function ComposeForm({ base, busy, setBusy, retry, initialNotification, onSent }: {
  base: string; busy: boolean; setBusy: (value: boolean) => void; retry: { current: SendAttempt | null }; initialNotification: string; onSent: () => void;
}) {
  const { t } = useTranslation();
  const [sendMode, setSendMode] = useState<SendMode>(initialNotification ? "notification" : "direct");
  const [testSend, setTestSend] = useState(false);
  const [providers, setProviders] = useState<string[]>([]);
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [definitions, setDefinitions] = useState<Definition[]>([]);
  const [provider, setProvider] = useState("");
  const [version, setVersion] = useState("");
  const [notification, setNotification] = useState(initialNotification);
  const [variables, setVariables] = useState<VariableRow[]>([{ name: "", value: "" }]);
  const [templateLabel, setTemplateLabel] = useState("");
  const [advanced, setAdvanced] = useState(false);

  useEffect(() => {
    let live = true;
    api<{ items: { name: string }[] }>(base + "/providers").then(data => { if (live) setProviders(data.items.map(p => p.name)); }).catch(() => {});
    loadTemplates(base).then(items => { if (live) { setTemplates(items); setVersion(current => current || items[0]?.version_id || ""); } }).catch(() => {});
    api<Definition[]>(base + "/notifications").then(items => {
      if (!live) return;
      const enabled = items.filter(item => item.enabled);
      setDefinitions(enabled);
      setNotification(current => current || initialNotification || enabled[0]?.key || "");
    }).catch(() => {});
    return () => { live = false; };
  }, [base, initialNotification]);

  useEffect(() => {
    if (sendMode === "direct") return;
    let live = true;
    const selected = sendMode === "notification" ? definitions.find(item => item.key === notification) : undefined;
    const versionId = sendMode === "notification" ? selected?.template_version_id || "" : version;
    const declared = selected?.required_variables || [];
    if (!versionId) { setTemplateLabel(""); return; }
    const option = templates.find(item => item.version_id === versionId);
    setTemplateLabel(option ? option.name + " · v" + option.version : "");
    loadTemplateVariables(base, templates, versionId).then(detected => {
      if (!live) return;
      setVariables(current => rowsForNames(uniqueNames(declared, detected), current));
    }).catch(() => {
      if (!live) return;
      setVariables(current => rowsForNames(declared, current));
    });
    return () => { live = false; };
  }, [base, sendMode, notification, version, definitions, templates]);

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const body: Record<string, unknown> = { to: String(data.get("to") || "") };
    if (provider) body.provider = provider;
    if (data.get("tracking")) body.tracking = true;
    if (data.get("web_version")) body.web_version = true;
    setBusy(true);
    try {
      if (sendMode !== "direct" && missingLockedValues(variables).length) {
        toast.add({ type: "error", title: t("error"), description: t("messageVariableMissing"), timeout: 10000 });
        return;
      }
      for (const field of ["cc", "bcc"] as const) {
        const value = String(data.get(field) || "").trim();
        if (value) body[field] = value.split(",").map(x => x.trim()).filter(Boolean);
      }
      const reply = String(data.get("reply_to") || "").trim();
      if (reply) body.reply_to = reply;
      const locale = String(data.get("locale") || "").trim();
      if (locale) body.locale = locale;
      if (sendMode === "direct") {
        body.subject = String(data.get("subject") || "");
        body.html = String(data.get("html") || "");
      } else {
        body.variables = rowsToVars(variables);
        if (sendMode === "notification") {
          if (!notification) throw new Error("notification");
          body.notification_id = notification;
        } else {
          if (!version) throw new Error("template");
          body.template_version_id = version;
        }
        const contactId = String(data.get("contact_id") || "").trim();
        if (contactId) body.contact_enrichment = { contact_id: contactId, fields: parseObject(String(data.get("contact_fields") || "{}")) };
      }
      const files = data.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
      if (files.reduce((n, f) => n + f.size, 0) > 1 << 20 || files.length > 10) throw new Error("attachment limit");
      if (files.length) body.attachments = await Promise.all(files.map(async f => {
        const bytes = new Uint8Array(await f.arrayBuffer()); let binary = "";
        for (const byte of bytes) binary += String.fromCharCode(byte);
        return { name: f.name, content_type: f.type || "application/octet-stream", data: btoa(binary) };
      }));
      const serialized = JSON.stringify([testSend, body]);
      retry.current = sendAttempt(retry.current, serialized, () => crypto.randomUUID());
      await toast.promise(api<{ id: string; status: string }>(base + (testSend ? "/messages/test" : "/messages"), "POST", body, { "Idempotency-Key": retry.current.key }), {
        loading: { title: t("messageSending") },
        success: (sent: { id: string }) => ({ title: t("messageAcceptedToast"), description: sent.id }),
        error: (err: unknown) => ({ title: t("error"), description: fail(err, t), timeout: 10000 }),
      });
      retry.current = null; form.reset(); onSent();
    } catch (err) {
      if (!(err instanceof ApiError)) toast.add({ type: "error", title: t("error"), description: t("messageInvalid"), timeout: 10000 });
    } finally { setBusy(false); }
  }

  const locked = variables.filter(row => row.locked);
  const extras = variables.filter(row => !row.locked);
  return <form className="provider-drawer-form" onSubmit={send}>
    <div className="provider-drawer-body">
      <section>
        <h2>{t("messageRecipientSection")}</h2>
        <label className="workspace-field">{t("messageRecipient")}<Input name="to" type="email" required autoComplete="off" /></label>
        <label><input type="checkbox" checked={testSend} onChange={e => setTestSend(e.target.checked)} /> {t("messageTestSend")}</label>
        <small>{t("messageTestSendHint")}</small>
      </section>
      <section>
        <h2>{t("messageContentSection")}</h2>
        <div className="messages-modes" role="radiogroup" aria-label={t("messageContentSection")}>
          {(["direct", "notification", "template"] as const).map(mode => <button type="button" key={mode} role="radio" aria-checked={sendMode === mode}
            className={sendMode === mode ? "is-active" : ""} onClick={() => setSendMode(mode)}>{t("messageMode" + mode[0].toUpperCase() + mode.slice(1))}</button>)}
        </div>
        {sendMode === "direct" ? <>
          <label className="workspace-field">{t("messageSubject")}<Input name="subject" required autoComplete="off" /></label>
          <label className="workspace-field">{t("messageHtml")}<Textarea name="html" required rows={8} className="code-input" /></label>
        </> : <>
          {sendMode === "notification" ? <>
            <p className="messages-hint">{t("messageNotificationHint")}</p>
            <label className="workspace-field" htmlFor="message-notification">{t("notificationKey")}
              {definitions.length ? <Select id="message-notification" value={notification} onValueChange={setNotification} required>
                {definitions.map(item => <option key={item.key} value={item.key}>{item.key}</option>)}
              </Select> : <Input value={notification} onChange={e => setNotification(e.target.value)} required />}
            </label>
          </> : <>
            <p className="messages-hint">{t("messageTemplateHint")}</p>
            <label className="workspace-field" htmlFor="message-template">{t("notificationTemplate")}
              {templates.length ? <Select id="message-template" value={version} onValueChange={setVersion} required>
                {templates.map(item => <option key={item.version_id} value={item.version_id}>{item.name} · v{item.version}</option>)}
              </Select> : <Input value={version} onChange={e => setVersion(e.target.value)} required />}
            </label>
          </>}
          {templateLabel ? <p className="messages-hint">{t("messageUsesTemplate")}: {templateLabel}</p> : null}
          <div className="message-vars">
            <div className="message-vars-head"><span>{t("notificationVariables")}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => setVariables(rows => [...rows, { name: "", value: "" }])}>{t("notificationAddVariable")}</Button></div>
            {locked.length ? locked.map(row => <label className="workspace-field message-var-locked" key={row.name}>{row.name}
              <Input aria-label={row.name} value={row.value} onChange={e => setVariables(rows => rows.map(item => item.name === row.name && item.locked ? { ...item, value: e.target.value } : item))} placeholder={t("messageVariableValue")} required />
            </label>) : extras.length ? null : <p className="messages-hint">{t("messageNoVariables")}</p>}
            {extras.map((row, index) => <div className="message-var-row" key={"extra-" + index}>
              <Input aria-label={t("messageVariableName")} value={row.name} onChange={e => setVariables(rows => {
                let seen = -1;
                return rows.map(item => {
                  if (item.locked) return item;
                  seen += 1;
                  return seen === index ? { ...item, name: e.target.value } : item;
                });
              })} placeholder={t("messageVariableName")} />
              <Input aria-label={t("messageVariableValue")} value={row.value} onChange={e => setVariables(rows => {
                let seen = -1;
                return rows.map(item => {
                  if (item.locked) return item;
                  seen += 1;
                  return seen === index ? { ...item, value: e.target.value } : item;
                });
              })} placeholder={t("messageVariableValue")} />
            </div>)}
            <small>{t("messageVariablesHint")}</small>
          </div>
          <label className="workspace-field" htmlFor="message-locale">{t("messageLocale")}<Input id="message-locale" name="locale" autoComplete="off" /></label>
        </>}
      </section>
      <section>
        <button type="button" className="messages-advanced-toggle" aria-expanded={advanced} onClick={() => setAdvanced(v => !v)}>{t("messageAdvanced")}</button>
        {advanced && <>
          <label className="workspace-field" htmlFor="message-provider">{t("messageProvider")}
            <Select id="message-provider" value={provider} onValueChange={setProvider}>
              <option value="">{t("messageProviderDefault")}</option>
              {providers.map(name => <option key={name} value={name}>{name}</option>)}
            </Select>
          </label>
          {!testSend && <>
            <label className="workspace-field">CC<Input name="cc" autoComplete="off" /></label>
            <label className="workspace-field">BCC<Input name="bcc" autoComplete="off" /></label>
          </>}
          <label className="workspace-field">Reply-To<Input name="reply_to" type="email" autoComplete="off" /></label>
          <label className="workspace-field">{t("messageAttachments")}<input type="file" name="files" multiple accept=".pdf,.txt,.csv,.png,.jpg,.jpeg" /></label>
          {sendMode !== "direct" && <>
            <label className="workspace-field">{t("messageContact")}<Input name="contact_id" autoComplete="off" /></label>
            <label className="workspace-field">{t("messageContactFields")}<Textarea name="contact_fields" defaultValue="{}" rows={2} /></label>
          </>}
          <label><input type="checkbox" name="web_version" /> {t("messageWebVersion")}</label>
          <label><input type="checkbox" name="tracking" /> {t("messageTracking")}</label>
          <small>{t("messageRetryHint")}</small>
        </>}
      </section>
    </div>
    <footer className="provider-drawer-footer">
      <DrawerClose asChild><Button type="button" variant="outline" disabled={busy}>{t("cancel")}</Button></DrawerClose>
      <Button type="submit" disabled={busy}>{t("messageSend")}</Button>
    </footer>
  </form>;
}
