import { api } from "./api";

export type TemplateOption = { id: string; name: string; version_id: string; version: number };

export async function loadTemplates(base: string): Promise<TemplateOption[]> {
  const items: TemplateOption[] = [];
  let cursor = "";
  for (let page = 0; page < 10; page++) {
    const query = cursor ? "?cursor=" + encodeURIComponent(cursor) : "";
    const data = await api<{ items: TemplateOption[]; next_cursor: string }>(base + "/templates" + query);
    items.push(...data.items);
    if (!data.next_cursor) break;
    cursor = data.next_cursor;
  }
  return items;
}
