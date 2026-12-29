import {createHash} from "node:crypto";
import {GROUNDING_RULES,resolveRoute,runModel,type ModelAdapter,type Provider,type Route} from "../ai/router";
import {QUESTIONS,ORGANS} from "../brain/model";
import {LAYERS,LAYER_LABELS,parseValues,variablesFor,type Prepared} from "./model";
import {scrubPii} from "../security/pii-scrubber";
export type VerifyFlag={type:"VERIFY"|"PROOF NEEDED";message:string};
export type LocalRun={mode:"local_preview";skillId:string;skillRevision:number;brainVersion:number;tier:Prepared["skill"]["model_tier"];route:Route|null;routeStatus:"unconfigured"|"configured_disabled";prompt:string;promptHash:string;deliverable:string;flags:VerifyFlag[];externalInference:false};
const hash=(s:string)=>createHash("sha256").update(s,"utf8").digest("hex");
const mark=(text:string):VerifyFlag[]=>text.split(/\r?\n/).flatMap(line=>{
 const matches=[...new Set(Array.from(line.matchAll(/\[(VERIFY|PROOF NEEDED)\]/g),m=>m[1] as VerifyFlag["type"]))];
 return matches.map(type=>({type,message:line.trim().slice(0,500)}));
});
const unique=(flags:VerifyFlag[])=>[...new Map(flags.map(f=>[f.type+":"+f.message,f])).values()];
export function buildSkillRun(p:Prepared,raw:unknown,env:Record<string,string|undefined>):LocalRun{
 const {skill,brain}=p,declared=variablesFor(skill);
 if(JSON.stringify(declared)!==JSON.stringify(skill.variables_json))throw new Error("Skill variable schema mismatch.");
 const values=parseValues(raw,declared);
 const substitute=(v:string)=>v.replace(/\[([a-z][a-z0-9_]{0,31})\]/g,(_,key:string)=>values[key]??"");
 const layers=Object.fromEntries(LAYERS.map(k=>[LAYER_LABELS[k],substitute(skill[k])]));
 const houseRules=substitute(skill.house_rules);
 const facts=QUESTIONS.map(q=>({organ:ORGANS[q.organ],key:q.key,answer:brain.answers[q.key],source:brain.sources.find(s=>s.organ===q.organ)?.docId??null}));
 if(facts.some(f=>typeof f.answer!=="string"||!f.source)||brain.sources.length!==4)throw new Error("Active Business Brain incomplete.");
 const prompt=JSON.stringify({grounding:GROUNDING_RULES,skill:{name:skill.name,revision:skill.revision,category:skill.category,trigger:skill.trigger_description},layers,houseRules,brain:{version:brain.version,releaseId:brain.releaseId,contentHash:brain.contentHash,facts},variables:values},null,2);
 let route:Route|null=null;try{route=resolveRoute(skill.model_tier,env);}catch{/* No fallback provider. */}
 const flags:VerifyFlag[]=[{type:"VERIFY",message:"External model generation is disabled; local packet only."}];
 for(const f of facts){
   if(/\b(not documented|unknown|not available|not provided|no (?:verified )?(?:proof|testimonials|evidence))\b/i.test(f.answer))
     flags.push({type:f.key==="offer_proof"?"PROOF NEEDED":"VERIFY",message:f.key+": "+f.answer.slice(0,200)});
   flags.push(...mark(f.answer));
 }
 for(const v of [...Object.values(layers),houseRules,...Object.values(values)])flags.push(...mark(v));
 const deliverable=["LOCAL TASK PACKET (not AI-generated copy)",skill.name,"Category: "+skill.category,"Business Brain version: "+brain.version,"Task: "+layers.Command,"Success criteria: "+layers.Criteria,"Approved-source excerpts:",...facts.map(f=>f.organ+" / "+f.key+": "+f.answer+" (source "+f.source+")"),"Review instructions: "+layers.Check,"House rules: "+houseRules].join("\n\n");
 return {mode:"local_preview",skillId:skill.id,skillRevision:skill.revision,brainVersion:brain.version,tier:skill.model_tier,route,routeStatus:route?"configured_disabled":"unconfigured",prompt,promptHash:hash(prompt),deliverable,flags:unique(flags),externalInference:false};
}
/** Future adapter seam. No production endpoint invokes this; exact cleared prompt hash and adapter required. */
export async function runReviewedSkill(input:{prepared:Prepared;values:unknown;env:Record<string,string|undefined>;adapters:Partial<Record<Provider,ModelAdapter>>;reviewedHash:string;reviewedForExternalInference:boolean}){
 const local=buildSkillRun(input.prepared,input.values,input.env);
 if(!input.reviewedForExternalInference||input.reviewedHash!==local.promptHash)throw new Error("Exact prompt requires external inference review.");
 // Fail closed rather than silently change a reviewed prompt. Detection is best-effort, not proof of anonymity.
 if(Object.keys(scrubPii(local.prompt).counts).length)throw new Error("Potential PII; scrub and re-review before external inference.");
 const result=await runModel({tier:local.tier,prompt:{text:local.prompt,reviewedForExternalInference:true},env:input.env,adapters:input.adapters});
 return {mode:"model_draft" as const,deliverable:result.text,route:result.route,flags:unique([...local.flags.filter(f=>f.message!=="External model generation is disabled; local packet only."),...mark(result.text)]),requiresHumanApproval:true as const};
}
