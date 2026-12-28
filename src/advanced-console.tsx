import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "./lib/api";
import { Button } from "./components/ui/button";

export function AdvancedConsole({ base }: { base: string }) {
  const { t, i18n } = useTranslation();
  const es = i18n.language.startsWith("es");
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    api<{ enabled: boolean }>(base + "/test-mode").then(v => { if (live) setEnabled(v.enabled); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [base]);
  async function change() {
    if (enabled === null || !window.confirm(es ? "¿Cambiar el modo de pruebas?" : "Change test mode?")) return;
    setBusy(true); setError(false);
    try {
      const r = await api<{ enabled: boolean }>(base + "/test-mode", "PUT", { enabled: !enabled });
      setEnabled(r.enabled);
    } catch { setError(true); } finally { setBusy(false); }
  }
  return <section className="providers-view">
    <div className="page-heading"><div><h1>{t("advanced")}</h1><p>{t("advancedDesc")}</p></div></div>
    <section className="workspace-section">
      <h2>{es ? "Modo de pruebas" : "Test mode"}</h2>
      <p>{es ? "Al activarlo, los mensajes nuevos quedan retenidos para revisión." : "When enabled, new messages are held for review."}</p>
      {enabled === null && !error ? <p role="status">{t("loading")}</p> : <>
        <p>{enabled ? (es ? "Activado" : "Enabled") : (es ? "Desactivado" : "Disabled")}</p>
        <Button disabled={busy || enabled === null} onClick={() => void change()}>{enabled ? (es ? "Desactivar" : "Disable") : (es ? "Activar" : "Enable")}</Button>
      </>}
      {error && <p role="alert">{es ? "No se pudo cambiar el modo." : "Could not change mode."}</p>}
    </section>
  </section>;
}
