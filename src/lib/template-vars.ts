import { api } from "./api";
import type { TemplateOption } from "./templates";

export type TemplateTranslation = { subject: string; html?: string; mjml?: string };
export type TemplateDetail = TemplateOption & {
  subject: string;
  html: string;
  source_format?: string;
  mjml?: string;
  translations?: Record<string, TemplateTranslation>;
};
export type VariableRow = { name: string; value: string; locked?: boolean };

const variableToken = /\{\{\s*(?:if\s+|range\s+split\s+)?\.([A-Za-z_][A-Za-z0-9_]*)/g;

export function extractTemplateVariables(source: string) {
  const names = new Set<string>();
  const re = new RegExp(variableToken.source, "g");
  let match: RegExpExecArray | null;
  while ((match = re.exec(source))) names.add(match[1]);
  return [...names];
}

export function uniqueNames(...lists: Array<readonly string[] | undefined>) {
  const names: string[] = [];
  for (const list of lists) {
    for (const name of list || []) {
      if (name && !names.includes(name)) names.push(name);
    }
  }
  return names;
}

export function variablesFromTemplate(detail: TemplateDetail) {
  const parts = [detail.subject, detail.html, detail.mjml || ""];
  for (const translation of Object.values(detail.translations || {})) {
    parts.push(translation.subject, translation.html || "", translation.mjml || "");
  }
  return extractTemplateVariables(parts.join("\n"));
}

export async function loadTemplate(base: string, id: string) {
  return api<TemplateDetail>(base + "/templates/" + encodeURIComponent(id));
}

export async function loadTemplateVariables(base: string, templates: TemplateOption[], versionId: string) {
  const selected = templates.find(item => item.version_id === versionId);
  if (!selected) return [] as string[];
  return variablesFromTemplate(await loadTemplate(base, selected.id));
}

export function rowsForNames(names: string[], previous: VariableRow[] = []) {
  const values = new Map(previous.filter(row => row.name).map(row => [row.name, row.value]));
  if (!names.length) return previous.filter(row => !row.locked && (row.name || row.value));
  return names.map(name => ({ name, value: values.get(name) || "", locked: true }));
}

export function missingLockedValues(rows: VariableRow[]) {
  return rows.filter(row => row.locked && row.name && !row.value.trim()).map(row => row.name);
}
