import {describe,expect,test} from "bun:test";
import {campaignSourcePayload} from "./campaign-source";
describe("campaign source credentials",()=>{
 test("omits an unchanged write-only secret",()=>{
  expect(campaignSourcePayload("source","https://example.test/data","",false)).toEqual({name:"source",url:"https://example.test/data"});
 });
 test("replaces or clears explicitly",()=>{
  expect(campaignSourcePayload("s","https://example.test","token",false).bearer_token).toBe("token");
  expect(campaignSourcePayload("s","https://example.test","",true).bearer_token).toBe("");
  expect(()=>campaignSourcePayload("s","https://example.test","token",true)).toThrow();
 });
});
