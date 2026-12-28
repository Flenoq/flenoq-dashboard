import { describe, expect, test } from "bun:test";
import { createPaletteNode, extractVariables, insertNode, parseMjml, relocateNode, serializeMjml, starterBlock, starterTemplate } from "./mjml";

describe("mjml editor model", () => {
  test("roundtrips a starter template", () => {
    const source = serializeMjml(starterTemplate());
    const parsed = parseMjml(source);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(serializeMjml(parsed.root)).toContain("<mj-button");
    expect(serializeMjml(parsed.root)).toContain("Hola {{.Name}}");
  });
  test("roundtrips a body fragment and a pinned block", () => {
    const fragment = serializeMjml(starterBlock(), true);
    const parsed = parseMjml(fragment, true);
    expect(parsed.ok).toBe(true);
    const doc = starterTemplate();
    const body = doc.children.find(child => child.type === "mj-body")!;
    const next = insertNode(doc, body.id, createPaletteNode("block", { key: "header", version: 2 }));
    expect(serializeMjml(next)).toContain('<flenoq-block name="header" version="2" />');
  });
  test("inserts content into a column and can relocate a section", () => {
    const doc = starterTemplate();
    const body = doc.children.find(child => child.type === "mj-body")!;
    const withImage = insertNode(doc, body.id, createPaletteNode("image"));
    expect(serializeMjml(withImage)).toContain("<mj-image");
    const sections = withImage.children.find(child => child.type === "mj-body")!.children;
    const moved = relocateNode(withImage, sections[0].id, sections[sections.length - 1].id, "after");
    expect(moved.children.find(child => child.type === "mj-body")!.children.at(-1)?.id).toBe(sections[0].id);
  });
  test("inserts a section above another section or its inner content", () => {
    const doc = starterTemplate();
    const body = doc.children.find(child => child.type === "mj-body")!;
    const first = body.children[0];
    const above = insertNode(doc, first.id, createPaletteNode("section"), "before");
    const aboveBody = above.children.find(child => child.type === "mj-body")!;
    expect(aboveBody.children).toHaveLength(2);
    expect(aboveBody.children[1].id).toBe(first.id);
    const text = first.children[0].children[0];
    const aboveFromText = insertNode(doc, text.id, createPaletteNode("section"), "before");
    const fromTextBody = aboveFromText.children.find(child => child.type === "mj-body")!;
    expect(fromTextBody.children).toHaveLength(2);
    expect(fromTextBody.children[1].id).toBe(first.id);
    const started = insertNode(doc, body.id, createPaletteNode("section"), "start");
    expect(started.children.find(child => child.type === "mj-body")!.children[1].id).toBe(first.id);
  });
  test("inserts text above another text block", () => {
    const doc = starterTemplate();
    const column = doc.children.find(child => child.type === "mj-body")!.children[0].children[0];
    const first = column.children[0];
    const next = insertNode(doc, first.id, createPaletteNode("text"), "before");
    const updated = next.children.find(child => child.type === "mj-body")!.children[0].children[0];
    expect(updated.children[0].text).toBe("Texto");
    expect(updated.children[1].id).toBe(first.id);
  });
  test("extracts template variables", () => {
    expect(extractVariables("Hola {{.Name}} {{if .VIP}}vip{{end}}")).toEqual(["Name", "VIP"]);
  });
  test("rejects unsupported components instead of dropping them", () => {
    expect(parseMjml("<mjml><mj-body><mj-table /></mj-body></mjml>").ok).toBe(false);
  });
});
