import rules from "./catalog.json";
import {uuid,digest} from "../privacy/model";
import {scrubPii} from "../security/pii-scrubber";
export const RULES=rules;
export const KINDS=["landing","checkout","ad"] as const;
export type Kind=typeof KINDS[number];
export type Observation="unknown"|"clear"|"issue";
export type Observations=Record<string,Observation>;
export type Finding={id:string;state:"blocked"|"unknown"|"observed_clear";signal:string|null};
export type Input={kind:Kind;copy:string;observations:Observations;landingId:string|null;landingHash:string|null;privacyReviewed:true};
export type Audit={id:string;kind:Kind;copy_text:string;observations:Observations;findings:Finding[];landing_id:string|null;landing_hash:string|null;payload_hash:string;rule_version:1;created_at:string;created_by:string;status:"pending_review"|"cleared"|"rejected";reviewed_by:string|null;reviewed_at:string|null};
export type State={workspaceName:string;role:string;audits:Audit[];landings:{id:string;hash:string;headline:string}[]};
export type Mutation={outcome:"ok";audit:Audit}|{outcome:"conflict"|"blocked"};
export type Gate={outcome:"ok"|"blocked";complianceCleared:boolean;payloadHash:string;launchAllowed:false};
export type Command={operation:"create";input:Input}|{operation:"review";id:string;expectedHash:string;decision:"clear"|"reject";acknowledged:true}|{operation:"gate";id:string;expectedHash:string};
export const initialObservations=():Observations=>Object.fromEntries(RULES.map(r=>[r.id,"unknown"]));
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Expected an object.");return v as Record<string,unknown>;};
const exact=(o:Record<string,unknown>,keys:string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function parseInput(v:unknown):Input{
 const x=object(v);if(!exact(x,["kind","copy","observations","landingId","landingHash","privacyReviewed"])||!KINDS.includes(x.kind as Kind)||x.privacyReviewed!==true||typeof x.copy!=="string")throw Error("Choose a source and acknowledge public-copy storage.");
 const obs=object(x.observations);if(!exact(obs,RULES.map(r=>r.id))||Object.values(obs).some(k=>!["unknown","clear","issue"].includes(k as string)))throw Error("Every rule needs an observation.");
 if(x.landingId===null){if(x.landingHash!==null||!x.copy.trim()||x.copy.length>16000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/u.test(x.copy)||Object.keys(scrubPii(x.copy).counts).length)throw Error("Paste bounded public-facing text without personal identifiers or secrets.");}
 else if(x.kind!=="landing"||typeof x.landingId!=="string"||!uuid.test(x.landingId)||typeof x.landingHash!=="string"||!digest.test(x.landingHash)||x.copy!=="")throw Error("Choose the exact saved landing draft.");
 return {...x,landingId:typeof x.landingId==="string"?x.landingId.toLowerCase():null} as Input;
}
export function parseCommand(v:unknown):Command{
 const x=object(v);
 if(x.operation==="create"&&exact(x,["operation","input"]))return {operation:"create",input:parseInput(x.input)};
 if(typeof x.id==="string"&&uuid.test(x.id)&&typeof x.expectedHash==="string"&&digest.test(x.expectedHash)){
 if(x.operation==="gate"&&exact(x,["operation","id","expectedHash"]))return {operation:"gate",id:x.id.toLowerCase(),expectedHash:x.expectedHash};
 if(x.operation==="review"&&exact(x,["operation","id","expectedHash","decision","acknowledged"])&&x.acknowledged===true&&(x.decision==="clear"||x.decision==="reject"))return {operation:"review",id:x.id.toLowerCase(),expectedHash:x.expectedHash,decision:x.decision,acknowledged:true};
 }
 throw Error("Invalid audit command.");
}
export function reviewEligible(a:Audit){return a.status==="pending_review"&&a.rule_version===1&&a.findings.length===RULES.length&&RULES.every(r=>a.findings.filter(f=>f.id===r.id&&f.state==="observed_clear").length===1);}
