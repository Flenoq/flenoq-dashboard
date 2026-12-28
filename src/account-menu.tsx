import { useState } from "react";
import { useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Building2, ChevronsUpDown, LogOut, UserRound } from "lucide-react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { api } from "./lib/api";
import { profileUrl, tenantPickerUrl, tenantSettingsUrl } from "./lib/navigation";

export function AccountMenu({ canSwitchTenant, email, tenant }: {
  canSwitchTenant?: boolean; email?: string; tenant?: string;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const label = email || t("account");
  async function logout() {
    setError(false); setBusy(true);
    try { await api("/auth/logout", "POST"); location.assign("/"); }
    catch { setError(true); setBusy(false); }
  }
  return <div className="account-menu">
    <Menu.Root><Menu.Trigger asChild><button type="button" className="sidebar-dropdown-trigger" aria-label={t("account") + (email ? ": " + email : "")}>
      <span className="switcher-icon"><UserRound size={18} /></span>
      <span className="switcher-copy"><span className="switcher-name">{label}</span><small>{t("profile")}</small></span>
      <ChevronsUpDown size={16} />
    </button></Menu.Trigger>
      <Menu.Portal><Menu.Content className="ui-dropdown-content" side="top" align="start" sideOffset={6} collisionPadding={10}>
        <Menu.Label className="ui-dropdown-label">{label}</Menu.Label>
        <Menu.Item className="ui-dropdown-item" onSelect={() => navigate(profileUrl())}><UserRound size={16} />{t("profile")}</Menu.Item>
        {tenant && <Menu.Item className="ui-dropdown-item" onSelect={() => navigate(tenantSettingsUrl(tenant))}><Building2 size={16} />{t("tenantSettings")}</Menu.Item>}
        {canSwitchTenant && <Menu.Item className="ui-dropdown-item" onSelect={() => navigate(tenantPickerUrl())}><Building2 size={16} />{t("switchTenant")}</Menu.Item>}
        <Menu.Separator className="ui-dropdown-separator" />
        <Menu.Item className="ui-dropdown-item" disabled={busy} onSelect={() => void logout()}><LogOut size={16} />{t("logout")}</Menu.Item>
      </Menu.Content></Menu.Portal>
    </Menu.Root>
    {error && <p role="alert" className="error">{t("error")}</p>}
  </div>;
}
