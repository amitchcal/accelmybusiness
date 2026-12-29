import {describe,it,expect} from "vitest";
import {parseStackInput,parseStackCommand,parseChecklist} from "../lib/stack/model";
import {buildCanvas,economics} from "../lib/stack/canvas";
import {stackInput as x,stackChecks} from "./stack-fixture";
describe("US-3.2 STACK canvas",()=>{
 it("generates exact three-tier pricing, middle-tier highlight, five paid/free levels and three naming candidates",()=>{
   const r=buildCanvas(x);
   expect(r.pricing.map(p=>[p.label,p.recommended,p.marginBps])).toEqual([["Good",false,5000],["Better",true,6000],["Best",false,6000]]);
   expect(r.ladder.map(p=>p.pricePaise)).toEqual([0,20000,100000,200000,400000]);
   expect(r.nameIdeas).toHaveLength(3);expect(r.valueScore).toBe(4);expect(r.marginPass).toBe(true);expect(r.canvas.guarantee).toContain("Revision");
 });
 it("checks exact contribution margin using integer paise even near boundaries",()=>{
   expect(economics(3,1,6667)).toMatchObject({contributionPaise:2,marginBps:6666,meetsTarget:false});
   expect(economics(3,4,1)).toMatchObject({contributionPaise:-1,marginBps:-3334,meetsTarget:false});
   expect(economics(5000000000,2500000000,5000).meetsTarget).toBe(true);
 });
 it("includes the entry offer and every paid tier in margin eligibility",()=>{
   expect(buildCanvas({...x,entryCostPaise:19000}).marginPass).toBe(false);
   expect(buildCanvas({...x,tiers:[x.tiers[0],{...x.tiers[1],costPaise:200001},x.tiers[2]]}).marginPass).toBe(false);
 });
 it("requires both evidence attachments and rejects unknown/spoofed fields, detectable PII and blank text",()=>{
   for(const input of [{...x,offerDoc:""},{...x,audienceProfile:" "},{...x,workspaceId:"spoof"},{...x,offerDoc:"Contact fictional@example.test"}])expect(()=>parseStackInput(input)).toThrow();
 });
 it("rejects invalid exact monetary inputs, nonascending levels, uncontrolled guarantee types and zero value scores",()=>{
   for(const input of [{...x,entryPricePaise:100000},{...x,entryCostPaise:0.5},{...x,targetMarginBps:0},{...x,guarantee:"guaranteed_revenue"},{...x,effortScore:0},{...x,deliveryDays:3651},{...x,tiers:[x.tiers[0],x.tiers[0],x.tiers[2]]}])expect(()=>parseStackInput(input)).toThrow();
 });
 it("requires explicit privacy acknowledgment and every review checkbox",()=>{
   expect(()=>parseStackCommand({operation:"create",input:x,privacyReviewed:false})).toThrow();
   expect(()=>parseChecklist({...stackChecks,controlledPromise:false})).toThrow();
   expect(()=>parseChecklist({...stackChecks,extra:true})).toThrow();
   expect(parseChecklist(stackChecks)).toEqual(stackChecks);
 });
 it("does not equate desired customer result with a guarantee and keeps inference disabled",()=>{
   const r=buildCanvas({...x,guarantee:"none",specificOutcome:"Fictional 10x revenue goal"});expect(r.canvas.guarantee).toBe("No guarantee proposed");expect(r.externalInference).toBe(false);
 });
});
