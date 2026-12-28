import { useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowDown, ArrowUp, Columns2, Copy, Group, Image, Minus, MousePointerClick,
  MoveVertical, Puzzle, Rows3, Trash2, Type,
} from "lucide-react";
import { Input } from "../components/ui/input";
import { Textarea } from "../components/ui/textarea";
import {
  createPaletteNode, duplicateNode, findBody, findNode, insertNode, labelFor, moveNode,
  relocateNode, removeNode, updateNode, type DropPlace, type EmailNode, type PaletteKind,
} from "./mjml";

type SavedBlock = { key: string; version: number };
type DragPayload = { kind: "palette"; palette: PaletteKind; block?: SavedBlock } | { kind: "node"; id: string };

const PALETTE: { kind: PaletteKind; label: string; group: "layout" | "content"; icon: typeof Type }[] = [
  { kind: "section", label: "editorSection", group: "layout", icon: Rows3 },
  { kind: "columns", label: "editorColumns", group: "layout", icon: Columns2 },
  { kind: "wrapper", label: "editorWrapper", group: "layout", icon: Group },
  { kind: "text", label: "editorText", group: "content", icon: Type },
  { kind: "button", label: "editorButton", group: "content", icon: MousePointerClick },
  { kind: "image", label: "editorImage", group: "content", icon: Image },
  { kind: "divider", label: "editorDivider", group: "content", icon: Minus },
  { kind: "spacer", label: "editorSpacer", group: "content", icon: MoveVertical },
];
const CONTENT = new Set(["mj-text", "mj-button", "mj-image", "mj-divider", "mj-spacer", "mj-raw", "flenoq-block"]);

function payloadOf(event: DragEvent): DragPayload | null {
  try {
    const raw = event.dataTransfer.getData("application/x-flenoq-block") || event.dataTransfer.getData("text/plain");
    return JSON.parse(raw) as DragPayload;
  } catch { return null; }
}

function insertPlace(node: EmailNode | null): DropPlace {
  if (!node || node.type === "mj-body" || node.type === "mjml") return "inside";
  return CONTENT.has(node.type) ? "after" : "inside";
}

function lastColumn(node: EmailNode): EmailNode | null {
  if (node.type === "mj-column") return node;
  for (let i = node.children.length - 1; i >= 0; i -= 1) {
    const found = lastColumn(node.children[i]);
    if (found) return found;
  }
  return null;
}

function nodeStyle(node: EmailNode): CSSProperties {
  const style: CSSProperties = {};
  if (node.attrs["background-color"] && node.type !== "mj-button") style.background = node.attrs["background-color"];
  if (node.attrs.padding && (node.type === "mj-section" || node.type === "mj-column" || node.type === "mj-wrapper" || node.type === "mj-body")) style.padding = node.attrs.padding;
  if (node.type === "mj-text") {
    if (node.attrs.color) style.color = node.attrs.color;
    if (node.attrs["font-size"]) style.fontSize = node.attrs["font-size"];
    if (node.attrs["font-weight"]) style.fontWeight = node.attrs["font-weight"] as CSSProperties["fontWeight"];
    if (node.attrs.align) style.textAlign = node.attrs.align as CSSProperties["textAlign"];
    if (node.attrs["line-height"]) style.lineHeight = node.attrs["line-height"];
  }
  return style;
}

export function EmailEditor({
  root, selected, fragment, blocks, preview, onSelect, onChange,
}: {
  root: EmailNode; selected: string; fragment?: boolean; blocks: SavedBlock[];
  preview?: ReactNode; onSelect: (id: string) => void; onChange: (next: EmailNode) => void;
}) {
  const { t } = useTranslation();
  const current = findNode(root, selected);
  const body = findBody(root);
  const [dropTarget, setDropTarget] = useState<{ id: string; place: DropPlace } | null>(null);
  const [dragging, setDragging] = useState(false);

  function applyDrop(targetId: string, payload: DragPayload, place: DropPlace) {
    if (payload.kind === "node") onChange(relocateNode(root, payload.id, targetId, place));
    else {
      const incoming = createPaletteNode(payload.palette, payload.block);
      onChange(insertNode(root, targetId, incoming, place));
      onSelect(incoming.id);
    }
  }
  function add(kind: PaletteKind, block?: SavedBlock) {
    const incoming = createPaletteNode(kind, block);
    const leaf = incoming.type === "mj-text" || incoming.type === "mj-button" || incoming.type === "mj-image" || incoming.type === "mj-divider" || incoming.type === "mj-spacer";
    const host = (!current || current.type === "mj-body" || current.type === "mjml") && leaf
      ? lastColumn(body) || body
      : current || body;
    onChange(insertNode(root, host.id, incoming, insertPlace(host)));
    onSelect(incoming.id);
  }
  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!current || current.id === root.id || current.type === "mj-body" || current.type === "mj-head") return;
    if (event.key === "ArrowUp" && event.altKey) { event.preventDefault(); onChange(moveNode(root, current.id, -1)); }
    if (event.key === "ArrowDown" && event.altKey) { event.preventDefault(); onChange(moveNode(root, current.id, 1)); }
    if ((event.key === "Delete" || event.key === "Backspace") && !(event.target instanceof HTMLInputElement) && !(event.target instanceof HTMLTextAreaElement) && !(event.target instanceof HTMLElement && event.target.isContentEditable)) {
      event.preventDefault(); onChange(removeNode(root, current.id)); onSelect(body.id);
    }
  }

  return <div className={"email-editor-grid" + (dragging ? " is-dragging" : "")} tabIndex={0} onKeyDown={onKey}
    onDragEnd={() => { setDragging(false); setDropTarget(null); }}>
    <aside className="email-editor-library" aria-label={t("editorLibrary")}>
      <h2>{t("editorLibrary")}</h2>
      <p className="email-editor-muted">{t("editorLibraryHint")}</p>
      <h3>{t("editorLayoutGroup")}</h3>
      <div className="email-editor-palette">
        {PALETTE.filter(item => item.group === "layout").map(item =>
          <PaletteChip key={item.kind} item={item} onAdd={() => add(item.kind)} onDrag={() => setDragging(true)} />)}
      </div>
      <h3>{t("editorContentGroup")}</h3>
      <div className="email-editor-palette">
        {PALETTE.filter(item => item.group === "content").map(item =>
          <PaletteChip key={item.kind} item={item} onAdd={() => add(item.kind)} onDrag={() => setDragging(true)} />)}
      </div>
      {!fragment && <>
        <h3>{t("editorSavedBlock")}</h3>
        {blocks.length === 0 ? <p className="email-editor-muted">{t("editorNoBlocks")}</p> : blocks.map(block =>
          <button key={block.key} type="button" className="email-editor-chip" draggable
            onDragStart={event => { setDragging(true); const payload = JSON.stringify({ kind: "palette", palette: "block", block }); event.dataTransfer.setData("application/x-flenoq-block", payload); event.dataTransfer.setData("text/plain", payload); }}
            onClick={() => add("block", block)}><Puzzle size={15} aria-hidden="true" />{block.key} · v{block.version}</button>)}
      </>}
    </aside>
    <section className="email-editor-canvas" aria-label={t("editorCanvas")}>
      <div className="email-editor-stage">
        <CanvasNode node={fragment ? body : root} selected={selected} dropTarget={dropTarget} dragging={dragging}
          onSelect={onSelect} onDropTarget={setDropTarget} onDrop={applyDrop} onDrag={() => setDragging(true)}
          onText={(id, text) => onChange(updateNode(root, id, { text }))}
          onMove={(id, dir) => onChange(moveNode(root, id, dir))}
          onDuplicate={id => onChange(duplicateNode(root, id))}
          onDelete={id => { onChange(removeNode(root, id)); onSelect(body.id); }} />
        {!body.children.length && <p className="email-editor-empty">{t("editorEmpty")}</p>}
      </div>
      <p className="email-editor-hint">{t("editorShortcuts")}</p>
    </section>
    <div className="email-editor-rail">
      {preview}
      <aside className="email-editor-inspector" aria-label={t("editorInspector")}>
        <h2>{t("editorInspector")}</h2>
        {current ? <Inspector node={current} locked={current.type === "mjml" || current.type === "mj-body" || current.type === "mj-head"}
          onChange={patch => onChange(updateNode(root, current.id, patch))}
          onMove={dir => onChange(moveNode(root, current.id, dir))}
          onDuplicate={() => onChange(duplicateNode(root, current.id))}
          onDelete={() => { onChange(removeNode(root, current.id)); onSelect(body.id); }} /> : <p className="email-editor-muted">{t("editorSelect")}</p>}
      </aside>
    </div>
  </div>;
}

function PaletteChip({ item, onAdd, onDrag }: { item: typeof PALETTE[number]; onAdd: () => void; onDrag: () => void }) {
  const { t } = useTranslation();
  const Icon = item.icon;
  return <button type="button" className="email-editor-chip" draggable
    onDragStart={event => { onDrag(); const payload = JSON.stringify({ kind: "palette", palette: item.kind }); event.dataTransfer.setData("application/x-flenoq-block", payload); event.dataTransfer.setData("text/plain", payload); }}
    onClick={onAdd}><Icon size={15} aria-hidden="true" />{t(item.label)}</button>;
}

function dropPlace(node: EmailNode, clientY: number, rect: DOMRect): DropPlace {
  const ratio = (clientY - rect.top) / Math.max(rect.height, 1);
  if (node.type === "mj-body") return !node.children.length ? "inside" : ratio < 0.22 ? "start" : "inside";
  if (node.type === "mj-section" || node.type === "mj-column" || node.type === "mj-wrapper" || node.type === "mj-group") {
    if (!node.children.length) return "inside";
    if (ratio < 0.28) return "before";
    if (ratio > 0.72) return "after";
    return "inside";
  }
  return ratio < 0.5 ? "before" : "after";
}

function CanvasText({ value, editing, placeholder, className, style, onCommit }: {
  value: string; editing: boolean; placeholder: string; className: string; style?: CSSProperties; onCommit: (text: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || document.activeElement === el) return;
    const next = value || placeholder;
    if ((el.textContent || "") !== next) el.textContent = next;
  }, [value, placeholder, editing]);
  if (!editing) return <div className={className} style={style}>{value || placeholder}</div>;
  return <div ref={el => {
    ref.current = el;
    if (el && document.activeElement !== el && !(el.textContent || "")) el.textContent = value || placeholder;
  }} className={className + " is-editing"} style={style} contentEditable suppressContentEditableWarning
    onPointerDown={event => event.stopPropagation()}
    onInput={event => onCommit((event.currentTarget.innerText || "").replace(/\n$/, ""))}
    onBlur={event => onCommit((event.currentTarget.innerText || "").replace(/\n$/, ""))} />;
}

function CanvasNode({ node, selected, dropTarget, dragging, onSelect, onDropTarget, onDrop, onDrag, onText, onMove, onDuplicate, onDelete }: {
  node: EmailNode; selected: string; dropTarget: { id: string; place: DropPlace } | null; dragging: boolean;
  onSelect: (id: string) => void; onDropTarget: (target: { id: string; place: DropPlace } | null) => void;
  onDrop: (targetId: string, payload: DragPayload, place: DropPlace) => void; onDrag: () => void;
  onText: (id: string, text: string) => void; onMove: (id: string, dir: -1 | 1) => void;
  onDuplicate: (id: string) => void; onDelete: (id: string) => void;
}) {
  const { t } = useTranslation();
  if (node.type === "mjml" || node.type === "mj-head") {
    const body = node.children.find(child => child.type === "mj-body");
    return body ? <CanvasNode node={body} selected={selected} dropTarget={dropTarget} dragging={dragging} onSelect={onSelect} onDropTarget={onDropTarget} onDrop={onDrop} onDrag={onDrag} onText={onText} onMove={onMove} onDuplicate={onDuplicate} onDelete={onDelete} /> : null;
  }
  const active = selected === node.id;
  const dropping = dropTarget?.id === node.id ? dropTarget.place : "";
  const locked = node.type === "mj-body";
  const editable = node.type === "mj-text" || node.type === "mj-button";
  const showDrop = dragging && (node.type === "mj-body" || node.type === "mj-column") && (!node.children.length || dropping === "inside");
  return <div
    className={"email-node email-node-" + node.type.replace("mj-", "") + (active ? " is-selected" : "") + (dropping === "inside" || dropping === "start" ? " is-drop" : "") + (dropping === "before" || dropping === "start" ? " is-drop-before" : "") + (dropping === "after" ? " is-drop-after" : "")}
    style={nodeStyle(node)}
    draggable={!locked}
    aria-label={labelFor(node.type) + (node.type === "flenoq-block" ? " " + (node.attrs.name || "") : "")}
    onClick={event => { event.stopPropagation(); onSelect(node.id); }}
    onDragStart={event => { event.stopPropagation(); onDrag(); const payload = JSON.stringify({ kind: "node", id: node.id }); event.dataTransfer.setData("application/x-flenoq-block", payload); event.dataTransfer.setData("text/plain", payload); }}
    onDragOver={event => {
      event.preventDefault(); event.stopPropagation();
      onDropTarget({ id: node.id, place: dropPlace(node, event.clientY, event.currentTarget.getBoundingClientRect()) });
    }}
    onDrop={event => {
      event.preventDefault(); event.stopPropagation(); onDropTarget(null);
      const payload = payloadOf(event); if (!payload) return;
      onDrop(node.id, payload, dropPlace(node, event.clientY, event.currentTarget.getBoundingClientRect()));
    }}
  >
    {active && !locked && <div className="email-node-tools" onClick={event => event.stopPropagation()}>
      <button type="button" aria-label={t("editorMoveUp")} onClick={() => onMove(node.id, -1)}><ArrowUp size={14} /></button>
      <button type="button" aria-label={t("editorMoveDown")} onClick={() => onMove(node.id, 1)}><ArrowDown size={14} /></button>
      <button type="button" aria-label={t("editorDuplicate")} onClick={() => onDuplicate(node.id)}><Copy size={14} /></button>
      <button type="button" aria-label={t("editorDelete")} onClick={() => onDelete(node.id)}><Trash2 size={14} /></button>
    </div>}
    {(node.type === "mj-section" || node.type === "mj-wrapper" || node.type === "mj-group" || node.type === "flenoq-block") && <div className="email-node-label">{labelFor(node.type)}{node.type === "flenoq-block" ? " · " + (node.attrs.name || "") : ""}</div>}
    {editable ? (node.type === "mj-button"
      ? <span className="email-node-button" style={{ background: node.attrs["background-color"] || "#007f83", color: node.attrs.color || "#ffffff", borderRadius: node.attrs["border-radius"] || "8px" }}>
        <CanvasText value={node.text} editing={active} placeholder={t("editorButton")} className="email-node-copy" onCommit={text => onText(node.id, text)} />
      </span>
      : <CanvasText value={node.text} editing={active} placeholder={t("editorText")} className="email-node-copy" onCommit={text => onText(node.id, text)} />) : null}
    {node.type === "mj-image" ? <div className="email-node-image">{node.attrs.alt || node.attrs.src || t("editorImage")}</div> : null}
    {node.type === "mj-divider" ? <hr /> : null}
    {node.type === "mj-spacer" ? <div className="email-node-spacer" style={{ height: node.attrs.height || "24px" }} /> : null}
    {node.type === "flenoq-block" ? <div className="email-node-copy">{t("editorSavedBlock")}</div> : null}
    {node.type === "mj-section" || node.type === "mj-group" ? <div className="email-node-columns">{node.children.map(child =>
      <CanvasNode key={child.id} node={child} selected={selected} dropTarget={dropTarget} dragging={dragging} onSelect={onSelect} onDropTarget={onDropTarget} onDrop={onDrop} onDrag={onDrag} onText={onText} onMove={onMove} onDuplicate={onDuplicate} onDelete={onDelete} />)}</div>
      : node.children.map(child => <CanvasNode key={child.id} node={child} selected={selected} dropTarget={dropTarget} dragging={dragging} onSelect={onSelect} onDropTarget={onDropTarget} onDrop={onDrop} onDrag={onDrag} onText={onText} onMove={onMove} onDuplicate={onDuplicate} onDelete={onDelete} />)}
    {showDrop && <div className="email-drop-hint">{t("editorDropHere")}</div>}
  </div>;
}

function Inspector({ node, locked, onChange, onMove, onDuplicate, onDelete }: {
  node: EmailNode; locked: boolean;
  onChange: (patch: { attrs?: Record<string, string>; text?: string }) => void;
  onMove: (dir: -1 | 1) => void; onDuplicate: () => void; onDelete: () => void;
}) {
  const { t } = useTranslation();
  const fields = useMemo(() => {
    const list: { key: string; label: string }[] = [];
    if (node.type === "mj-body" || node.type === "mj-section" || node.type === "mj-wrapper") list.push({ key: "background-color", label: t("editorBackground") }, { key: "padding", label: t("editorPadding") });
    if (node.type === "mj-text" || node.type === "mj-button") list.push({ key: "color", label: t("editorColor") }, { key: "font-size", label: t("editorFontSize") });
    if (node.type === "mj-button") list.push({ key: "background-color", label: t("editorBackground") }, { key: "href", label: t("editorHref") });
    if (node.type === "mj-image") list.push({ key: "src", label: t("editorSrc") }, { key: "alt", label: t("editorAlt") }, { key: "width", label: t("editorWidth") });
    if (node.type === "mj-spacer") list.push({ key: "height", label: t("editorSpacer") });
    if (node.type === "flenoq-block") list.push({ key: "name", label: t("editorKey") }, { key: "version", label: t("editorVersion") });
    return list;
  }, [node.type, t]);
  return <div className="email-inspector-form">
    <p className="email-inspector-kind">{labelFor(node.type)}</p>
    {(node.type === "mj-text" || node.type === "mj-button" || node.type === "mj-preview") &&
      <label>{t("editorContent")}<Textarea rows={3} value={node.text} onChange={e => onChange({ text: e.target.value })} /></label>}
    {fields.map(field => {
      const value = node.attrs[field.key] || "";
      const color = field.key === "color" || field.key === "background-color";
      if (color) return <div key={field.key} className="email-color-field">
        <span>{field.label}</span>
        <div className="email-color-controls">
          <input type="color" aria-label={field.label} value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#ffffff"}
            onChange={e => onChange({ attrs: { [field.key]: e.target.value } })} />
          <Input className="h-8" aria-label={field.label + " (HEX)"} value={value}
            onChange={e => onChange({ attrs: { [field.key]: e.target.value } })} />
        </div>
      </div>;
      return <label key={field.key}>{field.label}<Input className="h-8" value={value} onChange={e => onChange({ attrs: { [field.key]: e.target.value } })} /></label>;
    })}
    {!locked && <div className="email-inspector-actions">
      <button type="button" aria-label={t("editorMoveUp")} onClick={() => onMove(-1)}><ArrowUp size={14} /></button>
      <button type="button" aria-label={t("editorMoveDown")} onClick={() => onMove(1)}><ArrowDown size={14} /></button>
      <button type="button" aria-label={t("editorDuplicate")} onClick={onDuplicate}><Copy size={14} /></button>
      <button type="button" aria-label={t("editorDelete")} onClick={onDelete}><Trash2 size={14} /></button>
    </div>}
  </div>;
}
