import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { AppShell, Language } from "./app-shell";
import { AccountMenu } from "./account-menu";
import { MFAConsole } from "./mfa-console";
import { McpConnections } from "./mcp-access";
import { api } from "./lib/api";
import { type ProfileSection } from "./lib/navigation";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";

function PersonalData({ local, email }: { local: boolean; email?: string }) {
  const { t } = useTranslation();
  return <>
    <div className="page-heading"><div><h1>{t("profilePersonal")}</h1><p>{t("profilePersonalDesc")}</p></div></div>
    <section className="data-panel profile-panel" aria-label={t("profilePersonal")}>
      <dl className="profile-details">
        <div><dt>{t("email")}</dt><dd>{email || t("profileEmailUnavailable")}</dd></div>
        <div><dt>{t("profileAccountType")}</dt><dd>{t(local ? "profileLocalAccount" : "profileOidcAccount")}</dd></div>
      </dl>
      <div className="profile-language">
        <p>{t("profileLanguageDesc")}</p>
        <Language />
      </div>
    </section>
  </>;
}

function Security({ local, oidc }: { local: boolean; oidc: boolean }) {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState<boolean>();
  const [statusError, setStatusError] = useState(false);
  const [passwordError, setPasswordError] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [linkError, setLinkError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!local) return;
    let live = true;
    api<{ enabled: boolean }>("/auth/mfa").then(status => { if (live) { setEnabled(status.enabled); setStatusError(false); } })
      .catch(() => { if (live) setStatusError(true); });
    return () => { live = false; };
  }, [local, version]);
  async function changePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setPasswordError(false); setPasswordSaved(false); setBusy(true);
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try { await api("/auth/password", "POST", body); setPasswordSaved(true); e.currentTarget.reset(); }
    catch { setPasswordError(true); } finally { setBusy(false); }
  }
  async function linkOidc(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setLinkError(false); setBusy(true);
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const result = await api<{ url: string }>("/auth/link/oidc", "POST", body);
      location.assign(result.url);
    } catch { setLinkError(true); setBusy(false); }
  }
  return <>
    <div className="page-heading"><div><h1>{t("profileSecurity")}</h1><p>{t("profileSecurityDesc")}</p></div></div>
    {!local ? <section className="data-panel profile-panel"><p>{t("profileSecurityOidc")}</p></section> : <div className="profile-stack">
      <section className="data-panel profile-panel" aria-label={t("changePassword")}>
        <h2>{t("changePassword")}</h2>
        <form className="profile-form" onSubmit={e => void changePassword(e)}>
          <label className="shell-field">{t("currentPassword")}<Input name="current" type="password" autoComplete="current-password" required /></label>
          <label className="shell-field">{t("newPassword")}<Input name="password" type="password" minLength={12} autoComplete="new-password" required /></label>
          <Button type="submit" disabled={busy}>{t("save")}</Button>
        </form>
        {passwordSaved && <p role="status" className="notice">{t("saved")}</p>}
        {passwordError && <p role="alert" className="error">{t("error")}</p>}
      </section>
      <section className="data-panel profile-panel" aria-label={t("mfa")}>
        <h2>{t("mfa")}</h2>
        {statusError && <p role="alert" className="error">{t("error")}</p>}
        {enabled === undefined && !statusError && <p role="status">{t("loading")}</p>}
        {enabled !== undefined && <p>{t(enabled ? "profileMfaOn" : "profileMfaOff")}</p>}
        {enabled !== undefined && <MFAConsole key={String(enabled)} enabled={enabled} onChanged={() => setVersion(v => v + 1)} />}
      </section>
      {oidc && <section className="data-panel profile-panel" aria-label={t("link")}>
        <h2>{t("link")}</h2>
        <p>{t("profileLinkDesc")}</p>
        <form className="profile-form" onSubmit={e => void linkOidc(e)}>
          <label className="shell-field">{t("password")}<Input name="password" type="password" autoComplete="current-password" required /></label>
          <Button type="submit" disabled={busy}>{t("link")}</Button>
        </form>
        {linkError && <p role="alert" className="error">{t("error")}</p>}
      </section>}
    </div>}
  </>;
}

export function ProfileConsole({ local, oidc, email, canSwitchTenant, section }: {
  local: boolean; oidc: boolean; email?: string; canSwitchTenant?: boolean; section: ProfileSection;
}) {
  return <AppShell active={section} canSwitchTenant={canSwitchTenant}
    account={<AccountMenu canSwitchTenant={canSwitchTenant} email={email} />}>
    {section === "profile" ? <PersonalData local={local} email={email} /> :
      section === "security" ? <Security local={local} oidc={oidc} /> :
      <McpConnections />}
  </AppShell>;
}
