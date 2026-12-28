import { describe, expect, test } from "bun:test";
import { extractTemplateVariables, missingLockedValues, rowsForNames, uniqueNames, variablesFromTemplate } from "./template-vars";

describe("template variables", () => {
  test("extracts case-sensitive names from subject, body and translations", () => {
    expect(extractTemplateVariables("Hola {{.Name}} {{if .VIP}}vip{{end}}")).toEqual(["Name", "VIP"]);
    expect(variablesFromTemplate({
      id: "t", name: "Welcome", version_id: "v", version: 1,
      subject: "Hola {{.Name}}", html: "<p>{{.Name}}</p>", mjml: "<mj-text>Hola {{.Name}}</mj-text>",
      translations: { en: { subject: "Hello {{.Name}}", html: "<p>{{.Locale}}</p>" } },
    })).toEqual(["Name", "Locale"]);
  });
  test("keeps declared and detected names without duplicates", () => {
    expect(uniqueNames(["Name"], ["name", "Name"], ["OrderId"])).toEqual(["Name", "name", "OrderId"]);
    expect(rowsForNames(["Name"], [{ name: "Name", value: "Ada" }])).toEqual([{ name: "Name", value: "Ada", locked: true }]);
    expect(missingLockedValues([{ name: "Name", value: "  ", locked: true }])).toEqual(["Name"]);
  });
});
