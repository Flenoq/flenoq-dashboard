import {describe,expect,test} from "bun:test";
import {retentionValue} from "./retention";
describe("retention policy",()=>{
 test("distinguishes inheritance and disabling",()=>{
  expect(retentionValue("inherit","15")).toEqual({days:null,inherit:true});
  expect(retentionValue("disabled","15")).toEqual({days:null,inherit:false});
 });
 test("validates bounded whole days",()=>{
  expect(retentionValue("override","30")).toEqual({days:30,inherit:false});
  for(const value of ["","0","-1","3651","1.5","bad"])expect(()=>retentionValue("override",value)).toThrow();
 });
});
