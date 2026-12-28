import { describe, expect, test } from "bun:test";
import { changeField, newGroup, newRule, operators, valueFor } from "./segment-rules";

describe("segment rules", () => {
 test("creates editable nested rule defaults", () => {
  expect(newGroup()).toEqual({op:"and",rules:[newRule()]});
 });
 test("uses field-specific operators", () => {
  expect(operators("list")).toEqual(["subscribed","not_exists"]);
  expect(operators("event")).toContain("gte");
  expect(operators("rfm_monetary")).toEqual(["gte","lte"]);
 });
 test("initializes event, list and monetary rules", () => {
  expect(changeField("list")).toEqual({field:"list",op:"subscribed",list_id:""});
  expect(changeField("event")).toEqual({field:"event",op:"exists",event:""});
  expect(changeField("rfm_monetary")).toEqual({field:"rfm_monetary",op:"gte",value:0,event:"purchase",currency:"EUR"});
 });
 test("keeps text and converts numeric thresholds", () => {
  expect(valueFor("contains","123")).toBe("123");
  expect(valueFor("gte","12.5")).toBe(12.5);
 });
});

test("activity rules require a bounded window", () => {
 expect(operators("email_activity")).toEqual(["exists","not_exists"]);
 expect(changeField("email_activity")).toEqual({field:"email_activity",op:"exists",event:"open",within_days:30});
 expect(changeField("web_pageview")).toEqual({field:"web_pageview",op:"exists",event:"/",within_days:30});
 expect(changeField("web_conversion")).toEqual({field:"web_conversion",op:"exists",event:"purchase",within_days:30});
});
