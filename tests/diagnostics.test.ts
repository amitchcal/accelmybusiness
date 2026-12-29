import {describe,it,expect} from "vitest";
import {parseInput} from "../lib/diagnostics/model";
import {csvRows,parsePerformance,parseFrequency,parseEvents,validateWindow} from "../lib/diagnostics/csv";
import {buildDiagnostics,dedup} from "../lib/diagnostics/engine";
import {calculateSheet} from "../lib/economics/sheet";
import {diagInput,diagSource,performance} from "./diagnostics-fixture";
describe("US-5.3 deterministic funnel metrics and tracking QA",()=>{
 it("parses BOM, quoted CSV and blanks, rejects private and unknown columns and bad quote syntax",()=>{
   expect(csvRows('\uFEFF"a","b"\r\n"x,y","a""b"\r\n')).toEqual([["a","b"],["x,y",'a"b']]);
   for(const v of ['a,b\n"x,y','a,b\n"x"junk,y','a,b\n1'])expect(()=>csvRows(v)).toThrow();
   expect(()=>parsePerformance(performance().replace("ad_alias","email"),"meta")).toThrow();
   expect(()=>parsePerformance(performance().replaceAll("A1","Customer Name"),"meta")).toThrow();
   expect(()=>parsePerformance(performance().replace("1000,100","-1000,100"),"meta")).toThrow();
   const input=performance().replaceAll("1000,100,300,150,80,10,1","1000,100,,,80,10,1");
   expect(parsePerformance(input,"meta")[0].video3s).toBeNull();
 });
 it("requires complete seven-day rows per ad and exact aligned aggregate frequency window",()=>{
   const x=diagInput(),r=parsePerformance(x.metaCsv,"meta"),f=parseFrequency(x.frequencyCsv);
   expect(validateWindow(r,f).dates).toHaveLength(7);expect(()=>validateWindow(r.slice(1),f)).toThrow();expect(()=>validateWindow([...r,r[0]],f)).toThrow();
   expect(()=>validateWindow(r,[{...f[0],start:"2026-12-20",end:"2026-12-26"}])).toThrow();expect(()=>validateWindow(r,[f[0],f[0]])).toThrow();
   expect(()=>parseFrequency(x.frequencyCsv.replace("3.001","3.0011"))).toThrow();
 });
 it("computes weighted metrics, exact gross cost basis, MER and prioritized measured evidence",()=>{
   const r=buildDiagnostics(diagInput(),diagSource);const m=r.platforms[0].metrics;
   expect(m.cpm.value).toBe(14286);expect(m.ctr.value).toBe(7.8571);expect(m.hook.value).toBe(21.4286);expect(m.hold.value).toBe(45);expect(m.connect.value).toBe(69.0909);expect(m.lpCvr.value).toBe(11.3158);expect(m.cpl.value).toBe(2326);expect(m.cpa.value).toBe(29500);expect(r.mer.value).toBe(4.2373);
   expect(r.weakest?.stage).toBe("cpl");expect(r.recommendations.length).toBeLessThanOrEqual(3);expect(r.autoSpendAllowed).toBe(false);expect(r.reportHash).toMatch(/^[a-f0-9]{64}$/);expect(buildDiagnostics(diagInput(),diagSource).reportHash).toBe(r.reportHash);
 });
 it("reports cost ceiling breaches independently of worsening trends, without inventing ratios",()=>{
   const input={...diagSource.sheet.input_json,aov:10000,fulfillment:0,desiredProfit:0,rtoCost:0,grossMargin:10000,gatewayFee:0,closeRate:1000};
   const source={...diagSource,sheet:{...diagSource.sheet,input_json:input,result_json:calculateSheet(input)}};
   const x={...diagInput(),metaCsv:performance("A1","cold",false),businessMediaPaise:100000};
   const r=buildDiagnostics(x,source);
   expect(r.platforms[0].findings.some(f=>f.stage==="cpa"&&f.basis==="economics")).toBe(true);
   expect(r.platforms[0].findings.some(f=>f.stage==="cpl"&&f.basis==="economics")).toBe(true);
   const zero={...x,metaCsv:x.metaCsv.split("\n").map((l,i)=>i?l.replace(",1000,100,300,150,80,10,1",",0,0,0,0,0,0,0"):l).join("\n")};
   const q=buildDiagnostics(zero,source);expect(q.platforms[0].metrics.ctr.value).toBeNull();expect(q.platforms[0].metrics.cpm.value).toBeNull();
 });
 it("never interprets missing or inconsistent rates as zero, and zero outcomes are explicit not infinite numeric costs",()=>{
   const x=diagInput();x.metaCsv=x.metaCsv.split("\n").map((l,i)=>i===1?l.replace(",100,300,150,80,10,1",",,300,150,80,10,1"):l).join("\n");
   x.businessRevenuePaise=null;x.businessMediaPaise=null;const r=buildDiagnostics(x,diagSource);expect(r.platforms[0].metrics.ctr.value).toBeNull();expect(r.platforms[0].metrics.connect.value).toBeNull();expect(r.mer.value).toBeNull();expect(r.fatigue[0].status).toBe("unknown");
   const z={...diagInput(),metaCsv:performance().split("\n").map((l,i)=>i?l.replace(/,\d+,\d+$/,",0,0"):l).join("\n")};const q=buildDiagnostics(z,diagSource);expect(q.platforms[0].metrics.cpl.value).toBeNull();expect(q.platforms[0].metrics.cpa.value).toBeNull();expect(q.weakest?.basis).toBe("zero_outcome");
   const invalid={...diagInput(),metaCsv:performance().replace(",1000,100,",",1000,2000,")};expect(buildDiagnostics(invalid,diagSource).platforms[0].metrics.ctr.reason).toContain("exceeds");
 });
 it("flags only cold ads with supplied seven-day frequency strictly greater than 3 and both trends",()=>{
   const x=diagInput();expect(buildDiagnostics(x,diagSource).fatigue[0].status).toBe("flagged");
   expect(buildDiagnostics({...x,frequencyCsv:x.frequencyCsv.replace("3.001","3")},diagSource).fatigue[0].status).toBe("not_flagged");
   expect(buildDiagnostics({...x,frequencyCsv:""},diagSource).fatigue[0].status).toBe("unknown");
   expect(buildDiagnostics({...x,metaCsv:performance("A1","warm")},diagSource).fatigue[0].status).toBe("not_applicable");
   expect(buildDiagnostics({...x,metaCsv:performance("A1","cold",false),businessMediaPaise:100000},diagSource).fatigue[0].status).toBe("not_flagged");
 });
 it("keeps platforms separate and rejects MER business spend below observed aggregate",()=>{
   const x=diagInput();x.googleCsv=performance("A1","unknown",false);expect(()=>buildDiagnostics(x,diagSource)).toThrow("cannot be below");x.businessMediaPaise=200000;const r=buildDiagnostics(x,diagSource);expect(r.platforms.map(p=>p.platform)).toEqual(["meta","google"]);expect(r.fatigue.length).toBe(2);expect(r.mer.value).toBe(2.1186);
 });
 it("checks same occurrence name/id and source, distinct duplicate/missing/mismatch, never claims live dedup",()=>{
   const x=diagInput();expect(dedup(parseEvents(x.eventCsv)).status).toBe("sample_matched");expect(dedup([]).status).toBe("unknown");
   const eventCsv=x.eventCsv+"\nLead,E1,browser\nPurchase,E2,browser\nLead,E2,server\nLead,E3,server";const r=buildDiagnostics({...x,eventCsv},diagSource);expect(r.tracking.dedup.status).toBe("review_required");expect(r.tracking.dedup.pairs.map(p=>p.status)).toEqual(["review_required","review_required","review_required"]);expect(r.recommendations.some(a=>a.stage==="Tracking QA")).toBe(true);
   expect(()=>parseEvents(x.eventCsv.replaceAll("E1","raw-customer-id"))).toThrow();
 });
 it("validates bounded exact request, missing MER pair, and denies spoofed MAC / auto-spend",()=>{
   expect(parseInput(diagInput())).toEqual(diagInput());for(const x of [{...diagInput(),mac:123},{...diagInput(),autoSpend:true},{...diagInput(),acknowledged:false},{...diagInput(),businessMediaPaise:null},{...diagInput(),checks:{}}])expect(()=>parseInput(x)).toThrow();
 });
});
