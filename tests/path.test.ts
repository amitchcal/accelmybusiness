import {describe,it,expect} from "vitest";
import {parsePathInput,parsePathCommand,TYPES,GOALS} from "../lib/path/model";
import {aov,buildBlueprint,recommend} from "../lib/path/blueprint";
import {offer,pathInput as x} from "./path-fixture";
describe("US-3.3 PATH funnel blueprint and scenario math",()=>{
 it("recommends all six funnel types from declared goal, with price and readiness heuristic for direct sales",()=>{
   expect(GOALS.map(g=>recommend(g,"warm",200000))).toEqual(TYPES);
   expect(recommend("sale","cold",999999)).toBe("lead_magnet");
   expect(recommend("sale","cold",1000000)).toBe("call_booking");
 });
 it("honors manual choice while retaining recommendation and maps all six distinct handoffs",()=>{
   const plans=TYPES.map(selection=>buildBlueprint({...x,selection,tier:selection==="workshop"?"entry":"better"},offer));
   expect(plans.every(p=>p.recommendation==="direct"&&p.workshopEligible)).toBe(true);
   expect(new Set(plans.map(p=>p.steps[3].page)).size).toBe(6);
 });
 it("puts quick proof early and full objections before every handoff regardless of trust placement",()=>{
   for(const selection of TYPES)for(const readiness of ["cold","warm"] as const){
     const p=buildBlueprint({...x,selection,readiness,tier:selection==="workshop"?"entry":"better"},offer);
     expect(p.steps.map(s=>s.stage)).toEqual(["Problem Awareness","Attraction","Trust","Handoff","Handoff"]);
     expect(p.steps[0].action).toContain(x.adHeadline);expect(p.steps[1].action).toContain(x.adHeadline);expect(p.steps[1].trust).toContain("[VERIFY] "+x.quickProof);
     expect(p.steps[1].placement).toBe("early");expect(p.steps[2].trust).toContain("[VERIFY] "+x.objections);
     expect(p.steps[3].trust).toContain("unticked");expect(p.steps[4].trust).toContain("affirmative consent");
   }
   expect(buildBlueprint({...x,readiness:"cold"},offer).placement).toBe("early");
   expect(buildBlueprint(x,offer).placement).toBe("late");
 });
 it("preserves lead capture before nurture and later purchase",()=>{const p=buildBlueprint({...x,selection:"lead_magnet"},offer);expect(p.steps[2].page).toContain("Opt-in");expect(p.steps[3].page).toBe("Consent-based opt-in");expect(p.steps[4].page).toContain("later paid offer");expect(p.steps[4].trust).toContain("full objections");});
 it("does not fabricate proof, rejects mismatched approved hash and identifies workshop price mismatch",()=>{
   expect(buildBlueprint({...x,quickProof:"",objections:""},offer).steps[1].trust).toContain("[PROOF NEEDED]");
   expect(()=>buildBlueprint({...x,offerHash:"b".repeat(64)},offer)).toThrow();
   expect(buildBlueprint({...x,selection:"workshop"},offer).workshopEligible).toBe(false);
   expect(buildBlueprint({...x,selection:"workshop",tier:"entry"},offer).workshopEligible).toBe(true);
 });
 it("calculates checkout and blended AOV using rates and one final half-up rounding",()=>{
   expect(buildBlueprint(x,offer).aov).toEqual({basePaise:200000,checkoutPaise:202500,projectedPaise:207500});
   const e={label:"Extra",pricePaise:1,takeRateBps:5000,defaultSelected:false as const};
   expect(aov(1,e,e)).toEqual({basePaise:1,checkoutPaise:2,projectedPaise:2});
   expect(aov(5000000000,{...e,pricePaise:5000000000,takeRateBps:10000},{...e,pricePaise:5000000000,takeRateBps:10000}).projectedPaise).toBe(15000000000);
 });
 it("zeroes disabled add-ons, rejects fractional or over-100% rates, preselection and unexpected fields",()=>{
   const disabled={label:"",pricePaise:0,takeRateBps:0,defaultSelected:false};
   expect(buildBlueprint({...x,bump:disabled,upsell:disabled} as typeof x,offer).aov.projectedPaise).toBe(200000);
   for(const invalid of [{...x,bump:{...x.bump,defaultSelected:true}},{...x,bump:{...x.bump,takeRateBps:10001}},{...x,bump:{...x.bump,pricePaise:0.5}},{...x,bump:{...x.bump,pricePaise:0}},{...x,readiness:["cold"]},{...x,basePrice:1}])expect(()=>parsePathInput(invalid)).toThrow();
 });
 it("requires authorization acknowledgement, headline and privacy-safe text",()=>{
   expect(()=>parsePathCommand({operation:"generate",input:x,privacyReviewed:false})).toThrow();
   expect(()=>parsePathInput({...x,adHeadline:" "})).toThrow();
   expect(()=>parsePathInput({...x,quickProof:"fake@example.test"})).toThrow();
 });
});
