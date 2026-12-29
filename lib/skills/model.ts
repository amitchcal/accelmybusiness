import {TIERS,type Tier} from "../ai/router";
import type {Answers} from "../brain/model";
export const CATEGORIES=["content","ads","sales","research","ops"] as const;
export type Category=typeof CATEGORIES[number];
export const LAYERS=["character","context_template","command","criteria","check_rules"] as const;
export const LAYER_LABELS={character:"Character",context_template:"Context",command:"Command",criteria:"Criteria",check_rules:"Check"} as const;
export type Template={name:string;trigger_description:string;category:Category;model_tier:Tier;house_rules:string}&Record<typeof LAYERS[number],string>;
export type Skill=Template&{id:string;revision:number;variables_json:string[];created_at:string;updated_at:string};
export type SkillList={workspaceName:string;role:"owner"|"admin"|"manager"|"editor";skills:Skill[]};
export type BrainContext={version:number;releaseId:string;contentHash:string;answers:Answers;sources:{organ:string;docId:string}[]};
export type Prepared={skill:Skill;brain:BrainContext};
export type SaveResult={outcome:"ok";skill:Skill}|{outcome:"conflict"};
export type PrepareResult={outcome:"ok";prepared:Prepared}|{outcome:"no_active_brain"};
export const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const EMPTY_TEMPLATE:Template={name:"",trigger_description:"",category:"content",model_tier:"TIER_2_WORKHORSE",character:"",context_template:"",command:"",criteria:"",check_rules:"[VERIFY] Mark unsupported claims or missing evidence.",house_rules:"Never invent facts, prices, testimonials or proof. Never perform external actions."};
const variablePattern=/\[([a-z][a-z0-9_]{0,31})\]/g;
export function variablesFor(t:Template):string[]{return [...new Set([...LAYERS,"house_rules"].flatMap(k=>Array.from(t[k as keyof Template].matchAll(variablePattern),m=>m[1])))].sort();}
export function parseTemplate(raw:unknown):Template{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new Error("Invalid skill template.");
 const t=raw as Record<string,unknown>,keys=["name","trigger_description","category","model_tier","house_rules",...LAYERS];
 if(Object.keys(t).length!==keys.length||!keys.every(k=>Object.hasOwn(t,k)))throw new Error("Unexpected or missing template fields.");
 if(!CATEGORIES.includes(t.category as Category)||!TIERS.includes(t.model_tier as Tier))throw new Error("Invalid category or model tier.");
 const result={...t} as Template;
 for(const k of ["name","trigger_description","house_rules",...LAYERS] as const){
   const v=t[k];if(typeof v!=="string"||!v.trim()||v.length>(k==="name"?100:k==="trigger_description"?500:3000))throw new Error("Complete all template fields within their limits.");
   result[k]=v.trim();
 }
 if(!result.check_rules.includes("[VERIFY]"))throw new Error("Check layer must contain [VERIFY] instructions.");
 if(variablesFor(result).length>20)throw new Error("Use no more than 20 variable placeholders.");
 return result;
}
export function parseValues(raw:unknown,expected:string[]):Record<string,string>{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new Error("Invalid variable values.");
 const o=raw as Record<string,unknown>;
 if(Object.keys(o).length!==expected.length||!expected.every(k=>Object.hasOwn(o,k)))throw new Error("Supply exactly the declared variables.");
 const pairs=expected.map(k=>{const v=o[k];if(typeof v!=="string"||!v.trim()||v.length>2000)throw new Error("Variable values must contain 1–2,000 characters.");return [k,v.trim()];});
 return Object.fromEntries(pairs);
}
export type SkillCommand={operation:"create";template:Template}|{operation:"update";skillId:string;revision:number;template:Template}|{operation:"run";skillId:string;revision:number;values:Record<string,unknown>};
export function parseSkillCommand(raw:unknown):SkillCommand{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new Error("Invalid skill command.");
 const x=raw as Record<string,unknown>,len=Object.keys(x).length;
 if(x.operation==="create"&&len===2&&Object.hasOwn(x,"template"))return {operation:"create",template:parseTemplate(x.template)};
 if((x.operation==="update"||x.operation==="run")&&len===4&&typeof x.skillId==="string"&&uuid.test(x.skillId)&&typeof x.revision==="number"&&Number.isSafeInteger(x.revision)&&x.revision>=1&&x.revision<=2147483646){
   if(x.operation==="update"&&Object.hasOwn(x,"template"))return {operation:"update",skillId:x.skillId,revision:x.revision,template:parseTemplate(x.template)};
   if(x.operation==="run"&&x.values&&typeof x.values==="object"&&!Array.isArray(x.values))return {operation:"run",skillId:x.skillId,revision:x.revision,values:x.values as Record<string,unknown>};
 }
 throw new Error("Invalid skill command.");
}
