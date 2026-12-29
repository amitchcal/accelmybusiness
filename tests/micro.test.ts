import {describe,it,expect} from "vitest";
import {runInNewContext} from "node:vm";
import {KINDS,parseLogic,parseCommand,parseValues,type Logic,type Values} from "../lib/micro/model";
import {compute,cases,arithmetic,casesMatch} from "../lib/micro/engine";
import {RUNTIME_CORE,exportMicro} from "../lib/micro/embed";
import {logic,record} from "./micro-fixture";
describe("US-4.2 micro-tool rule engine, verification and embed",()=>{
 it("computes zero-rate, fixed-rate and one-month EMI against known reference",()=>{
   const l=logic("emi");expect(compute(l,{principal:120000,annualRate:0,months:12})).toBe(10000);
   expect(compute(l,{principal:10000000,annualRate:1200,months:12})).toBe(888488);
   expect(compute(l,{principal:100000,annualRate:1200,months:1})).toBe(101000);
   const p=5000000000,n=360,r=0.01;const expected=Math.round(p*r*(1+r)**n/((1+r)**n-1));
   expect(compute(l,{principal:p,annualRate:1200,months:n})).toBe(expected);
 });
 it("handles signed ROI and exact half-away-from-zero fractional basis points, rejects zero cost",()=>{
   const l=logic("roi");expect(compute(l,{cost:100000,revenue:150000})).toBe(5000);
   expect(compute(l,{cost:100000,revenue:50000})).toBe(-5000);
   expect(compute(l,{cost:20000,revenue:19999})).toBe(-1);
   expect(()=>compute(l,{cost:0,revenue:0})).toThrow();
 });
 it("rounds fee ties once and bounds maximum values",()=>{
   const l=logic("fee");expect(compute(l,{amount:1,rate:5000,fixed:0})).toBe(1);
   expect(compute(l,{amount:100000,rate:250,fixed:1000})).toBe(3500);
   expect(compute(l,{amount:5000000000,rate:10000,fixed:5000000000})).toBe(10000000000);
 });
 it("selects threshold bands inclusively, generates exactly three boundary cases per rule",()=>{
   for(const k of KINDS){const l=logic(k),c=cases(l);expect(c).toHaveLength(3);expect(new Set(c.map(t=>JSON.stringify(t.inputs))).size).toBe(3);expect(c.every(t=>arithmetic(l,t.inputs).includes(String(t.expected)))).toBe(true);}
   for(const k of ["package","quiz"] as const)expect(cases(logic(k)).map(c=>c.expected)).toEqual([1,2,3]);
 });
 it("validates strict blueprint shape, thresholds, integer input boundaries and privacy-safe title",()=>{
   for(const l of [{...logic("emi"),code:"alert(1)"},{...logic("emi"),low:1},{...logic("package"),high:100000},{...logic("quiz"),high:13},{...logic("fee"),title:"fake@example.test"}])expect(()=>parseLogic(l)).toThrow();
   for(const v of [{principal:1.5,annualRate:0,months:12},{principal:1,annualRate:10001,months:12},{principal:1,annualRate:0,months:361},{principal:1,annualRate:0,months:0}])expect(()=>parseValues(logic("emi"),v)).toThrow();
   expect(()=>parseCommand({operation:"review",id:record("emi").id,expectedHash:record("emi").payload_hash,decision:"verify",manualResults:[1,2],acknowledged:true})).toThrow();
 });
 it("runtime and server arithmetic match for every case and additional edge vectors",()=>{
   const runtime=runInNewContext(RUNTIME_CORE+"\n({computeRule,readNumber})") as {computeRule(l:Logic,x:Values):number;readNumber(v:string,f:unknown):number};
   for(const k of KINDS){const l=logic(k);for(const c of cases(l))expect(runtime.computeRule(l,c.inputs)).toBe(c.expected);}
   for(const x of [{principal:5000000000,annualRate:10000,months:360},{principal:1,annualRate:0,months:2},{principal:10000000,annualRate:1,months:360}])expect(runtime.computeRule(logic("emi"),x)).toBe(compute(logic("emi"),x));
   expect(()=>runtime.readNumber("1e4",{unit:"whole",min:0,max:360})).toThrow();expect(()=>runtime.readNumber("1.001",{unit:"paise",min:0,max:10000})).toThrow();
   expect(runtime.readNumber("10.25",{unit:"paise",min:0,max:10000})).toBe(1025);
 });
 it("allows embed only for verified exact cases and matching manual results",()=>{
   const t=record("emi");expect(casesMatch(t)).toBe(true);expect(()=>exportMicro(record("emi",false))).toThrow();
   expect(()=>exportMicro({...t,test_cases_json:[{...t.test_cases_json[0],expected:1},...t.test_cases_json.slice(1)]})).toThrow();
   expect(()=>exportMicro({...t,manual_results:[0,0,0]})).toThrow();
   const e=exportMicro(t);expect(e.html).toContain("connect-src 'none'");expect(e.html).not.toContain("<form");expect(e.iframe).toContain('sandbox="allow-scripts"');expect(e.iframe).not.toContain("allow-same-origin");expect(e.launchAllowed).toBe(false);
 });
 it("escapes title and does not inject untrusted script from title into exported HTML",()=>{
   const t=record("fee");t.logic_json.title="Example <script>alert(1)</script>";const e=exportMicro(t);expect(e.html).not.toContain("<script>alert(1)</script>");expect(e.html).toContain("&lt;script&gt;");expect(e.html).toContain("\\u003cscript>");
 });
});
