import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { Code2, Redo2, Undo2 } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { templateEditorUrl, workspaceUrl } from "../lib/navigation";
import { safePreview } from "../lib/safe-preview";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { EmailEditor } from "./email-editor";
import { extractVariables, findBody, parseMjml, serializeMjml, starterTemplate, updateNode, type EmailNode } from "./mjml";
import { SourcePane } from "./source-pane";

type Detail = { id: string; name: string; version_id: string; version: number; subject: string; html: string; source_format?: string; mjml?: string };
type SavedBlock = { key: string; version: number };

export function TemplateEditor({ base, tenant, workspace, templateId }: { base: string; tenant: string; workspace: string; templateId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const creating = templateId === "new";
  const [name, setName] = useState("");
  const [subject, setSubject] = useState("Hola {{.Name}}");
  const [root, setRoot] = useState<EmailNode>(() => starterTemplate());
  const [source, setSource] = useState(() => serializeMjml(starterTemplate()));
  const [mode, setMode] = useState<"visual" | "code">("visual");
  const [htmlMode, setHtmlMode] = useState(false);
  const [html, setHtml] = useState("");
  const [selected, setSelected] = useState("");
  const [history, setHistory] = useState<EmailNode[]>([]);
  const [future, setFuture] = useState<EmailNode[]>([]);
  const [blocks, setBlocks] = useState<SavedBlock[]>([]);
  const [variables, setVariables] = useState<Record<string, string>>({ Name: "Ada" });
  const [preview, setPreview] = useState<{ html: string; subject: string } | null>(null);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [compiling, setCompiling] = useState(false);
  const [status, setStatus] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    api<SavedBlock[]>(base + "/blocks").then(setBlocks).catch(() => setBlocks([]));
  }, [base]);
  useEffect(() => {
    if (creating) { setSelected(findBody(root).id); return; }
    let live = true;
    api<Detail>(base + "/templates/" + templateId).then(detail => {
      if (!live) return;
      setName(detail.name); setSubject(detail.subject);
      if (detail.source_format !== "mjml") { setHtmlMode(true); setHtml(detail.html); return; }
      const parsed = parseMjml(detail.mjml || "");
      setSource(detail.mjml || "");
      if (!parsed.ok) { setMode("code"); setLoadError(t("editorUnsupported")); return; }
      setRoot(parsed.root); setSelected(findBody(parsed.root).id);
    }).catch(() => { if (live) setLoadError(t("error")); });
    return () => { live = false; };
  }, [base, creating, templateId, t]);

  const mjml = htmlMode ? "" : mode === "visual" ? serializeMjml(root) : source;
  const names = useMemo(() => extractVariables(mjml + " " + subject), [mjml, subject]);
  useEffect(() => {
    setVariables(current => {
      const next = { ...current };
      for (const name of names) if (next[name] === undefined) next[name] = name === "Name" ? "Ada" : "";
      return next;
    });
  }, [names.join("|")]);

  useEffect(() => {
    if (htmlMode) return;
    const handle = window.setTimeout(() => {
      const filled = Object.fromEntries(Object.entries(variables).filter(([, value]) => value !== ""));
      setCompiling(true);
      api<{ html: string; subject: string }>(base + "/templates/compile", "POST", {
        kind: "template", subject, mjml, variables: Object.keys(filled).length ? filled : undefined,
      }).then(result => { setPreview(result); setErrors([]); }).catch(err => {
        setPreview(null);
        setErrors(err instanceof ApiError && err.details.length ? err.details : [t("editorCompileError")]);
      }).finally(() => setCompiling(false));
    }, 400);
    return () => window.clearTimeout(handle);
  }, [base, htmlMode, mjml, subject, t, JSON.stringify(variables)]);

  function commit(next: EmailNode) {
    setHistory(items => [...items.slice(-40), root]);
    setFuture([]);
    setRoot(next);
    setSource(serializeMjml(next));
  }
  function undo() {
    const previous = history.at(-1); if (!previous) return;
    setFuture(items => [root, ...items]); setHistory(items => items.slice(0, -1)); setRoot(previous); setSource(serializeMjml(previous));
  }
  function redo() {
    const next = future[0]; if (!next) return;
    setHistory(items => [...items, root]); setFuture(items => items.slice(1)); setRoot(next); setSource(serializeMjml(next));
  }
  async function save() {
    setBusy(true); setStatus(""); setLoadError("");
    try {
      const body = htmlMode ? { name, subject, html } : { name, subject, mjml: mode === "visual" ? serializeMjml(root) : source };
      const saved = await api<{ id: string }>(base + "/templates" + (creating ? "" : "/" + templateId), creating ? "POST" : "PUT", body);
      setStatus(t("editorSaved"));
      if (creating) navigate(templateEditorUrl(tenant, workspace, saved.id), { replace: true });
    } catch { setLoadError(t("error")); }
    finally { setBusy(false); }
  }
  function applyCode() {
    const parsed = parseMjml(source);
    if (!parsed.ok) { setLoadError(t("editorUnsupported")); return; }
    commit(parsed.root); setMode("visual"); setLoadError("");
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key === "z" && mode === "visual" && !htmlMode) { event.preventDefault(); event.shiftKey ? redo() : undo(); }
      if (event.key === "s") { event.preventDefault(); if (name && subject && !busy) void save(); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const previewText = root.children.find(child => child.type === "mj-head")?.children.find(child => child.type === "mj-preview");
  const previewPane = !htmlMode && <section className="email-editor-preview">
    <div className="email-editor-preview-bar">
      <strong>{t("editorPreview")}</strong>
      {compiling && <span className="email-editor-muted">{t("editorCompiling")}</span>}
      <span className="email-editor-preview-spacer" />
      <Button type="button" size="sm" variant={viewport === "desktop" ? "default" : "outline"} onClick={() => setViewport("desktop")}>{t("editorDesktop")}</Button>
      <Button type="button" size="sm" variant={viewport === "mobile" ? "default" : "outline"} onClick={() => setViewport("mobile")}>{t("editorMobile")}</Button>
    </div>
    {names.length > 0 && <div className="email-editor-vars">{names.map(item => <label key={item}>{item}<Input className="h-8" value={variables[item] || ""} onChange={e => setVariables(current => ({ ...current, [item]: e.target.value }))} /></label>)}</div>}
    {errors.length > 0 && <ul className="error">{errors.map(item => <li key={item}>{item}</li>)}</ul>}
    {preview && <iframe title={t("editorPreview")} sandbox="" className={viewport === "mobile" ? "is-mobile" : ""} srcDoc={safePreview(preview.html)} />}
  </section>;

  return <div className="email-editor">
    <header className="email-editor-bar">
      <div className="email-editor-bar-top">
        <div className="email-editor-title">
          <Link to={workspaceUrl(tenant, workspace, "templates")}>{t("editorBack")}</Link>
          <h1>{creating ? t("editorNewTemplate") : name || t("templates")}</h1>
        </div>
        <div className="email-editor-actions">
          {!htmlMode && <>
            <Button type="button" variant="outline" size="icon" aria-label={t("editorUndo")} onClick={undo} disabled={!history.length}><Undo2 size={16} /></Button>
            <Button type="button" variant="outline" size="icon" aria-label={t("editorRedo")} onClick={redo} disabled={!future.length}><Redo2 size={16} /></Button>
            <div className="email-editor-modes" role="group" aria-label={t("editor")}>
              <Button type="button" size="sm" variant={mode === "visual" ? "default" : "ghost"} onClick={() => mode === "code" ? applyCode() : setMode("visual")}>{t("editorVisual")}</Button>
              <Button type="button" size="sm" variant={mode === "code" ? "default" : "ghost"} onClick={() => { setSource(serializeMjml(root)); setMode("code"); }}><Code2 size={14} />{t("editorCode")}</Button>
            </div>
          </>}
          <Button type="button" onClick={() => void save()} disabled={busy || !name || !subject}>{t("editorSave")}</Button>
        </div>
      </div>
      <div className="email-editor-meta">
        <label>{t("editorName")}<Input className="h-8" value={name} onChange={e => setName(e.target.value)} /></label>
        <label>{t("editorSubject")}<Input className="h-8" value={subject} onChange={e => setSubject(e.target.value)} /></label>
        {!htmlMode && previewText && <label>{t("editorPreviewText")}<Input className="h-8" value={previewText.text} onChange={e => commit(updateNode(root, previewText.id, { text: e.target.value }))} /></label>}
      </div>
    </header>
    {loadError && <p role="alert" className="error email-editor-banner">{loadError}</p>}
    {status && <p role="status" className="notice email-editor-banner">{status}</p>}
    {htmlMode ? <section className="email-editor-html"><p>{t("editorHtmlHint")}</p><SourcePane language="html" value={html} onChange={setHtml} /></section>
      : mode === "code" ? <div className="email-editor-code">
        <SourcePane language="xml" value={source} onChange={setSource} />
        {previewPane}
      </div>
        : <EmailEditor root={root} selected={selected} blocks={blocks} preview={previewPane} onSelect={setSelected} onChange={commit} />}
  </div>;
}
