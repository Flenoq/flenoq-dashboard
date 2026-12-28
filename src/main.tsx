import { Select } from "./components/ui/select";
import React, { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Navigate, useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, ChevronRight, LockKeyhole, Plus } from "lucide-react";
import "./lib/i18n";
import { AppShell, AuthFrame } from "./app-shell";
import { currentProfileSection, legacyConsolePath, membersFromPath, tenantFromPath, tenantSettingsUrl, workspaceFromPath, workspaceUrl } from "./lib/navigation";
import { firstActiveWorkspace, resolveTenant } from "./lib/tenancy";
import { TenantPicker } from "./tenant-picker";
import { AccountMenu } from "./account-menu";
import { McpConsent } from "./mcp-access";
import { ProfileConsole } from "./profile-console";
import { PublicPreferences } from "./contacts-console";
import { WorkspaceConsole } from "./workspace-console";
import { api, type Me, type Options, type SetupStage, type Tenant, type Workspace } from "./lib/api";
import { Button } from "./components/ui/button";
import { Card } from "./components/ui/card";
import { Input } from "./components/ui/input";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/query";
import { Toaster } from "./components/ui/toast";
import "./style.css";

function Field({ label, name, type = "text", hint, minLength }: { label: string; name: string; type?: string; hint?: string; minLength?: number }) {
  return <label className="grid gap-1.5 text-sm font-medium text-[var(--navy)]">{label}
    <Input name={name} type={type} required minLength={minLength} autoComplete={type === "password" ? (minLength ? "new-password" : "current-password") : type === "email" ? "email" : "off"} />
    {hint && <span className="text-xs font-normal text-[var(--muted-foreground)]">{hint}</span>}
  </label>;
}
function Setup({ stage, onAdvance }: { stage: Exclude<SetupStage, "complete">; onAdvance: () => void }) {
  const { t } = useTranslation();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const stages = ["token", "owner", "tenant", "workspace"] as const;
  const titles = { token: "setupToken", owner: "setupOwner", tenant: "setupTenant", workspace: "setupWorkspace" } as const;
  const paths = { token: "/auth/bootstrap/token", owner: "/auth/bootstrap/owner", tenant: "/auth/bootstrap/tenant", workspace: "/auth/bootstrap/finish" };
  async function submit(e?: FormEvent<HTMLFormElement>, skip = false) {
    e?.preventDefault();
    const body = skip ? { workspace: "" } : Object.fromEntries(new FormData(e!.currentTarget));
    if ("token" in body && typeof body.token === "string") body.token = body.token.trim();
    setError(""); setBusy(true);
    try { await api(paths[stage], "POST", body); onAdvance(); }
    catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(code === "401" ? (stage === "token" ? "tokenError" : "setupExpired") :
        code === "400" && stage === "owner" ? "credentialsError" : "unavailable");
    } finally { setBusy(false); }
  }
  return <main className="setup-layout">
    <Card className="setup-card">
      <p className="setup-step">{t("step", { n: stages.indexOf(stage) + 1 })}</p>
      <div className="setup-progress" aria-hidden="true">{stages.map((s, i) => <span key={s} className={i <= stages.indexOf(stage) ? "done" : ""} />)}</div>
      <h1>{t(titles[stage])}</h1>
      {stage === "token" && <p className="setup-help">{t("tokenHint")}</p>}
      {stage === "workspace" && <p className="setup-help">{t("optionalWorkspace")}</p>}
      <form className="mt-5 grid gap-4" onSubmit={e => void submit(e)}>
        {stage === "token" && <Field label={t("token")} name="token" />}
        {stage === "owner" && <><Field label={t("email")} name="email" type="email" />
          <Field label={t("password")} name="password" type="password" minLength={12} hint={t("passwordHint")} /></>}
        {stage === "tenant" && <Field label={t("tenant")} name="name" />}
        {stage === "workspace" && <Field label={t("workspace")} name="workspace" />}
        {error && <p role="alert" className="error">{t(error)}</p>}
        <Button type="submit" disabled={busy}>{t("next")} <ArrowRight size={16} /></Button>
        {stage === "workspace" && <Button type="button" variant="ghost" disabled={busy} onClick={() => void submit(undefined, true)}>{t("skip")}</Button>}
      </form>
    </Card>
  </main>;
}
function Auth({ options, onLogin }: { options: Options; onLogin: () => void }) {
  const { t } = useTranslation();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(false); setBusy(true);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (challenge) { await api("/auth/mfa/verify", "POST", data); onLogin(); }
      else {
        const response = await api<{ mfa_required?: boolean } | undefined>("/auth/local", "POST", data);
        if (response?.mfa_required) setChallenge(true); else onLogin();
      }
    }
    catch { setError(true); } finally { setBusy(false); }
  }
  return <main className="auth-layout">
    <Card className="auth-card">
      <h1>{t("login")}</h1>
      <p className="mt-2 text-sm text-[var(--muted-foreground)]">{t("loginDesc")}</p>
      <form className="mt-6 grid gap-4" onSubmit={submit}>
        {challenge ? <Field label={t("mfaCode")} name="code" /> : <>
          <Field label={t("email")} name="email" type="email" />
          <Field label={t("password")} name="password" type="password" /></>}
        {error && <p role="alert" className="error">{t("error")}</p>}
        <Button disabled={busy} type="submit">{t("login")} <ArrowRight size={16} /></Button>
        {challenge && <Button type="button" variant="outline" onClick={()=>{setChallenge(false);setError(false)}}>{t("cancel")}</Button>}
      </form>
      <p className="mt-3"><Link to="/forgot-password">{t("forgotPassword")}</Link></p>
      {options.oidc && <Button asChild variant="outline" className="mt-3 w-full"><a href="/auth/login"><LockKeyhole size={16} />{t("oidc")}</a></Button>}
    </Card>
  </main>;
}
function PasswordOrInvitation({mode}:{mode:"forgot"|"reset"|"invite"}) {
  const {t}=useTranslation();
  const [token]=useState(()=>new URLSearchParams(location.hash.slice(1)).get("token")||"");
  const [error,setError]=useState(false),[saved,setSaved]=useState(false),[busy,setBusy]=useState(false);
  useEffect(()=>{if(location.hash)history.replaceState(null,"",location.pathname+location.search)},[]);
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError(false);setBusy(true);
    const f=new FormData(e.currentTarget);
    try{
      if(mode==="forgot")await api("/auth/password/forgot","POST",{email:f.get("email")});
      else if(mode==="reset")await api("/auth/password/reset","POST",{token,password:f.get("password")});
      else await api("/v1/invitations/accept","POST",{token});
      setSaved(true);
    }catch{setError(true)}finally{setBusy(false)}
  }
  return <main className="auth-layout"><Card className="auth-card">
   <h1>{t(mode==="forgot"?"forgotPassword":mode==="reset"?"resetPassword":"invitation")}</h1>
   {saved?<p role="status">{t(mode==="forgot"?"resetSent":"saved")}</p>:
    <form className="mt-5 grid gap-4" onSubmit={submit}>
     {mode==="forgot"&&<Field label={t("email")} name="email" type="email"/>}
     {mode==="reset"&&<Field label={t("newPassword")} name="password" type="password" minLength={12} hint={t("passwordHint")}/>}
     {error&&<p role="alert" className="error">{t("error")}</p>}
     <Button type="submit" disabled={busy||(mode!=="forgot"&&!token)}>{t(mode==="forgot"?"forgotPassword":mode==="reset"?"resetPassword":"invitation")}</Button>
    </form>}
   <p><Link to="/">{t("login")}</Link></p>
  </Card></main>;
}
type Member = { id: string; email: string; role: string };
function Members({ tenant, spaces, revision, current }: { tenant: string; spaces: Workspace[]; revision: number; current: string }) {
  const { t } = useTranslation();
  const [members, setMembers] = useState<Member[]>([]);
  const [inviteToken,setInviteToken]=useState("");
  async function invite(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();setError(false);setInviteToken("");
    const f=new FormData(e.currentTarget);
    try {
      const out=await api<{token:string}>("/v1/tenants/"+tenant+"/invitations","POST",{user_id:f.get("user_id"),role:f.get("role")});
      setInviteToken(out.token);
    } catch {setError(true)}
  }
  const [version, setVersion] = useState(0);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let live = true;
    api<Member[]>("/v1/tenants/" + tenant + "/members")
      .then(data => { if (live) setMembers(data); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [tenant, version, revision]);
  async function submit(e: FormEvent<HTMLFormElement>, kind: "tenant" | "workspace") {
    e.preventDefault(); setError(false); setSaved(false);
    const element = e.currentTarget;
    const form = new FormData(element);
    const user = form.get("user_id");
    const role = form.get("role");
    const workspace = form.get("workspace");
    const path = "/v1/tenants/" + tenant + (kind === "workspace" ? "/workspaces/" + workspace : "") + "/members";
    try { await api(path, "POST", { user_id: user, role }); setSaved(true); setVersion(v => v + 1); element.reset(); }
    catch { setError(true); }
  }
  return <section className="data-panel members-panel" aria-label={t("members")}>
    <table className="data-table"><thead><tr><th scope="col">{t("user")}</th><th scope="col">{t("role")}</th></tr></thead>
      <tbody>{members.map(m => <tr key={m.id}><td>{m.email || m.id}</td><td>{t(m.role, { defaultValue: m.role })}</td></tr>)}</tbody></table>
    <details className="member-action"><summary>{t("addMember")}</summary>
    <form className="inline-form" onSubmit={e => void submit(e, "tenant")}>
      <Field label={t("userId")} name="user_id" />
      <label className="grid gap-1 text-sm">{t("role")}<Select name="role">
        <option value="member">{t("member")}</option><option value="admin">{t("admin")}</option>
      </Select></label><Button type="submit">{t("addMember")}</Button>
    </form>
    </details>
    <details className="member-action"><summary>{t("invite")}</summary>
      <form className="inline-form" onSubmit={invite}>
       <Field label={t("userId")} name="user_id"/>
       <label>{t("role")}<Select name="role"><option value="member">{t("member")}</option><option value="admin">{t("admin")}</option></Select></label>
       <Button type="submit">{t("invite")}</Button>
      </form>
      {inviteToken&&<div><p>{t("invitation")}</p><Input aria-label="Token" value={inviteToken} readOnly/>
       <Button type="button" variant="outline" onClick={()=>setInviteToken("")}>{t("cancel")}</Button></div>}
    </details>
    <details className="member-action"><summary>{t("assign")}</summary>
    <form className="inline-form" onSubmit={e => void submit(e, "workspace")}>
      <label className="grid gap-1 text-sm">{t("selectWorkspace")}<Select name="workspace" required>
        {spaces.filter(s => s.state === "active").map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </Select></label>
      <label className="grid gap-1 text-sm">{t("userId")}<Select name="user_id" required>
        {members.filter(m => m.id !== current).map(m => <option key={m.id} value={m.id}>{m.email || m.id}</option>)}
      </Select></label>
      <label className="grid gap-1 text-sm">{t("workspaceRole")}<Select name="role">
        <option value="viewer">{t("viewer")}</option><option value="editor">{t("editor")}</option><option value="admin">{t("admin")}</option>
      </Select></label><Button type="submit" disabled={!spaces.some(s => s.state === "active") || members.length < 2}>{t("assign")}</Button>
    </form>
    </details>
    {error && <p role="alert" className="error">{t("error")}</p>}
    {saved && <p role="status" className="notice">{t("saved")}</p>}
  </section>;
}
function Console({ options, local, userId, email, tenant, canSwitchTenant }: { options: Options; local: boolean; userId: string; email?: string; tenant: string; canSwitchTenant: boolean }) {
  const { t } = useTranslation();
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const location = useLocation();
  const membersView = membersFromPath(location.pathname);
  const [spaces, setSpaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [creating, setCreating] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [userCreated, setUserCreated] = useState(false);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let live = true;
    api<Tenant[]>("/v1/tenants").then(data => {
      if (live) { setTenants(data); if (!data.length) setLoading(false); }
    }).catch(() => { if (live) { setError(true); setLoading(false); } });
    return () => { live = false; };
  }, [refresh]);
  useEffect(() => {
    if (!tenant) return;
    let live = true; setLoading(true); setSpaces([]);
    api<Workspace[]>("/v1/tenants/" + tenant + "/workspaces")
      .then(data => { if (live) setSpaces(data); })
      .catch(() => { if (live) setError(true); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [tenant, refresh]);
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = new FormData(e.currentTarget).get("name");
    try { await api("/v1/tenants/" + tenant + "/workspaces", "POST", { name }); setCreating(false); setError(false); setRefresh(x => x + 1); }
    catch { setError(true); }
  }
  async function createUser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try { await api("/v1/tenants/" + tenant + "/local-users", "POST", body); setCreatingUser(false); setUserCreated(true); setError(false); setRefresh(v => v + 1); }
    catch { setError(true); }
  }
  const owner = tenants.some(x => x.id === tenant && x.role === "owner");
  const tenantName = tenants.find(x => x.id === tenant)?.name;
  const account = <AccountMenu canSwitchTenant={canSwitchTenant} email={email} tenant={tenant} />;
  return <AppShell active={membersView && owner ? "members" : "overview"} tenant={tenant} tenantName={tenantName} canManageMembers={owner} canSwitchTenant={canSwitchTenant} account={account}>
    <div className="page-heading">
      <div><h1>{membersView && owner ? t("members") : t("workspaces")}</h1>
        <p>{membersView && owner ? t("membersDesc") : t("workspaceDesc")}</p></div>
      {!(membersView && owner) && <div className="heading-controls">
        <Button disabled={!tenant || !tenants.some(x => x.id === tenant && ["owner","admin"].includes(x.role))}
          onClick={() => setCreating(!creating)}><Plus size={16} />{t("create")}</Button>
      </div>}
    </div>
    {error && <p role="alert" className="error">{t("error")}</p>}
    {membersView && owner ? <>
      <div className="page-toolbar">
        <Button variant="outline" onClick={() => { setCreatingUser(!creatingUser); setUserCreated(false); }}><Plus size={16} />{t("localUser")}</Button>
      </div>
      {userCreated && <p role="status" className="notice">{t("saved")}</p>}
      {creatingUser && <form className="inline-form" onSubmit={createUser}>
        <Field label={t("email")} name="email" type="email" />
        <Field label={t("password")} name="password" type="password" minLength={12} hint={t("passwordHint")} />
        <label className="grid gap-1 text-sm">{t("role")}<Select name="role">
          <option value="member">{t("member")}</option><option value="admin">{t("admin")}</option>
        </Select></label>
        <div className="workspace-actions"><Button type="submit">{t("submit")}</Button>
          <Button type="button" variant="outline" onClick={() => setCreatingUser(false)}>{t("cancel")}</Button></div>
      </form>}
      <Members key={tenant} tenant={tenant} spaces={spaces} revision={refresh} current={userId} />
    </> : <section className="data-panel" aria-label={t("workspaces")}>
      {creating && <form className="inline-form" onSubmit={create}><Field label={t("name")} name="name" />
        <div className="workspace-actions"><Button type="submit">{t("submit")}</Button>
          <Button type="button" variant="outline" onClick={() => setCreating(false)}>{t("cancel")}</Button></div></form>}
      {loading ? <p className="empty" role="status">{t("loading")}</p> : !spaces.length ? <p className="empty">{t("empty")}</p> :
        <table className="data-table"><thead><tr><th scope="col">{t("name")}</th><th scope="col">{t("state")}</th><th scope="col"><span className="sr-only">{t("open")}</span></th></tr></thead>
          <tbody>{spaces.map(s => <tr key={s.id}><td>{s.name}</td>
            <td><span className={"state-text " + (s.state === "active" ? "state-active" : "")}>{t(s.state, { defaultValue: s.state })}</span></td>
            <td>{s.state === "active" && <Link className="row-open" to={workspaceUrl(tenant, s.id)} aria-label={t("openWorkspace", { name: s.name })}>{t("open")} <ChevronRight size={16} /></Link>}</td>
          </tr>)}</tbody></table>}
    </section>}
  </AppShell>;
}
function ProfileAccount({ local, oidc, canSwitchTenant, email }: { local: boolean; oidc: boolean; canSwitchTenant: boolean; email?: string }) {
  const location = useLocation();
  const section = currentProfileSection(location.pathname) || "profile";
  return <ProfileConsole local={local} oidc={oidc} canSwitchTenant={canSwitchTenant} email={email} section={section} />;
}
function AutoEnterWorkspace({ tenant }: { tenant: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    api<Workspace[]>("/v1/tenants/" + encodeURIComponent(tenant) + "/workspaces").then(spaces => {
      if (!live) return;
      const space = firstActiveWorkspace(spaces);
      navigate(space ? workspaceUrl(tenant, space.id) : tenantSettingsUrl(tenant), { replace: true });
    }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [tenant, navigate]);
  if (error) return <div className="fallback"><p role="alert">{t("error")}</p></div>;
  return <div className="fallback">{t("loading")}</div>;
}
function TenantGate({ options, local, userId, email }: { options: Options; local: boolean; userId: string; email?: string }) {
  const { t } = useTranslation();
  const location = useLocation();
  const requested = tenantFromPath(location.pathname);
  const [tenants, setTenants] = useState<Tenant[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    api<Tenant[]>("/v1/tenants").then(data => { if (live) setTenants(data); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, []);
  const resolved = tenants ? resolveTenant(tenants, requested) : undefined;
  const profile = currentProfileSection(location.pathname);
  const fallbackTenant = resolved?.kind === "enter" ? resolved.id : "";
  const legacy = tenants ? legacyConsolePath(location.pathname, location.search, fallbackTenant) : "";
  if (error) {
    if (profile) return <ProfileAccount local={local} oidc={options.oidc} canSwitchTenant={false} email={email} />;
    return <TenantPicker tenants={[]} error email={email} />;
  }
  if (!tenants) return <div className="fallback">{t("loading")}</div>;
  if (legacy) return <Navigate to={legacy} replace />;
  const canSwitchTenant = tenants.length > 1;
  if (profile) return <ProfileAccount local={local} oidc={options.oidc} canSwitchTenant={canSwitchTenant} email={email} />;
  if (!resolved || resolved.kind !== "enter") return <TenantPicker tenants={tenants} email={email} canSwitchTenant={canSwitchTenant} />;
  const current = tenants.find(item => item.id === resolved.id);
  if (!current) return <TenantPicker tenants={tenants} email={email} canSwitchTenant={canSwitchTenant} />;
  if (requested && requested !== resolved.id) return <Navigate to="/" replace />;
  if (workspaceFromPath(location.pathname)) return <WorkspaceConsole local={local} oidc={options.oidc} canSwitchTenant={canSwitchTenant} email={email} />;
  if (location.pathname === "/" && !requested) return <AutoEnterWorkspace tenant={resolved.id} />;
  if (requested) return <Console options={options} local={local} userId={userId} email={email} tenant={resolved.id} canSwitchTenant={canSwitchTenant} />;
  return <Navigate to="/" replace />;
}
function App() {
  const { t } = useTranslation();
  const location = useLocation();
  const [options, setOptions] = useState<Options>();
  const [user, setUser] = useState<Me | null>(null);
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let live = true; setFailed(false);
    Promise.all([api<Options>("/auth/options"), api<Me>("/v1/me").catch(() => null)])
      .then(([o, s]) => { if (live) { setOptions(o); setUser(s); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [version]);
  if (location.pathname === "/forgot-password") return <AuthFrame><PasswordOrInvitation mode="forgot"/></AuthFrame>;
  if (location.pathname === "/reset-password") return <AuthFrame><PasswordOrInvitation mode="reset"/></AuthFrame>;
  if (location.pathname === "/accept-invitation" && user) return <AuthFrame><PasswordOrInvitation mode="invite"/></AuthFrame>;
  if (location.pathname === "/preferences" || location.pathname === "/subscribe") return <AuthFrame><PublicPreferences /></AuthFrame>;
  if (failed) return <div className="fallback"><p role="alert">{t("backendUnavailable")}</p><Button onClick={() => setVersion(x => x + 1)}>{t("retry")}</Button></div>;
  if (!options) return <div className="fallback">{t("loading")}</div>;
  if (options.setup_stage !== "complete") return <AuthFrame>
    <Setup key={options.setup_stage} stage={options.setup_stage} onAdvance={() => setVersion(x => x + 1)} />
  </AuthFrame>;
  if (user && location.pathname === "/oauth/consent") return <AuthFrame>
    <McpConsent />
  </AuthFrame>;
  if (user) return <TenantGate options={options} local={user.local} userId={user.id} email={user.email} />;
  return <AuthFrame>
    <Auth key={String(options.bootstrap_required)} options={options} onLogin={() => setVersion(x => x + 1)} />
  </AuthFrame>;
}
createRoot(document.getElementById("root")!).render(<React.StrictMode><QueryClientProvider client={queryClient}><BrowserRouter><Toaster timeout={8000}><App /></Toaster></BrowserRouter></QueryClientProvider></React.StrictMode>);
