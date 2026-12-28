import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { api, type Tenant, type Workspace } from "./lib/api";
import { AppShell } from "./app-shell";
import { ContactsConsole } from "./contacts-console";
import { BlockConsole } from "./block-console";
import { NotificationConsole } from "./notification-console";
import { MessagesConsole } from "./messages-console";
import { CampaignConsole } from "./campaign-console";
import { DeliveryConsole } from "./delivery-console";
import { OperationsConsole } from "./operations-console";
import { ProviderConsole } from "./provider-console";
import { AdvancedConsole } from "./advanced-console";
import { ResourcesConsole } from "./resources-console";
import { WebhooksConsole } from "./webhooks-console";
import { AutomationsConsole } from "./automations-console";
import { WebAnalyticsConsole } from "./web-analytics-console";
import { HomeConsole } from "./home-console";
import { TemplatesConsole } from "./templates-console";
import { TemplateEditor } from "./editor/template-editor";
import { BlockEditor } from "./editor/block-editor";
import { canonicalWorkspacePath, currentWorkspaceView, editorFromPath, tenantFromPath, workspaceFromPath } from "./lib/navigation";
import { SegmentConsole, EventConsole } from "./segment-console";
import { AccountMenu } from "./account-menu";

const labels = {
  es: {
    back: "Volver al resumen", messages: "Mensajes", templates: "Plantillas", smtp: "SMTP",
    send: "Enviar mensaje", recipient: "Destinatario", subject: "Asunto", html: "HTML", sourceFormat: "Formato de plantilla",
    history: "Historial", refresh: "Actualizar", noMessages: "No hay mensajes todavía.",
    more: "Cargar más", accepted: "Mensaje registrado", sendHint: "La aceptación no confirma la entrega.",
    name: "Nombre", create: "Nueva plantilla", edit: "Editar", save: "Guardar versión",
    noTemplates: "No hay plantillas.", version: "Versión", cancel: "Cancelar",
    host: "Servidor", port: "Puerto", username: "Usuario", from: "Remitente",
    password: "Contraseña SMTP", passwordHint: "Vuelve a introducirla al guardar si usas autenticación.",
    tls: "Seguridad TLS", rate: "Máximo por segundo", configure: "Guardar configuración",
    test: "Probar conexión", connected: "Conexión verificada.", configured: "Configurado",
    notConfigured: "Sin configurar", saved: "Guardado.", denied: "No tienes permiso para esta operación.",
    error: "No se pudo completar la operación. Comprueba los datos e inténtalo de nuevo.",
    loading: "Cargando…", queued: "En cola", processing: "Procesando", failed: "Fallido",
    unknown: "Resultado desconocido", held: "Retenido", discarded: "Descartado", acceptedStatus: "Aceptado por SMTP",
    workspace: "Workspace no disponible", retryHint: "Si falla la respuesta, reintentar sin cambiar los datos conserva la clave de idempotencia.",
    id: "ID del mensaje", date: "Fecha", state: "Estado", all: "Todos los estados", retry: "Reintentar",
    latest: "Últimas versiones", configuration: "Configuración del proveedor",
  },
  en: {
    back: "Back to overview", messages: "Messages", templates: "Templates", smtp: "SMTP",
    send: "Send message", recipient: "Recipient", subject: "Subject", html: "HTML", sourceFormat: "Template format",
    history: "History", refresh: "Refresh", noMessages: "No messages yet.",
    more: "Load more", accepted: "Message recorded", sendHint: "Acceptance does not confirm delivery.",
    name: "Name", create: "New template", edit: "Edit", save: "Save version",
    noTemplates: "No templates yet.", version: "Version", cancel: "Cancel",
    host: "Server", port: "Port", username: "Username", from: "Sender",
    password: "SMTP password", passwordHint: "Enter it again when saving if authentication is used.",
    tls: "TLS security", rate: "Maximum per second", configure: "Save configuration",
    test: "Test connection", connected: "Connection verified.", configured: "Configured",
    notConfigured: "Not configured", saved: "Saved.", denied: "You do not have permission for this operation.",
    error: "The operation failed. Check the data and try again.",
    loading: "Loading…", queued: "Queued", processing: "Processing", failed: "Failed",
    unknown: "Unknown outcome", held: "Held", discarded: "Discarded", acceptedStatus: "Accepted by SMTP",
    workspace: "Workspace unavailable", retryHint: "If the response fails, retrying unchanged data preserves the idempotency key.",
    id: "Message ID", date: "Date", state: "Status", all: "All statuses", retry: "Retry",
    latest: "Latest versions", configuration: "Provider configuration",
  },
};
function useLabels() {
  const { i18n } = useTranslation();
  return labels[i18n.language.startsWith("es") ? "es" : "en"];
}
type Labels = typeof labels.es;
function message(err: unknown, l: Labels) {
  return err instanceof Error && err.message === "403" ? l.denied : l.error;
}
function Notice({ error, status }: { error: string; status?: string }) {
  return <>{error && <p role="alert" className="error">{error}</p>}{status && <p role="status" className="notice">{status}</p>}</>;
}
export function WorkspaceConsole({ local, oidc, canSwitchTenant, email }: { local: boolean; oidc: boolean; canSwitchTenant?: boolean; email?: string }) {
  const l = useLabels();
  const { t } = useTranslation();
  const location = useLocation();
  const tenant = tenantFromPath(location.pathname), workspace = workspaceFromPath(location.pathname);
  const [name, setName] = useState("");
  const [tenantName, setTenantName] = useState("");
  const [error, setError] = useState("");
  const [canManageMembers, setCanManageMembers] = useState(false);
  const [switchTenant, setSwitchTenant] = useState(!!canSwitchTenant);
  const tab = currentWorkspaceView(location.pathname);
  const editor = editorFromPath(location.pathname);
  const canonical = canonicalWorkspacePath(location.pathname, tenant, workspace);
  useEffect(() => {
    let live = true;
    if (!tenant || !workspace) { setError(l.workspace); return; }
    api<Workspace[]>("/v1/tenants/" + encodeURIComponent(tenant) + "/workspaces").then(list => {
      const found = list.find(w => w.id === workspace && w.state === "active");
      if (live) { if (found) setName(found.name); else setError(l.workspace); }
    }).catch(err => { if (live) setError(message(err, l)); });
    api<Tenant[]>("/v1/tenants").then(list => {
      if (!live) return;
      setCanManageMembers(list.some(x => x.id === tenant && x.role === "owner"));
      setTenantName(list.find(x => x.id === tenant)?.name || "");
      setSwitchTenant(list.length > 1);
    }).catch(() => {});
    return () => { live = false; };
  }, [tenant, workspace, l]);
  const base = "/v1/tenants/" + encodeURIComponent(tenant) + "/workspaces/" + encodeURIComponent(workspace);
  if (tenant && workspace && location.pathname !== canonical) return <Navigate to={canonical} replace />;
  return <AppShell active={tab} tenant={tenant} tenantName={tenantName} workspace={workspace} workspaceName={name} canManageMembers={canManageMembers} canSwitchTenant={switchTenant}
    account={<AccountMenu canSwitchTenant={switchTenant} email={email} tenant={tenant} />}>
    {error ? <Notice error={error} /> : !name ? <p>{l.loading}</p> : <>
      {!editor && tab !== "home" && tab !== "webhooks" && tab !== "automations" && tab !== "analytics" && tab !== "campaigns" && tab !== "smtp" && tab !== "advanced" && tab !== "contacts" && tab !== "segments" && tab !== "events" && tab !== "delivery" && tab !== "operations" && tab !== "resources" && tab !== "metrics" && tab !== "blocks" && tab !== "notifications" && tab !== "messages" && <div className="page-heading"><div><h1>{l[tab]}</h1><p>{t(tab + "Desc")}</p></div></div>}
      {editor?.view === "templates" ? <TemplateEditor base={base} tenant={tenant} workspace={workspace} templateId={editor.id} /> : editor?.view === "blocks" ? <BlockEditor base={base} tenant={tenant} workspace={workspace} blockId={editor.id} /> : tab === "home" || tab === "metrics" ? <HomeConsole base={base} tenant={tenant} workspace={workspace}/> : tab === "webhooks" ? <WebhooksConsole base={base}/> : tab === "automations" ? <AutomationsConsole base={base}/> : tab === "analytics" ? <WebAnalyticsConsole base={base}/> : tab === "operations" ? <OperationsConsole base={base} tenant={tenant}/> : tab === "advanced" ? <AdvancedConsole base={base}/> : tab === "resources" ? <ResourcesConsole base={base}/> : tab === "campaigns" ? <CampaignConsole base={base}/> : tab === "delivery" ? <DeliveryConsole base={base}/> : tab === "segments" ? <SegmentConsole base={base} /> : tab === "events" ? <EventConsole base={base} /> : tab === "contacts" ? <ContactsConsole base={base} /> : tab === "messages" ? <MessagesConsole base={base} tenant={tenant} workspace={workspace} /> : tab === "templates" ? <TemplatesConsole base={base} tenant={tenant} workspace={workspace} /> : tab === "notifications" ? <NotificationConsole base={base} tenant={tenant} workspace={workspace} /> : tab === "blocks" ? <BlockConsole base={base} tenant={tenant} workspace={workspace} /> : <ProviderConsole base={base} />}
    </>}
  </AppShell>;
}
