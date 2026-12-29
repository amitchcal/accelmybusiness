import {describe,it,expect} from "vitest";
import {parseResearchInput,parseEvidence,distinctSources} from "../lib/research/model";
import {buildResearch,checkSources} from "../lib/research/pipeline";
import {ads,reviews,input} from "./research-fixture";
describe("US-3.1 deterministic DEPTH research",()=>{
 const report=()=>buildResearch(parseResearchInput(input));
 it("requires authorized privacy-reviewed classified evidence and 30–50 distinct reviews",()=>{
   expect(()=>parseResearchInput({...input,privacyReviewed:false})).toThrow();
   for(const n of [29,51])expect(()=>parseResearchInput({...input,reviews:Array.from({length:n},(_,i)=>"Fictional | https://sample.example.test/x | Review "+i).join("\n")})).toThrow();
   expect(()=>parseResearchInput({...input,ads:ads.replace("Fictional Beta","Fictional Alpha").replace("Fictional Gamma","Fictional Alpha")})).toThrow();
 });
 it("rejects duplicate normalized text, invalid source schemes, credentials, PII and malformed input",()=>{
   expect(()=>parseEvidence("A | https://a.test/x | Same\nB | https://b.test/y | SAME","ad")).toThrow();
   for(const u of ["javascript:alert(1)","http://a.test","https://u:p@a.test","https://127.0.0.1"])expect(()=>parseEvidence("A | "+u+" | Good\nB | https://b.test/y | Other","ad")).toThrow();
   expect(()=>parseResearchInput({...input,ads:ads.replace("Fast setup","Email fictional@example.test")})).toThrow();
   expect(()=>parseResearchInput({...input,reviews:"bad line\n"+reviews})).toThrow();
 });
 it("preserves verbatim punctuation, casing and embedded separators with exact source lineage",()=>{
   const p=parseEvidence("A | https://a.test/x | I WISH! Price | quality.  \nB | https://b.test/y | Other","ad");
   expect(p[0].quote).toBe("I WISH! Price | quality.  ");
   const r=report(),parsed=parseResearchInput(input);
   for(const id of [...r.audience.pain,...r.audience.desire])expect(r.evidence.find(e=>e.id===id)).toEqual(parsed.reviews.find(e=>e.id===id));
   expect(r.audience.pain).toContain("R01");expect(r.audience.desire).toContain("R01");
 });
 it("populates all three gap columns with source IDs and explicit verification flags",()=>{
   const r=report();
   expect(r.gaps.find(x=>x.theme==="Speed & convenience")?.category).toBe("Table Stakes");
   expect(r.gaps.find(x=>x.theme==="Price & value")?.category).toBe("Competitor Moat");
   expect(r.gaps.find(x=>x.theme==="Customization & fit")?.category).toBe("Open Gaps");
   expect(r.gaps.every(g=>g.flag==="[VERIFY]")).toBe(true);
   expect(r.claims.every(c=>c.flag==="[VERIFY]"&&c.refs.every(id=>r.evidence.some(e=>e.id===id)))).toBe(true);
 });
 it("computes the exact weighted score and does not claim market validation",()=>{
   const r=report(),s=r.scorecard.find(s=>s.theme==="Customization & fit")!;
   expect(s).toMatchObject({reviewCoverage:40,adAbsence:100,sourceBreadth:100,desireCoverage:100,total:76});
   expect(r.decision.recommendation).toContain("[VERIFY]");expect(r.decision.preMortem.length).toBe(4);expect(r.externalInference).toBe(false);
 });
 it("does not infer gaps from a single unmatched review or invent persona details",()=>{
   const r=report();expect(r.gaps.some(x=>x.theme==="Quality & outcomes")).toBe(false);
   expect(r.audience).not.toHaveProperty("age");expect(r.audience).not.toHaveProperty("income");
 });
 it("rejects same source or owner; requires manual note and acknowledgement",()=>{
   const r=report(),a=r.evidence.find(e=>e.id==="R01")!,b=r.evidence.find(e=>e.id==="R03")!;
   expect(distinctSources(a,b)).toBe(false);
   const claim=r.claims[0].id;
   expect(()=>checkSources(r,claim,"S01","S01","checked",true)).toThrow();
   expect(()=>checkSources(r,claim,"S01","S02","",true)).toThrow();
   expect(()=>checkSources(r,claim,"S01","S02","checked",false)).toThrow();
   expect(()=>checkSources(r,claim,"R01","R02","checked",true)).toThrow();
 });
 it("records two distinct manually inspected evidence sources without clearing VERIFY",()=>{
   const r=report(),claim=r.claims[0].id;
   expect(checkSources(r,claim,"S01","S02","Fictional independent sources inspected.",true)).toEqual({claimId:claim,sourceA:"S01",sourceB:"S02",note:"Fictional independent sources inspected.",status:"human_source_check_only"});
   expect(r.claims[0].flag).toBe("[VERIFY]");
 });
 it("does not mistake positive-only review themes for unmet needs",()=>{
   const parsed=parseResearchInput(input);
   parsed.reviews=parsed.reviews.map((r,i)=>({...r,quote:"The quality is great. Fictional example "+i}));
   expect(buildResearch(parsed).gaps.some(g=>g.theme==="Quality & outcomes"&&g.category==="Open Gaps")).toBe(false);
 });
 it("rejects subdomains and common country-code domain ownership as independent evidence",()=>{
   const a={id:"A01",kind:"ad" as const,publisher:"First",quote:"One",url:"https://a.brand.co.uk",host:"a.brand.co.uk"};
   expect(distinctSources(a,{...a,id:"A02",publisher:"Second",quote:"Two",host:"b.brand.co.uk"})).toBe(false);
   expect(distinctSources(a,{...a,id:"A02",publisher:" first ",quote:"Two",host:"other.co.uk"})).toBe(false);
 });
});
