import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { api } from "./lib/api";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";

export function MFAConsole({ close, onChanged, enabled = false }: { close?: () => void; onChanged?: () => void; enabled?: boolean }) {
  const { t } = useTranslation();
  const [step, setStep] = useState<"start"|"confirm"|"codes"|"disable">(enabled ? "disable" : "start");
  const [secret, setSecret] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(false); setBusy(true);
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (step === "start") {
        const out = await api<{secret:string}>("/auth/mfa/enroll","POST",body);
        setSecret(out.secret); setStep("confirm");
      } else if (step === "confirm") {
        const out = await api<{recovery_codes:string[]}>("/auth/mfa/confirm","POST",body);
        setSecret(""); setCodes(out.recovery_codes); setStep("codes");
      } else if (step === "disable") {
        await api("/auth/mfa/disable","POST",body); setStep("start"); onChanged?.(); close?.();
      }
    } catch { setError(true); } finally { setBusy(false); }
  }
  function finishCodes() {
    setCodes([]); setStep("start"); onChanged?.(); close?.();
  }
  return <section className="grid gap-3">
    {step === "confirm" && <><p>{t("mfaScan")}</p><label>{t("mfaSecret")}<Input readOnly value={secret}/></label></>}
    {step === "codes" ? <><p>{t("mfaRecovery")}</p><pre>{codes.join("\n")}</pre>
      <Button onClick={finishCodes}>{t("save")}</Button></> :
      <form className="grid gap-3" onSubmit={submit}>
        {step !== "confirm" && <label>{t("password")}<Input name="password" type="password" autoComplete="current-password" required/></label>}
        {step !== "start" && <label>{t("mfaCode")}<Input name="code" autoComplete="one-time-code" required/></label>}
        <Button type="submit" disabled={busy}>{t(step === "start" ? "mfaEnable" : step === "confirm" ? "mfaConfirm" : "mfaDisable")}</Button>
        {!enabled && step === "start" && <Button type="button" variant="outline" onClick={()=>setStep("disable")}>{t("mfaDisable")}</Button>}
        {!enabled && step === "disable" && <Button type="button" variant="outline" onClick={()=>setStep("start")}>{t("cancel")}</Button>}
      </form>}
    {error && <p role="alert" className="error">{t("error")}</p>}
    {close && step !== "codes" && <Button type="button" variant="outline" onClick={close}>{t("cancel")}</Button>}
  </section>;
}
