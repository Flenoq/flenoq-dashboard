import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Code2, Redo2, Undo2 } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { blockEditorUrl, workspaceUrl } from "../lib/navigation";
import { safePreview } from "../lib/safe-preview";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { EmailEditor } from "./email-editor";
import { findBody, parseMjml, serializeMjml, starterBlock, type EmailNode } from "./mjml";
import { SourcePane } from "./source-pane";

type Block = { key: string; version: number; mjml?: string };

export function BlockEditor({ base, tenant, workspace, blockId }: { base: string; tenant: string; workspace: string; blockId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const creating = blockId === "new";
  const [key, setKey] = useState(creating ? "" : blockId);
  const [root, setRoot] = useState<EmailNode>(() => starterBlock());
  const [source, setSource] = useState(() => serializeMjml(starterBlock(), true));
  const [mode, setMode] = useState<"visual" | "code">("visual");
  const [selected, setSelected] = useState("");
  const [history, setHistory] = useState<EmailNode[]>([]);
  const [future, setFuture] = useState<EmailNode[]>([]);
  const [preview, setPreview] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [status, setStatus] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (creating) { setSelected(findBody(root).id); return; }
    let live = true;
    api<Block>(base + "/blocks/" + encodeURIComponent(blockId)).then(detail => {
      if (!live) return;
      setKey(detail.key);
      const parsed = parseMjml(detail.mjml || "", true);
      setSource(detail.mjml || "");
      if (!parsed.ok) { setMode("code"); setLoadError(t("editorUnsupported")); return; }
      setRoot(parsed.root); setSelected(findBody(parsed.root).id);
    }).catch(() => { if (live) setLoadError(t("error")); });
    return () => { live = false; };
  }, [base, blockId, creating, t]);

  const mjml = mode === "visual" ? serializeMjml(root, true) : source;
  useEffect(() => {
    const handle = window.setTimeout(() => {
      setCompiling(true);
      api<{ html: string }>(base + "/templates/compile", "POST", { kind: "block", mjml }).then(result => {
        setPreview(result.html); setErrors([]);
      }).catch(err => {
        setPreview("");
        setErrors(err instanceof ApiError && err.details.length ? err.details : [t("editorCompileError")]);
      }).finally(() => setCompiling(false));
    }, 400);
    return () => window.clearTimeout(handle);
  }, [base, mjml, t]);

  function commit(next: EmailNode) {
    setHistory(items => [...items.slice(-40), root]); setFuture([]); setRoot(next); setSource(serializeMjml(next, true));
  }
  function undo() {
    const previous = history.at(-1); if (!previous) return;
    setFuture(items => [root, ...items]); setHistory(items => items.slice(0, -1)); setRoot(previous); setSource(serializeMjml(previous, true));
  }
  function redo() {
    const next = future[0]; if (!next) return;
    setHistory(items => [...items, root]); setFuture(items => items.slice(1)); setRoot(next); setSource(serializeMjml(next, true));
  }
  async function save() {
    setBusy(true); setLoadError(""); setStatus("");
    try {
      await api(base + "/blocks/" + encodeURIComponent(key), "PUT", { mjml });
      setStatus(t("editorSaved"));
      if (creating) navigate(blockEditorUrl(tenant, workspace, key), { replace: true });
    } catch { setLoadError(t("error")); }
    finally { setBusy(false); }
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key === "z" && mode === "visual") { event.preventDefault(); event.shiftKey ? redo() : undo(); }
      if (event.key === "s") { event.preventDefault(); if (key && !busy) void save(); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const previewPane = <section className="email-editor-preview">
    <div className="email-editor-preview-bar">
      <strong>{t("editorPreview")}</strong>
      {compiling && <span className="email-editor-muted">{t("editorCompiling")}</span>}
    </div>
    {errors.length > 0 && <ul className="error">{errors.map(item => <li key={item}>{item}</li>)}</ul>}
    {preview && <iframe title={t("editorPreview")} sandbox="" srcDoc={safePreview(preview)} />}
  </section>;

  return <div className="email-editor">
    <header className="email-editor-bar">
      <div className="email-editor-bar-top">
        <div className="email-editor-title">
          <Link to={workspaceUrl(tenant, workspace, "blocks")}>{t("editorBack")}</Link>
          <h1>{creating ? t("editorNewBlock") : key}</h1>
        </div>
        <div className="email-editor-actions">
          <Button type="button" variant="outline" size="icon" aria-label={t("editorUndo")} disabled={!history.length} onClick={undo}><Undo2 size={16} /></Button>
          <Button type="button" variant="outline" size="icon" aria-label={t("editorRedo")} disabled={!future.length} onClick={redo}><Redo2 size={16} /></Button>
          <div className="email-editor-modes" role="group" aria-label={t("editor")}>
            <Button type="button" size="sm" variant={mode === "visual" ? "default" : "ghost"} onClick={() => { const parsed = parseMjml(source, true); if (!parsed.ok) { setLoadError(t("editorUnsupported")); return; } commit(parsed.root); setMode("visual"); }}>{t("editorVisual")}</Button>
            <Button type="button" size="sm" variant={mode === "code" ? "default" : "ghost"} onClick={() => { setSource(serializeMjml(root, true)); setMode("code"); }}><Code2 size={14} />{t("editorCode")}</Button>
          </div>
          <Button type="button" disabled={busy || !key} onClick={() => void save()}>{t("editorSave")}</Button>
        </div>
      </div>
      <div className="email-editor-meta email-editor-meta-block">
        <label>{t("editorKey")}<Input className="h-8" value={key} readOnly={!creating} pattern="[a-z][a-z0-9_-]{0,63}" onChange={e => setKey(e.target.value)} /></label>
      </div>
    </header>
    {loadError && <p role="alert" className="error email-editor-banner">{loadError}</p>}
    {status && <p role="status" className="notice email-editor-banner">{status}</p>}
    {mode === "code" ? <div className="email-editor-code">
      <SourcePane language="xml" value={source} onChange={setSource} />
      {previewPane}
    </div> : <EmailEditor root={root} selected={selected} fragment blocks={[]} preview={previewPane} onSelect={setSelected} onChange={commit} />}
  </div>;
}
