import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { api } from "./lib/api";
import { templateEditorUrl } from "./lib/navigation";
import { Button } from "./components/ui/button";

type Template = { id: string; name: string; version_id: string; version: number };

export function TemplatesConsole({ base, tenant, workspace }: { base: string; tenant: string; workspace: string }) {
  const { t } = useTranslation();
  const [items, setItems] = useState<Template[]>([]);
  const [cursor, setCursor] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true; setLoading(true);
    api<{ items: Template[]; next_cursor: string }>(base + "/templates").then(data => {
      if (live) { setItems(data.items); setCursor(data.next_cursor); }
    }).catch(() => { if (live) setError(t("error")); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [base, t]);
  async function more() {
    const data = await api<{ items: Template[]; next_cursor: string }>(base + "/templates?cursor=" + encodeURIComponent(cursor));
    setItems(current => [...current, ...data.items]); setCursor(data.next_cursor);
  }
  return <section className="workspace-section">
    <div className="workspace-heading">
      <Button asChild><Link to={templateEditorUrl(tenant, workspace)}>{t("editorNewTemplate")}</Link></Button></div>
    {error && <p role="alert" className="error">{error}</p>}
    {loading ? <p>{t("loading")}</p> : !items.length ? <p>{t("editorEmpty")}</p> :
      <div className="workspace-list">{items.map(item => <div className="workspace-row" key={item.id}>
        <div><strong>{item.name}</strong><small>v{item.version}</small></div>
        <Button variant="outline" asChild><Link to={templateEditorUrl(tenant, workspace, item.id)}>{t("edit")}</Link></Button>
      </div>)}</div>}
    {cursor && <Button variant="outline" onClick={() => void more()}>{t("messageMore")}</Button>}
  </section>;
}
