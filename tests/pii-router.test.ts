import { describe,it,expect,vi } from "vitest";
import { scrubPii } from "../lib/security/pii-scrubber";
import { resolveRoute,runModel,GROUNDING_RULES } from "../lib/ai/router";
describe("privacy guardrails",()=>{
 it("redacts sample identifiers and supplied names",()=>{const raw="Mira Sen, mira@example.test, +91 98765 43210, ABCDE1234F, 1234 5678 9012, mira@bank, 4111 1111 1111 1111";const result=scrubPii(raw,["Mira Sen"]);for(const id of raw.split(", "))expect(result.text).not.toContain(id);expect(result.text).toContain("C001");expect(result.requiresReview).toBe(true);});
 it("does not claim unknown names are scrubbed",()=>expect(scrubPii("Unknown Person").requiresReview).toBe(true));
 it("rejects oversized input",()=>expect(()=>scrubPii("x".repeat(1000001))).toThrow());
});
describe("model routing",()=>{
 const env={AI_TIER_2_PROVIDER:"openai",AI_TIER_2_MODEL:"configured-test-model"};
 it("resolves configured route",()=>expect(resolveRoute("TIER_2_WORKHORSE",env)).toEqual({provider:"openai",model:"configured-test-model"}));
 it("fails closed on absent or unknown provider",()=>{expect(()=>resolveRoute("TIER_1_FRONTIER",env)).toThrow();expect(()=>resolveRoute("TIER_2_WORKHORSE",{...env,AI_TIER_2_PROVIDER:"unknown"})).toThrow();});
 it("injects grounding and returns review-required output",async()=>{const generate=vi.fn(async()=>"Draft");const result=await runModel({tier:"TIER_2_WORKHORSE",env,prompt:{text:"Fictional data",reviewedForExternalInference:true},adapters:{openai:{generate}}});expect(generate).toHaveBeenCalledWith({model:"configured-test-model",system:GROUNDING_RULES,prompt:"Fictional data"});expect(result.requiresHumanApproval).toBe(true);});
 it("does not fall back if provider disabled",async()=>expect(runModel({tier:"TIER_2_WORKHORSE",env,prompt:{text:"Test",reviewedForExternalInference:true},adapters:{}})).rejects.toThrow("disabled"));
});
