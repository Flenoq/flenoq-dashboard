import { Select } from "./components/ui/select";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { Activity, ListFilter, FileText, Globe, House, Layers3, Mail, Menu, Send, Server, ShieldCheck, Users, X, ClipboardList, Boxes, Webhook, Workflow, ChartLine, ChevronDown, Puzzle, UserRound, LockKeyhole, KeyRound, Bell, Megaphone, SlidersHorizontal } from "lucide-react";
import i18n from "./lib/i18n";
import { profileUrl, tenantPickerUrl, tenantSettingsUrl, workspaceUrl } from "./lib/navigation";
import { ContextSwitcher } from "./context-switcher";
import logoHorizontal from "./assets/logo-horizontal.svg";
import logoInvertido from "./assets/logo-invertido.svg";

export function Brand({ inverted = false }: { inverted?: boolean }) {
  const { t } = useTranslation();
  return <div className="brand">
    <img className="brand-logo" src={inverted ? logoInvertido : logoHorizontal} alt="" />
    <span className="sr-only">Flenoq. {t("tagline")}</span>
  </div>;
}
export function Language() {
  const { t } = useTranslation();
  return <label className="language"><Globe size={16} aria-hidden="true" /><span className="sr-only">{t("language")}</span>
    <Select value={i18n.language.startsWith("es") ? "es" : "en"} onValueChange={v => void i18n.changeLanguage(v)}>
      <option value="es">Español</option><option value="en">English</option>
    </Select></label>;
}
export function AuthFrame({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return <div className="auth-page">
    <aside className="auth-brand">
      <div>
        <Brand inverted />
        <p>{t("authLead")}</p>
      </div>
      <small>{t("tagline")}</small>
    </aside>
    <div className="auth-main">
      <header className="auth-header"><Language /></header>
      {children}
    </div>
  </div>;
}
export type ShellPage = "overview" | "members" | "mcp" | "profile" | "security" | "oauth" | "home" | "messages" | "notifications" | "templates" | "blocks" | "smtp" | "contacts" | "segments" | "events" | "delivery" | "campaigns" | "operations" | "advanced" | "resources" | "metrics" | "webhooks" | "automations" | "analytics";
type NavItem = { page: ShellPage; label: string; href: string; icon: typeof Mail };
type NavGroup = { id: string; title: string; icon: typeof Mail; items: NavItem[] };
export function AppShell({ active, tenant, tenantName, workspace, workspaceName, canManageMembers, canSwitchTenant, account, children }: {
  active: ShellPage; tenant?: string; tenantName?: string; workspace?: string; workspaceName?: string; canManageMembers?: boolean; canSwitchTenant?: boolean;
  account?: ReactNode; children: ReactNode;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const profileActive = active === "profile" || active === "security" || active === "oauth" || active === "mcp";
  const tenantLinks: NavItem[] = [
    { page: "overview", label: t("workspaces"), href: tenantSettingsUrl(tenant || ""), icon: Layers3 },
    ...(canManageMembers ? [{ page: "members" as const, label: t("members"), href: tenantSettingsUrl(tenant || "", true), icon: Users }] : []),
  ];
  const profileLinks: NavItem[] = [
    { page: "profile", label: t("profilePersonal"), href: profileUrl("profile"), icon: UserRound },
    { page: "security", label: t("profileSecurity"), href: profileUrl("security"), icon: LockKeyhole },
    { page: "oauth", label: t("profileOauth"), href: profileUrl("oauth"), icon: KeyRound },
  ];
  const workspaceLinks: NavItem[] = workspace ? [
    { page: "home", label: t("home"), href: workspaceUrl(tenant || "", workspace, "home"), icon: House },
  ] : [];
  const workspaceGroups: NavGroup[] = workspace ? [
    { id: "marketing", title: t("navMarketing"), icon: Megaphone, items: [
      { page: "campaigns", label: t("campaigns"), href: workspaceUrl(tenant || "", workspace, "campaigns"), icon: Mail },
      { page: "contacts", label: t("contacts"), href: workspaceUrl(tenant || "", workspace, "contacts"), icon: Users },
      { page: "segments", label: t("segments"), href: workspaceUrl(tenant || "", workspace, "segments"), icon: ListFilter },
      { page: "events", label: t("events"), href: workspaceUrl(tenant || "", workspace, "events"), icon: Activity },
    ] },
    { id: "notifications", title: t("navNotifications"), icon: Bell, items: [
      { page: "notifications", label: t("transactional"), href: workspaceUrl(tenant || "", workspace, "notifications"), icon: Bell },
      { page: "messages", label: t("messages"), href: workspaceUrl(tenant || "", workspace, "messages"), icon: Send },
    ] },
    { id: "content", title: t("navContent"), icon: FileText, items: [
      { page: "templates", label: t("templates"), href: workspaceUrl(tenant || "", workspace, "templates"), icon: FileText },
      { page: "blocks", label: t("blocks"), href: workspaceUrl(tenant || "", workspace, "blocks"), icon: Puzzle },
      { page: "resources", label: t("resources"), href: workspaceUrl(tenant || "", workspace, "resources"), icon: Boxes },
    ] },
    { id: "insights", title: t("navInsights"), icon: ChartLine, items: [
      { page: "analytics", label: t("analytics"), href: workspaceUrl(tenant || "", workspace, "analytics"), icon: ChartLine },
      { page: "delivery", label: t("delivery"), href: workspaceUrl(tenant || "", workspace, "delivery"), icon: ShieldCheck },
    ] },
    { id: "journeys", title: t("navJourneys"), icon: Workflow, items: [
      { page: "automations", label: t("automations"), href: workspaceUrl(tenant || "", workspace, "automations"), icon: Workflow },
      { page: "webhooks", label: t("webhooks"), href: workspaceUrl(tenant || "", workspace, "webhooks"), icon: Webhook },
    ] },
    { id: "settings", title: t("navSettings"), icon: Server, items: [
      { page: "smtp", label: t("smtp"), href: workspaceUrl(tenant || "", workspace, "smtp"), icon: Server },
      { page: "operations", label: t("operations"), href: workspaceUrl(tenant || "", workspace, "operations"), icon: ClipboardList },
      { page: "advanced", label: t("advanced"), href: workspaceUrl(tenant || "", workspace, "advanced"), icon: SlidersHorizontal },
    ] },
  ] : [];
  useEffect(() => {
    const current = workspaceGroups.find(group => group.items.some(item => item.page === active));
    if (current) setOpenGroups(state => state[current.id] ? state : { ...state, [current.id]: true });
  }, [active, workspace]);
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);
  const renderLink = ({ page, label, href, icon: Icon }: NavItem) =>
    <Link key={page} className="shell-link" aria-current={active === page ? "page" : undefined} to={href}>
      <Icon size={16} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span>
    </Link>;
  const brandHref = profileActive ? tenantPickerUrl() : workspace && tenant ? workspaceUrl(tenant, workspace, "home") : tenant ? tenantSettingsUrl(tenant) : "/";
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">{t("skipContent")}</a>
    <aside className="shell-sidebar">
      <Link to={brandHref} className="brand-link" aria-label="Flenoq"><Brand /></Link>
      {tenant && <div className="sidebar-switcher"><ContextSwitcher tenant={tenant} tenantName={tenantName} workspace={workspace} workspaceName={workspaceName} canSwitchTenant={canSwitchTenant} /></div>}
      <button type="button" className="mobile-menu-toggle" aria-label={t("navigation")}
        aria-expanded={menuOpen} aria-controls="shell-navigation" onClick={() => setMenuOpen(v => !v)}>
        {menuOpen ? <X size={20} /> : <Menu size={20} />}
      </button>
      <nav id="shell-navigation" aria-label={t("navigation")} className="shell-nav" data-open={menuOpen}>
        {profileActive ? <div className="shell-group">
          <div className="shell-group-title">{t("profile")}</div>
          {profileLinks.map(renderLink)}
          {renderLink({ page: "overview", label: t("backToConsole"), href: tenantPickerUrl(), icon: Layers3 })}
        </div> : workspace ? <>
          <div className="shell-group">{workspaceLinks.map(renderLink)}</div>
          {workspaceGroups.map(group => {
            const expanded = !!openGroups[group.id] || group.items.some(item => item.page === active);
            const Icon = group.icon;
            return <div className="shell-group" key={group.id}>
              <button type="button" className="shell-group-toggle" aria-expanded={expanded} aria-controls={"nav-" + group.id}
                onClick={() => setOpenGroups(state => ({ ...state, [group.id]: !expanded }))}>
                <Icon size={16} strokeWidth={1.8} aria-hidden="true" /><span>{group.title}</span><ChevronDown size={16} aria-hidden="true" />
              </button>
              {expanded && <div className="shell-subnav" id={"nav-" + group.id}>{group.items.map(renderLink)}</div>}
            </div>;
          })}
        </> : tenant ? <div className="shell-group">
          <div className="shell-group-title">{t("tenantSettings")}</div>
          {tenantLinks.map(renderLink)}
        </div> : <div className="shell-group">
          {renderLink({ page: "overview", label: t("selectWorkspace"), href: tenantPickerUrl(), icon: Layers3 })}
        </div>}
      </nav>
      <div className="shell-account">{account}</div>
    </aside>
    <div className="shell-main">
      <main id="main-content" className="shell-content">{children}</main>
    </div>
  </div>;
}
