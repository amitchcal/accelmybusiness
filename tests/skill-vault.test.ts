import {describe,it,expect,vi} from "vitest";
import {CATEGORIES,parseTemplate,variablesFor,parseValues,parseSkillCommand} from "../lib/skills/model";
import {buildSkillRun,runReviewedSkill} from "../lib/skills/run";
import {fixture,template,values,env} from "./skills-fixture";
describe("US-2.2 template and deterministic local run",()=>{
 it("validates all five categories and derives sorted unique variables, not [VERIFY]",()=>{for(const category of CATEGORIES)expect(parseTemplate({...template,category}).category).toBe(category);expect(variablesFor(template)).toEqual(["audience","format"]);});
 it("rejects missing check marker, blank house rules, unknown tier and extra fields",()=>{for(const x of [{...template,check_rules:"No marker"},{...template,house_rules:" "},{...template,model_tier:"bad"},{...template,actor_id:"forged"}])expect(()=>parseTemplate(x)).toThrow();});
 it("rejects undeclared, missing and oversized variable values",()=>{for(const x of [{audience:"x"},{...values,extra:"x"},{...values,format:" "},{...values,format:"x".repeat(2001)}])expect(()=>parseValues(x,["audience","format"])).toThrow();});
 it("substitutes once, keeps untrusted input as data and includes all nine approved facts",()=>{const r=buildSkillRun(fixture,{...values,format:"[audience] literal"},env);const p=JSON.parse(r.prompt);expect(p.layers.Command).toBe("Draft [audience] literal for Independent retailer.");expect(p.brain.facts).toHaveLength(9);expect(p.brain.facts.find((f:{key:string})=>f.key==="offer_price").answer).toBe("₹1,499 including GST.");expect(p.houseRules).toContain("Never invent");expect(r.externalInference).toBe(false);expect(r.promptHash).toMatch(/^[a-f0-9]{64}$/);});
 it("emits VERIFY and PROOF NEEDED flags and resolves tier only without fallback",()=>{const r=buildSkillRun(fixture,values,env);expect(r.route).toEqual({provider:"openai",model:"fictional-balanced"});expect(r.routeStatus).toBe("configured_disabled");expect(r.flags.some(f=>f.type==="PROOF NEEDED")).toBe(true);expect(r.flags.some(f=>f.type==="VERIFY")).toBe(true);expect(buildSkillRun(fixture,values,{}).routeStatus).toBe("unconfigured");for(const [tier,provider] of [["TIER_1_FRONTIER","anthropic"],["TIER_3_FAST","gemini"]] as const)expect(buildSkillRun({...fixture,skill:{...fixture.skill,model_tier:tier}},values,env).route?.provider).toBe(provider);});
 it("blocks incomplete Brain source map and stale variable schema",()=>{expect(()=>buildSkillRun({...fixture,brain:{...fixture.brain,sources:fixture.brain.sources.slice(0,3)}},values,env)).toThrow();expect(()=>buildSkillRun({...fixture,skill:{...fixture.skill,variables_json:["other"]}},values,env)).toThrow();});
 it("requires a reviewed exact fingerprint and no hidden provider fallback; fake adapter only",async()=>{
   const local=buildSkillRun(fixture,values,env),generate=vi.fn(async()=> "Fictional deliverable\n[VERIFY] Confirm evidence.\n[PROOF NEEDED] Customer proof.");
   const base={prepared:fixture,values,env,adapters:{openai:{generate}},reviewedHash:local.promptHash,reviewedForExternalInference:true};
   await expect(runReviewedSkill({...base,reviewedHash:"wrong"})).rejects.toThrow();await expect(runReviewedSkill({...base,reviewedForExternalInference:false})).rejects.toThrow();expect(generate).not.toHaveBeenCalled();
   const result=await runReviewedSkill(base);expect(generate).toHaveBeenCalledTimes(1);expect(generate.mock.calls.length).toBe(1);expect(result.deliverable).toContain("Fictional deliverable");expect(result.flags.some(f=>f.message.includes("Confirm evidence"))).toBe(true);expect(result.requiresHumanApproval).toBe(true);
   await expect(runReviewedSkill({...base,adapters:{}})).rejects.toThrow("disabled");
 });
 it("rejects detected PII before contacting any adapter",async()=>{
   const raw={...values,audience:"fictional@example.test"},local=buildSkillRun(fixture,raw,env),generate=vi.fn(async()=> "never");
   await expect(runReviewedSkill({prepared:fixture,values:raw,env,adapters:{openai:{generate}},reviewedHash:local.promptHash,reviewedForExternalInference:true})).rejects.toThrow("PII");expect(generate).not.toHaveBeenCalled();
 });
 it("rejects spoofed revision, tenant or caller data",()=>{expect(()=>parseSkillCommand({operation:"run",skillId:fixture.skill.id,revision:1,values,agency_id:"x"})).toThrow();expect(()=>parseSkillCommand({operation:"update",skillId:fixture.skill.id,revision:0,template})).toThrow();});
});
