import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { api } from "./lib/api";
import { blockEditorUrl } from "./lib/navigation";
import { Button } from "./components/ui/button";

type Block = { key: string; version: number; mjml?: string; created_at: string };

export function BlockConsole({ base, tenant, workspace }: { base: string; tenant: string; workspace: string }) {
  const { t } = useTranslation();
  const [items, setItems] = useState<Block[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true; setLoading(true);
    api<Block[]>(base + "/blocks").then(data => { if (live) setItems(data); })
      .catch(() => { if (live) setError(t("error")); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [base, t]);
  return <section className="workspace-section">
    <div className="workspace-heading"><h1>{t("blocks")}</h1>
      <Button asChild><Link to={blockEditorUrl(tenant, workspace)}>{t("editorNewBlock")}</Link></Button></div>
    <p>{t("blocksDesc")}</p>
    {error && <p role="alert" className="error">{error}</p>}
    {loading ? <p>{t("loading")}</p> : !items.length ? <p>{t("editorEmpty")}</p> :
      <div className="workspace-list">{items.map(block =>
        <div className="workspace-row" key={block.key}>
          <div><strong>{block.key}</strong><small>v{block.version}</small></div>
          <Button variant="outline" asChild><Link to={blockEditorUrl(tenant, workspace, block.key)}>{t("edit")}</Link></Button>
        </div>)}</div>}
  </section>;
}
