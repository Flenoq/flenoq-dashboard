import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Building2, Check, ChevronsUpDown, Layers3 } from "lucide-react";
import { api, type Workspace } from "./lib/api";
import { currentWorkspaceView, tenantPickerUrl, workspaceUrl } from "./lib/navigation";
import { DropdownMenu, DropdownItem, DropdownLabel, DropdownSeparator } from "./components/ui/dropdown-menu";

export function ContextSwitcher({ tenant, tenantName, workspace, workspaceName, canSwitchTenant }: {
  tenant?: string; tenantName?: string; workspace?: string; workspaceName?: string; canSwitchTenant?: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [spaces, setSpaces] = useState<Workspace[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setSpaces([]); setFailed(false);
    if (!tenant) return;
    api<Workspace[]>("/v1/tenants/" + encodeURIComponent(tenant) + "/workspaces")
      .then(data => { if (live) setSpaces(data.filter(item => item.state === "active")); })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [tenant]);
  const currentTenant = tenantName || t("tenantLabel");
  if (!workspace) {
    const chip = <>
      <span className="switcher-icon"><Building2 size={18} /></span>
      <span className="switcher-copy"><span className="switcher-name">{currentTenant}</span><small>{t("tenantLabel")}</small></span>
    </>;
    if (!canSwitchTenant) return <div className="sidebar-dropdown-trigger tenant-chip">{chip}</div>;
    return <button type="button" className="sidebar-dropdown-trigger" aria-label={t("switchTenant")} onClick={() => navigate(tenantPickerUrl())}>
      {chip}<ChevronsUpDown size={16} />
    </button>;
  }
  const currentWorkspace = workspaceName || t("workspaces");
  const view = currentWorkspaceView(location.pathname);
  return <DropdownMenu label={t("switchWorkspace")} trigger={<>
    <span className="switcher-icon"><Layers3 size={18} /></span>
    <span className="switcher-copy"><span className="switcher-name">{currentWorkspace}</span><small>{currentTenant}</small></span>
    <ChevronsUpDown size={16} />
  </>}>
    <DropdownLabel className="ui-dropdown-label">{t("workspaces")}</DropdownLabel>
    {spaces.map(item => <DropdownItem key={item.id} className="ui-dropdown-item" onSelect={() => navigate(workspaceUrl(tenant || "", item.id, view))}>
      <Layers3 size={16} /><span className="switcher-name">{item.name}</span>{workspace === item.id && <Check className="dropdown-check" size={15} />}
    </DropdownItem>)}
    {!spaces.length && !failed && <DropdownLabel className="ui-dropdown-label">{t("empty")}</DropdownLabel>}
    {canSwitchTenant && <>
      <DropdownSeparator className="ui-dropdown-separator" />
      <DropdownItem className="ui-dropdown-item" onSelect={() => navigate(tenantPickerUrl())}>
        <Building2 size={16} />{t("switchTenant")}
      </DropdownItem>
    </>}
    {failed && <DropdownLabel className="ui-dropdown-label">{t("error")}</DropdownLabel>}
  </DropdownMenu>;
}
