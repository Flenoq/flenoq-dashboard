import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Building2, ChevronRight, Layers3, Settings } from "lucide-react";
import { AuthFrame } from "./app-shell";
import { api, type Tenant, type Workspace } from "./lib/api";
import { tenantSettingsUrl, workspaceUrl } from "./lib/navigation";
import { AccountMenu } from "./account-menu";
import { Button } from "./components/ui/button";

type TenantSpaces = { tenant: Tenant; spaces: Workspace[]; failed?: boolean };

export function TenantPicker({ tenants, error, email, canSwitchTenant }: { tenants: Tenant[]; error?: boolean; email?: string; canSwitchTenant?: boolean }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const [groups, setGroups] = useState<TenantSpaces[]>();
  useEffect(() => {
    let live = true;
    if (!tenants.length) { setGroups([]); return; }
    Promise.all(tenants.map(async tenant => {
      try {
        const spaces = await api<Workspace[]>("/v1/tenants/" + encodeURIComponent(tenant.id) + "/workspaces");
        return { tenant, spaces: spaces.filter(space => space.state === "active") };
      } catch {
        return { tenant, spaces: [], failed: true };
      }
    })).then(data => { if (live) setGroups(data); });
    return () => { live = false; };
  }, [tenants]);
  async function logout() {
    setLogoutError(false); setBusy(true);
    try { await api("/auth/logout", "POST"); location.assign("/"); }
    catch { setLogoutError(true); setBusy(false); }
  }
  return <AuthFrame>
    <main className="auth-layout tenant-picker">
      <h1>{t("selectWorkspace")}</h1>
      <p className="tenant-picker-desc">{t("selectWorkspaceDesc")}</p>
      {error && <p role="alert" className="error">{t("error")}</p>}
      {!error && !tenants.length ? <p className="empty">{t("noTenants")}</p> :
        !groups ? <p className="empty" role="status">{t("loading")}</p> :
        <ul className="tenant-picker-list">
          {groups.map(({ tenant, spaces, failed }) => <li key={tenant.id} className="tenant-group" aria-labelledby={"tenant-" + tenant.id}>
            <div className="tenant-group-head">
              <span className="switcher-icon"><Building2 size={18} /></span>
              <span className="tenant-choice-copy">
                <span className="switcher-name" id={"tenant-" + tenant.id}>{tenant.name}</span>
                <small>{t(tenant.role, { defaultValue: tenant.role })}</small>
              </span>
              <Link className="tenant-settings" to={tenantSettingsUrl(tenant.id)} aria-label={t("tenantSettingsFor", { name: tenant.name })}>
                <Settings size={16} />
              </Link>
            </div>
            {failed ? <p className="tenant-group-empty" role="alert">{t("error")}</p> :
              !spaces.length ? <p className="tenant-group-empty">{t("empty")}</p> :
              <ul className="tenant-workspace-list">
                {spaces.map(space => <li key={space.id}>
                  <Link className="tenant-choice" to={workspaceUrl(tenant.id, space.id)} aria-label={t("openWorkspace", { name: space.name })}>
                    <span className="switcher-icon"><Layers3 size={18} /></span>
                    <span className="tenant-choice-copy"><span className="switcher-name">{space.name}</span></span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                </li>)}
              </ul>}
          </li>)}
        </ul>}
      {logoutError && <p role="alert" className="error">{t("error")}</p>}
      <div className="tenant-picker-account">
        <AccountMenu canSwitchTenant={canSwitchTenant} email={email} />
      </div>
      <div className="tenant-picker-actions">
        <Button type="button" variant="outline" disabled={busy} onClick={() => void logout()}>{t("logout")}</Button>
      </div>
    </main>
  </AuthFrame>;
}
