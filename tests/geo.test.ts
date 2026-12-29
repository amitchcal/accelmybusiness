import {describe,it,expect} from "vitest";
import {emptyEntity,parseInput,faqQuestions} from "../lib/geo/model";
import {buildReport,partition,wordCount,chunkTest,markdownPage,evidenceManifest,serializeSchema,DATA_NEEDED} from "../lib/geo/engine";
import {geoRequest,type Session} from "../lib/geo/http";
import {seal,verify} from "../lib/geo/sign";
import {geoInput,topic,sampleText,sourceRef} from "./geo-fixture";
const w="20000000-0000-0000-0000-000000000001",other="20000000-0000-0000-0000-000000000002",key=Buffer.alloc(32,8);
describe("US-6.2 answer-first content and schema",()=>{
 it("partitions long source without changing any sentences or numerical claims; complete chunks are 150–400 words",()=>{
   const text=Array.from({length:4},()=>sampleText).join(" ");
   const chunks=partition(text);expect(chunks.length).toBeGreaterThan(1);
   expect(chunks.every(c=>wordCount(c.join(" "))>=150&&wordCount(c.join(" "))<=400)).toBe(true);
   expect(chunks.flat().join(" ")).toBe(text);
   const r=buildReport({...geoInput(),sections:[{...geoInput().sections[0],text}]});
   expect(r.sections.every(s=>s.pass)).toBe(true);expect(r.sections.map(s=>s.body).join(" ")).toBe(text);
   expect(r.sections.map(s=>s.body.match(/\b\d+\b/g)).flat().filter(Boolean)).toEqual(["12","12","12","12"]);
 });
 it("never pads short, empty, oversize-sentence or context-dependent input with invented content",()=>{
   for(const t of ["","This works. It helps.",Array.from({length:401},()=>"word").join(" ")+"."]){
     const r=buildReport({...geoInput(),sections:[{...geoInput().sections[0],text:t}]});expect(r.sections.some(s=>!s.pass)).toBe(true);expect(r.readyForReview).toBe(false);
   }
   const t=chunkTest("What does it do?",topic,partition("This works. "+sampleText)[0],sourceRef);expect(t.issues.some(i=>i.code==="context")).toBe(true);
   expect(chunkTest("Overview",topic,partition(sampleText)[0],"").issues.map(i=>i.code)).toEqual(expect.arrayContaining(["question","source"]));
   const dup=buildReport({...geoInput(),sections:[geoInput().sections[0],geoInput().sections[0]]});expect(dup.sections.every(s=>s.issues.some(i=>i.code==="duplicate"))).toBe(true);
 });
 it("checks two/three declarative sentences and explicit subject with word boundaries",()=>{
   const p=partition(sampleText)[0];
   expect(chunkTest("What does appointment software do?",topic,p,sourceRef)).toMatchObject({pass:true});
   expect(chunkTest("What does app do?","app",p,sourceRef).issues.some(i=>i.code==="subject")).toBe(true);
   expect(chunkTest("What is appointment software?",topic,["Question?","Also a fragment",...p],sourceRef).issues.some(i=>i.code==="opening")).toBe(true);
   expect(chunkTest("What is appointment software?",topic,["The interface is simple.","Customers select a slot.",...p],sourceRef).opening).toContain(p[0]);
 });
 it("generates twenty distinct question templates, missing evidence never becomes a fabricated answer or FAQ schema",()=>{
   const x=geoInput(),r=buildReport(x);expect(r.faqs).toHaveLength(20);expect(new Set(faqQuestions(topic)).size).toBe(20);expect(r.faqs.every(f=>f.answer===DATA_NEEDED&&!f.complete)).toBe(true);expect(r.schema["@graph"]).toHaveLength(0);
   x.faqs[0]={answer:"Fictional sample answer.",sourceRef};x.faqs[1]={answer:"No evidence supplied.",sourceRef:""};const q=buildReport(x);
   expect(q.faqs[1].answer).toBe(DATA_NEEDED);expect(q.schema["@graph"][0]).toEqual({"@type":"FAQPage",mainEntity:[{"@type":"Question",name:q.faqs[0].question,acceptedAnswer:{"@type":"Answer",text:"Fictional sample answer."}}]});
 });
 it("generates only actual supplied properties for Organization, LocalBusiness, Person and Product",()=>{
   const x=geoInput(true);
   x.entities.push({...emptyEntity("LocalBusiness"),name:"Demo local",sourceRef,address:{streetAddress:"Sample Street",addressLocality:"Sample city",addressCountry:"IN",addressRegion:"",postalCode:""}},{...emptyEntity("Person"),name:"Sample author",sourceRef,jobTitle:"Editor"},{...emptyEntity("Product"),name:"Sample product",sourceRef,sku:"SKU-12",brand:"Demo brand"});
   const r=buildReport(parseInput(x)),nodes=r.schema["@graph"];
   expect(nodes[0]).toEqual({"@type":"Organization",name:"Demo Organization",url:"https://client.example.com/",sameAs:["https://profiles.example.com/demo"]});
   expect(nodes[1]).toEqual({"@type":"LocalBusiness",name:"Demo local",address:{"@type":"PostalAddress",streetAddress:"Sample Street",addressLocality:"Sample city",addressCountry:"IN"}});
   expect(nodes[2]).toEqual({"@type":"Person",name:"Sample author",jobTitle:"Editor"});
   expect(nodes[3]).toEqual({"@type":"Product",name:"Sample product",sku:"SKU-12",brand:{"@type":"Brand",name:"Demo brand"}});
   expect(JSON.stringify(nodes)).not.toMatch(/"offers"|"aggregateRating"|"review"|"price"/);
   expect(r.readyForReview).toBe(true);
 });
 it("blocks incomplete schema, invalid comparison, and data markers even when other content passes",()=>{
   const x=geoInput(true);x.entities.push({...emptyEntity("LocalBusiness"),name:"Sample",sourceRef});x.comparison.rows[0].right="";x.faqs[0].answer="[DATA NEEDED]";
   const r=buildReport(x);expect(r.readyForReview).toBe(false);expect(r.entities[1].node).toBeNull();expect(r.comparisonIssues.length).toBeGreaterThan(0);expect(r.schemaIssues.length).toBeGreaterThan(0);
   const y=geoInput(true);y.comparison={mode:"not_applicable",left:"",right:"",rows:[]};expect(buildReport(y).readyForReview).toBe(true);
 });
 it("validates exact input, bounded fields, strict type fields, and public URLs",()=>{
   const x=geoInput(true);expect(parseInput(x)).toEqual(x);
   for(const v of [{...x,acknowledged:false},{...x,faqs:[]},{...x,topic:"[DATA NEEDED]"},{...x,entities:[{...x.entities[0],rating:5}]},{...x,entities:[{...x.entities[0],jobTitle:"Director"}]},{...x,entities:[{...x.entities[0],url:"javascript:alert(1)"}]},{...x,entities:[{...x.entities[0],url:"https://127.0.0.1"}]},{...x,entities:[{...x.entities[0],url:"https://client.example.com/?token=x"}]},{...x,entities:[{...x.entities[0],url:"https://client.example.com/a b"}]},{...x,comparison:{...x.comparison,mode:"unknown"}}])expect(()=>parseInput(v)).toThrow();
 });
 it("produces H2 Markdown, escaped text, comparison table, matched FAQ and source manifest",()=>{
   const x=geoInput(true);x.faqs[0].answer="Use <script> text | not executable.";const r=buildReport(x),m=markdownPage(r);
   expect(m).toContain("## What does appointment software do?");expect(m).toContain("| Criterion | Demo A | Demo B |");expect(m).toContain("| Sample slots | 12 | 14 |");expect(m).toContain("&lt;script&gt;");expect(m).not.toContain("<script>");expect(serializeSchema(r)).not.toContain("<script>");expect(JSON.parse(serializeSchema(r))).toEqual(r.schema);expect(m).toContain("### "+r.faqs[0].question);
   expect(evidenceManifest(r).faqs[0].sourceRef).toBe(sourceRef);expect(r.sourceHash).toMatch(/^[a-f0-9]{64}$/);expect(buildReport({...x,topic:"Changed"}).sourceHash).not.toBe(r.sourceHash);
 });
 it("binds receipt to exact report, workspace and expiry",()=>{
   const r=buildReport(geoInput(true)),q=seal(key,w,r,1000);
   expect(verify(key,w,r,q,1001)).toBe(true);expect(verify(key,other,r,q,1001)).toBe(false);expect(verify(key,w,{...r,topic:"Other"},q,1001)).toBe(false);expect(verify(key,w,r,q,q.expiresAt+1)).toBe(false);
 });
 it("requires fact and original-data attestation, reviewer role, signed report, no gaps and exports without publishing",async()=>{
   const req=(command:unknown,origin="https://app.example.com")=>new Request("https://app.example.com/api/geo",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(command)});
   let reviewer=false;const s:Session={kind:"ready",key,access:async(id,review)=>id===w&&(!review||reviewer)?{workspaceName:"Demo",role:reviewer?"owner":"editor"}:null};
   const resp=await geoRequest(req({operation:"generate",input:geoInput(true)}),s,w);expect(resp.status).toBe(200);const b=await resp.json();expect(b.exportAllowed).toBe(false);
   const review={operation:"review",report:b.report,receipt:b.receipt,factsChecked:true,originalDataChecked:true};
   expect((await geoRequest(req(review),s,w)).status).toBe(404);reviewer=true;
   expect((await geoRequest(req({...review,originalDataChecked:false}),s,w)).status).toBe(400);
   expect((await geoRequest(req({...review,report:{...b.report,topic:"tampered"}}),s,w)).status).toBe(409);
   expect((await geoRequest(req(review,"https://other.example.com"),s,w)).status).toBe(403);
   const gap=await (await geoRequest(req({operation:"generate",input:geoInput()}),s,w)).json();
   expect((await geoRequest(req({...review,report:gap.report,receipt:gap.receipt}),s,w)).status).toBe(422);
   const good=await geoRequest(req(review),s,w);expect(good.status).toBe(200);const result=await good.json();expect(result.publishAllowed).toBe(false);expect(result.files.map((f:{name:string})=>f.name)).toEqual(["geo-content.md","geo-schema.json","geo-evidence-manifest.json"]);
   expect((await geoRequest(req(review),{...s,key:null},w)).status).toBe(503);
 });
});
