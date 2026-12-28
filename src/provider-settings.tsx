import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api } from "./lib/api";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";

type Sender = { id: string; email: string; domain: string; selector: string; challenge: string; ownership_ok: boolean; spf_ok: boolean; dkim_ok: boolean; dmarc_ok: boolean };
type Purpose = "transactional" | "marketing";

export function SenderSettings({ base }: { base: string }) {
  const { i18n } = useTranslation(); const es = i18n.language.startsWith("es"); const t = (a: string, b: string) => es ? a : b;
  const [senders, setSenders] = useState<Sender[]>([]);
  const [required, setRequired] = useState(false);
  const [error, setError] = useState(""); const [status, setStatus] = useState(""); const [busy, setBusy] = useState(false);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([api<{ items: Sender[] }>(base + "/senders"), api<{ require_verified: boolean }>(base + "/sender-policy")])
      .then(([s, policy]) => { if (live) { setSenders(s.items); setRequired(policy.require_verified); } })
      .catch(() => { if (live) setError(t("No se pudieron cargar los remitentes.", "Could not load senders.")); });
    return () => { live = false; };
  }, [base, revision]);
  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setError(""); setStatus("");
    try { await fn(); setStatus(t("Configuración guardada.", "Settings saved.")); refresh(v => v + 1); }
    catch { setError(t("Operación fallida. Comprueba los datos y permisos.", "Operation failed. Check data and permissions.")); }
    finally { setBusy(false); }
  }
  function submit(e: FormEvent<HTMLFormElement>, fn: (f: FormData) => Promise<unknown>) {
    e.preventDefault(); const form = e.currentTarget; const f = new FormData(form);
    void run(async () => { await fn(f); form.reset(); });
  }
  return <section className="workspace-section">
    <h2>{t("Remitentes verificados", "Verified senders")}</h2>
    <p>{t("Comprueba la propiedad del dominio y los registros SPF, DKIM y DMARC del remitente.", "Checks domain ownership and the sender SPF, DKIM and DMARC records.")}</p>
    {error && <p role="alert" className="error">{error}</p>}{status && <p role="status">{status}</p>}
    <form className="workspace-form" onSubmit={e => submit(e, f => api(base + "/senders", "POST", { email: f.get("email"), selector: f.get("selector") }))}>
      <label>{t("Correo", "Email")}<Input name="email" type="email" required /></label>
      <label>{t("Selector DKIM", "DKIM selector")}<Input name="selector" required /></label>
      <Button disabled={busy}>{t("Añadir remitente", "Add sender")}</Button>
    </form>
    {senders.map(s => <div key={s.id} className="workspace-form"><strong>{s.email}</strong>
      <code className="break-all">_flenoq-sender.{s.domain} TXT {s.challenge}</code>
      <small>DNS: {["ownership", "SPF", "DKIM", "DMARC"].map((x, i) => x + " " + ([s.ownership_ok, s.spf_ok, s.dkim_ok, s.dmarc_ok][i] ? "✓" : "—")).join(" · ")}</small>
      <div className="workspace-actions"><Button disabled={busy} onClick={() => void run(() => api(base + "/senders/" + s.id + "/verify", "POST"))}>{t("Verificar DNS", "Verify DNS")}</Button>
        <Button variant="outline" disabled={busy} onClick={() => { if (window.confirm(t("¿Eliminar remitente?", "Delete sender?"))) void run(() => api(base + "/senders/" + s.id, "DELETE")); }}>{t("Eliminar", "Delete")}</Button></div>
    </div>)}
    <label><input type="checkbox" checked={required} onChange={e => setRequired(e.target.checked)} /> {t("Exigir remitente verificado", "Require verified sender")}</label>
    <Button disabled={busy} onClick={() => void run(() => api(base + "/sender-policy", "PUT", { require_verified: required }))}>{t("Guardar política", "Save policy")}</Button>
  </section>;
}

export function ProviderUsage({ base, providerId, kind, name }: { base: string; providerId: string; kind: string; name: string }) {
  const { t, i18n } = useTranslation(); const es = i18n.language.startsWith("es");
  const [purposes, setPurposes] = useState<Record<string, string>>({});
  const [native, setNative] = useState(false);
  const [reputation, setReputation] = useState<unknown>();
  const [error, setError] = useState(""); const [status, setStatus] = useState(""); const [busy, setBusy] = useState(false);
  const nativeKind = kind !== "smtp" && kind !== "ses" && kind !== "test";
  useEffect(() => {
    let live = true;
    Promise.all([
      api<Record<string, string>>(base + "/provider-purposes"),
      nativeKind ? api<{ configured: boolean }>(base + "/providers/" + providerId + "/native-events") : Promise.resolve({ configured: false }),
    ]).then(([p, n]) => { if (live) { setPurposes(p); setNative(n.configured); } })
      .catch(() => { if (live) setError(t("error")); });
    return () => { live = false; };
  }, [base, providerId, nativeKind, t]);
  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setError(""); setStatus("");
    try { await fn(); setStatus(t("saved")); setPurposes(await api<Record<string, string>>(base + "/provider-purposes")); if (nativeKind) setNative((await api<{ configured: boolean }>(base + "/providers/" + providerId + "/native-events")).configured); }
    catch { setError(t("error")); }
    finally { setBusy(false); }
  }
  return <div className="provider-usage">
    {error && <p role="alert" className="error">{error}</p>}{status && <p role="status">{status}</p>}
    <section>
      <h2>{t("providerPurposes")}</h2>
      <p>{t("providerPurposesHint")}</p>
      {(["transactional", "marketing"] as Purpose[]).map(purpose => {
        const owned = purposes[purpose] === providerId;
        return <label key={purpose} className="provider-purpose">
          <input type="checkbox" checked={owned} disabled={busy || owned} onChange={() => void run(() => api(base + "/provider-purposes/" + purpose, "PUT", { provider_id: providerId }))} />
          <span>{purpose === "transactional" ? t("transactional") : t("campaigns")}</span>
        </label>;
      })}
    </section>
    {kind === "ses" && <section>
      <h2>{es ? "Configuración de reputación SES" : "SES reputation configuration"}</h2>
      <p>{es ? "Consulta el configuration set; no mide la reputación efectiva." : "Checks the configuration set; it does not measure actual reputation."}</p>
      <Button disabled={busy} onClick={() => void run(async () => { setReputation(await api(base + "/providers/" + providerId + "/ses-reputation/check", "POST")); })}>{es ? "Consultar SES" : "Check SES"}</Button>
      {reputation !== undefined && <pre>{JSON.stringify(reputation, null, 2)}</pre>}
    </section>}
    {nativeKind && <section>
      <h2>{es ? "Eventos de proveedores nativos" : "Native provider events"}</h2>
      <strong>{name} · {native ? (es ? "Configurado" : "Configured") : (es ? "Sin configurar" : "Not configured")}</strong>
      <code className="break-all">{location.origin + "/delivery/native/" + base.split("/")[3] + "/" + base.split("/")[5] + "/" + providerId}</code>
      <form className="workspace-form" onSubmit={e => { e.preventDefault(); const key = new FormData(e.currentTarget).get("key"); void run(async () => { await api(base + "/providers/" + providerId + "/native-events", "PUT", { verification_key: key }); e.currentTarget.reset(); }); }}>
        <label>{kind === "sendgrid" ? (es ? "Clave pública ECDSA en base64" : "Base64 ECDSA public key") : (es ? "Clave de verificación del webhook" : "Webhook verification key")}
          <Input name="key" type="password" autoComplete="new-password" required /></label>
        <div className="workspace-actions"><Button disabled={busy}>{es ? "Guardar clave" : "Save key"}</Button>
          {native && <Button type="button" variant="outline" disabled={busy} onClick={() => void run(() => api(base + "/providers/" + providerId + "/native-events", "DELETE"))}>{es ? "Eliminar clave" : "Remove key"}</Button>}</div>
      </form>
    </section>}
  </div>;
}
