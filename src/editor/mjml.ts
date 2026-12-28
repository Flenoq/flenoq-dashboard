export type NodeType =
  | "mjml" | "mj-head" | "mj-preview" | "mj-attributes" | "mj-all" | "mj-style" | "mj-font" | "mj-breakpoint" | "mj-title"
  | "mj-body" | "mj-wrapper" | "mj-section" | "mj-column" | "mj-group"
  | "mj-text" | "mj-button" | "mj-image" | "mj-divider" | "mj-spacer" | "mj-raw"
  | "flenoq-block";

export type EmailNode = {
  id: string;
  type: string;
  attrs: Record<string, string>;
  text: string;
  children: EmailNode[];
};

export type PaletteKind = "section" | "columns" | "wrapper" | "text" | "button" | "image" | "divider" | "spacer" | "block";

const VOID = new Set(["mj-image", "mj-divider", "mj-spacer", "mj-breakpoint", "flenoq-block"]);
const TEXTUAL = new Set(["mj-text", "mj-button", "mj-preview", "mj-title", "mj-style", "mj-raw", "mj-font"]);
const KNOWN = new Set<string>([
  "mjml", "mj-head", "mj-preview", "mj-attributes", "mj-all", "mj-style", "mj-font", "mj-breakpoint", "mj-title",
  "mj-body", "mj-wrapper", "mj-section", "mj-column", "mj-group",
  "mj-text", "mj-button", "mj-image", "mj-divider", "mj-spacer", "mj-raw", "flenoq-block",
]);

const CHILDREN: Record<string, string[]> = {
  mjml: ["mj-head", "mj-body"],
  "mj-head": ["mj-preview", "mj-attributes", "mj-style", "mj-font", "mj-breakpoint", "mj-title"],
  "mj-attributes": ["mj-all"],
  "mj-body": ["mj-section", "mj-wrapper", "flenoq-block", "mj-raw"],
  "mj-wrapper": ["mj-section"],
  "mj-section": ["mj-column", "mj-group"],
  "mj-group": ["mj-column"],
  "mj-column": ["mj-text", "mj-button", "mj-image", "mj-divider", "mj-spacer", "mj-raw"],
};

let seq = 0;
export function nid() {
  seq += 1;
  return "n" + seq.toString(36) + Math.random().toString(36).slice(2, 8);
}

export function node(type: string, attrs: Record<string, string> = {}, text = "", children: EmailNode[] = []): EmailNode {
  return { id: nid(), type, attrs, text, children };
}

export function starterTemplate(): EmailNode {
  return node("mjml", {}, "", [
    node("mj-head", {}, "", [node("mj-preview", {}, "Vista previa del correo")]),
    node("mj-body", { "background-color": "#f2f6f5" }, "", [
      node("mj-section", { padding: "28px 16px", "background-color": "#ffffff" }, "", [
        node("mj-column", {}, "", [
          node("mj-text", { "font-size": "22px", color: "#10283f", "font-weight": "700" }, "Hola {{.Name}}"),
          node("mj-text", { "font-size": "16px", color: "#4d6274", "line-height": "1.5" }, "Escribe el contenido de este correo con bloques. No hace falta editar MJML."),
          node("mj-button", { "background-color": "#007f83", color: "#ffffff", href: "https://example.test", "border-radius": "8px" }, "Continuar"),
        ]),
      ]),
    ]),
  ]);
}

export function starterBlock(): EmailNode {
  return node("mj-body", {}, "", [
    node("mj-section", { padding: "16px", "background-color": "#10283f" }, "", [
      node("mj-column", {}, "", [
        node("mj-text", { color: "#ffffff", "font-size": "18px", align: "center" }, "Cabecera"),
      ]),
    ]),
  ]);
}

export function cloneNode(value: EmailNode): EmailNode {
  return { ...value, id: nid(), attrs: { ...value.attrs }, children: value.children.map(cloneNode) };
}

function decode(value: string) {
  return value.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
function encodeAttr(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}

type Token = { kind: "open" | "close" | "void"; name: string; attrs: Record<string, string> } | { kind: "text"; text: string };

function tokenize(source: string): Token[] | null {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    if (source.startsWith("<!--", i)) {
      const end = source.indexOf("-->", i + 4);
      if (end < 0) return null;
      i = end + 3;
      continue;
    }
    if (source[i] !== "<") {
      const next = source.indexOf("<", i);
      const text = source.slice(i, next < 0 ? source.length : next);
      if (text.trim()) tokens.push({ kind: "text", text: decode(text) });
      i = next < 0 ? source.length : next;
      continue;
    }
    if (source.startsWith("</", i)) {
      const end = source.indexOf(">", i + 2);
      if (end < 0) return null;
      tokens.push({ kind: "close", name: source.slice(i + 2, end).trim().toLowerCase(), attrs: {} });
      i = end + 1;
      continue;
    }
    const end = source.indexOf(">", i + 1);
    if (end < 0) return null;
    let raw = source.slice(i + 1, end).trim();
    const self = raw.endsWith("/");
    if (self) raw = raw.slice(0, -1).trim();
    const nameMatch = raw.match(/^([A-Za-z][\w:-]*)/);
    if (!nameMatch) return null;
    const name = nameMatch[1].toLowerCase();
    const attrs: Record<string, string> = {};
    const attrSrc = raw.slice(nameMatch[1].length);
    const attrRe = /([A-Za-z_:][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g;
    let match: RegExpExecArray | null;
    while ((match = attrRe.exec(attrSrc))) attrs[match[1]] = decode(match[2] ?? match[3] ?? match[4] ?? "");
    tokens.push({ kind: self || VOID.has(name) ? "void" : "open", name, attrs });
    i = end + 1;
  }
  return tokens;
}

export function parseMjml(source: string, fragment = false): { ok: true; root: EmailNode } | { ok: false; error: string } {
  const wrapped = fragment ? "<mj-body>" + source + "</mj-body>" : source;
  const tokens = tokenize(wrapped);
  if (!tokens) return { ok: false, error: "invalid" };
  const stack: EmailNode[] = [];
  let root: EmailNode | null = null;
  for (const token of tokens) {
    if (token.kind === "text") {
      const current = stack[stack.length - 1];
      if (!current) {
        if (token.text.trim()) return { ok: false, error: "text" };
        continue;
      }
      current.text += token.text;
      continue;
    }
    if (token.kind === "close") {
      const current = stack.pop();
      if (!current || current.type !== token.name) return { ok: false, error: "unbalanced" };
      continue;
    }
    if (!KNOWN.has(token.name)) return { ok: false, error: token.name };
    const created = node(token.name, token.attrs);
    if (!stack.length) {
      if (root) return { ok: false, error: "root" };
      root = created;
    } else stack[stack.length - 1].children.push(created);
    if (token.kind === "open") stack.push(created);
  }
  if (stack.length || !root) return { ok: false, error: "unbalanced" };
  if (fragment) {
    if (root.type !== "mj-body") return { ok: false, error: "fragment" };
    return { ok: true, root };
  }
  if (root.type !== "mjml") return { ok: false, error: "root" };
  if (!root.children.some(child => child.type === "mj-body")) return { ok: false, error: "body" };
  if (!root.children.some(child => child.type === "mj-head")) root.children.unshift(node("mj-head"));
  return { ok: true, root };
}

function serializeNode(value: EmailNode, depth: number): string {
  const pad = "  ".repeat(depth);
  const attrs = Object.entries(value.attrs).filter(([, v]) => v !== "").map(([k, v]) => k + '="' + encodeAttr(v) + '"').join(" ");
  const open = "<" + value.type + (attrs ? " " + attrs : "");
  if (VOID.has(value.type) && !value.children.length && !value.text) return pad + open + " />";
  if (!value.children.length) return pad + open + ">" + value.text + "</" + value.type + ">";
  const inner = value.children.map(child => serializeNode(child, depth + 1)).join("\n");
  const text = value.text.trim() ? "\n" + pad + "  " + value.text.trim() : "";
  return pad + open + ">" + text + "\n" + inner + "\n" + pad + "</" + value.type + ">";
}

export function serializeMjml(root: EmailNode, fragment = false) {
  if (fragment) return root.children.map(child => serializeNode(child, 0)).join("\n") + "\n";
  return serializeNode(root, 0) + "\n";
}

export function findNode(root: EmailNode, id: string): EmailNode | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

export function findParent(root: EmailNode, id: string): EmailNode | null {
  for (const child of root.children) {
    if (child.id === id) return root;
    const found = findParent(child, id);
    if (found) return found;
  }
  return null;
}

export function walk(root: EmailNode, visit: (node: EmailNode, parent: EmailNode | null) => void, parent: EmailNode | null = null) {
  visit(root, parent);
  for (const child of root.children) walk(child, visit, root);
}

export function canContain(parent: string, child: string) {
  return (CHILDREN[parent] || []).includes(child);
}

export function accepts(parent: EmailNode, kind: PaletteKind) {
  if (kind === "section" || kind === "columns" || kind === "wrapper" || kind === "block") {
    return parent.type === "mj-body" || (kind !== "wrapper" && kind !== "block" && parent.type === "mj-wrapper") || (kind === "section" && parent.type === "mj-wrapper");
  }
  return parent.type === "mj-column" || parent.type === "mj-body" || parent.type === "mj-section" || parent.type === "mj-wrapper";
}

function columnWith(children: EmailNode[]) {
  return node("mj-column", {}, "", children);
}
function sectionWith(columns: EmailNode[]) {
  return node("mj-section", { padding: "16px", "background-color": "#ffffff" }, "", columns);
}

export function createPaletteNode(kind: PaletteKind, block?: { key: string; version: number }): EmailNode {
  if (kind === "block" && block) return node("flenoq-block", { name: block.key, version: String(block.version) });
  if (kind === "section") return sectionWith([columnWith([node("mj-text", { color: "#10283f", "font-size": "16px" }, "Texto")])]);
  if (kind === "columns") return sectionWith([
    columnWith([node("mj-text", { color: "#10283f" }, "Columna izquierda")]),
    columnWith([node("mj-text", { color: "#10283f" }, "Columna derecha")]),
  ]);
  if (kind === "wrapper") return node("mj-wrapper", { padding: "8px 0" }, "", [sectionWith([columnWith([node("mj-text", {}, "Bloque agrupado")])])]);
  if (kind === "text") return node("mj-text", { color: "#10283f", "font-size": "16px" }, "Texto");
  if (kind === "button") return node("mj-button", { "background-color": "#007f83", color: "#ffffff", href: "https://example.test" }, "Botón");
  if (kind === "image") return node("mj-image", { src: "https://example.test/image.png", alt: "", width: "160px" });
  if (kind === "divider") return node("mj-divider", { "border-color": "#d5e0dd", "border-width": "1px" });
  return node("mj-spacer", { height: "24px" });
}

export type DropPlace = "before" | "after" | "inside" | "start";

const CONTENT = new Set(["mj-text", "mj-button", "mj-image", "mj-divider", "mj-spacer", "mj-raw"]);

function isContent(type: string) {
  return CONTENT.has(type);
}

function hosts(parent: string, child: string) {
  return canContain(parent, child) || (parent === "mj-wrapper" && child === "mj-section");
}

function edgeColumn(target: EmailNode, atStart: boolean): EmailNode {
  if (target.type === "mj-column") return target;
  if (target.type === "mj-section" || target.type === "mj-group") {
    if (!target.children.length) target.children.push(columnWith([]));
    const edge = atStart ? target.children[0] : target.children[target.children.length - 1];
    if (edge.type === "mj-column" || edge.type === "mj-group") return edgeColumn(edge, atStart);
    const column = columnWith([]);
    target.children.splice(atStart ? 0 : target.children.length, 0, column);
    return column;
  }
  const section = sectionWith([columnWith([])]);
  target.children.splice(atStart ? 0 : target.children.length, 0, section);
  return section.children[0];
}

function hostFor(root: EmailNode, target: EmailNode, childType: string) {
  let node: EmailNode | null = target;
  while (node) {
    const parent = findParent(root, node.id);
    if (parent && hosts(parent.type, childType)) return { parent, node };
    node = parent;
  }
  return null;
}

function insertInside(root: EmailNode, target: EmailNode, incoming: EmailNode, atStart: boolean) {
  if (isContent(incoming.type)) {
    const host = target.type === "mj-body" || target.type === "mj-wrapper" || target.type === "mj-section" || target.type === "mj-group" || target.type === "mj-column"
      ? target : findBody(root);
    const column = edgeColumn(host, atStart);
    column.children.splice(atStart ? 0 : column.children.length, 0, incoming);
    return root;
  }
  if (hosts(target.type, incoming.type)) {
    target.children.splice(atStart ? 0 : target.children.length, 0, incoming);
    return root;
  }
  const host = hostFor(root, target, incoming.type);
  if (host) {
    const index = host.parent.children.findIndex(child => child.id === host.node.id);
    host.parent.children.splice(atStart ? index : index + 1, 0, incoming);
    return root;
  }
  const body = findBody(root);
  const node = incoming.type === "mj-section" || incoming.type === "mj-wrapper" || incoming.type === "flenoq-block"
    ? incoming : sectionWith([columnWith([incoming])]);
  body.children.splice(atStart ? 0 : body.children.length, 0, node);
  return root;
}

export function insertNode(root: EmailNode, targetId: string, incoming: EmailNode, place: DropPlace = "inside"): EmailNode {
  const next = structuredClone(root) as EmailNode;
  const target = findNode(next, targetId) || next;
  if (place === "inside" || place === "start") return insertInside(next, target, incoming, place === "start");
  if (isContent(incoming.type)) {
    const parent = findParent(next, target.id);
    if (parent?.type === "mj-column" && isContent(target.type)) {
      const index = parent.children.findIndex(child => child.id === target.id);
      parent.children.splice(place === "before" ? index : index + 1, 0, incoming);
      return next;
    }
    if (target.type === "mj-column") {
      target.children.splice(place === "before" ? 0 : target.children.length, 0, incoming);
      return next;
    }
    return insertInside(next, target, incoming, place === "before");
  }
  const host = hostFor(next, target, incoming.type);
  if (host) {
    const index = host.parent.children.findIndex(child => child.id === host.node.id);
    host.parent.children.splice(place === "before" ? index : index + 1, 0, incoming);
    return next;
  }
  return insertInside(next, findBody(next), incoming, place === "before");
}

export function findBody(root: EmailNode) {
  if (root.type === "mj-body") return root;
  return root.children.find(child => child.type === "mj-body") || root;
}

export function removeNode(root: EmailNode, id: string): EmailNode {
  const next = structuredClone(root) as EmailNode;
  const parent = findParent(next, id);
  if (!parent) return next;
  parent.children = parent.children.filter(child => child.id !== id);
  return next;
}

export function updateNode(root: EmailNode, id: string, patch: { attrs?: Record<string, string>; text?: string }): EmailNode {
  const next = structuredClone(root) as EmailNode;
  const current = findNode(next, id);
  if (!current) return next;
  if (patch.attrs) current.attrs = { ...current.attrs, ...patch.attrs };
  if (patch.text !== undefined) current.text = patch.text;
  return next;
}

export function moveNode(root: EmailNode, id: string, dir: -1 | 1): EmailNode {
  const next = structuredClone(root) as EmailNode;
  const parent = findParent(next, id);
  if (!parent) return next;
  const index = parent.children.findIndex(child => child.id === id);
  const swap = index + dir;
  if (index < 0 || swap < 0 || swap >= parent.children.length) return next;
  const [item] = parent.children.splice(index, 1);
  parent.children.splice(swap, 0, item);
  return next;
}

export function duplicateNode(root: EmailNode, id: string): EmailNode {
  const next = structuredClone(root) as EmailNode;
  const parent = findParent(next, id);
  const current = findNode(next, id);
  if (!parent || !current) return next;
  const index = parent.children.findIndex(child => child.id === id);
  parent.children.splice(index + 1, 0, cloneNode(current));
  return next;
}

export function relocateNode(root: EmailNode, id: string, targetId: string, place: DropPlace): EmailNode {
  if (id === targetId) return root;
  const current = findNode(root, id);
  if (!current) return root;
  const removed = removeNode(root, id);
  return insertNode(removed, targetId, structuredClone(current) as EmailNode, place);
}

export { extractTemplateVariables as extractVariables } from "../lib/template-vars";

export function labelFor(type: string) {
  return type.replace(/^mj-/, "").replace("flenoq-block", "block");
}

export { TEXTUAL, VOID };
