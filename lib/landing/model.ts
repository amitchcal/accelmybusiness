import {uuid,digest} from "../privacy/model";
import {scrubPii} from "../security/pii-scrubber";
import type {FunnelType} from "../path/model";
export const FORMATS=["opt_in","workshop","long_form","vsl","local_service"] as const;
export type Format=typeof FORMATS[number];
export const FORMAT_LABELS:Record<Format,string>={opt_in:"Opt-in",workshop:"₹99 workshop",long_form:"Long-form sales",vsl:"Video sales letter",local_service:"Local service"};
export const COMPATIBLE:Record<FunnelType,readonly Format[]>={direct:["long_form","vsl"],lead_magnet:["opt_in","vsl"],workshop:["workshop"],whatsapp:["local_service"],call_booking:["local_service","vsl"],ecommerce:["long_form","vsl"]};
export type BrainOption={id:string;content_hash:string;version:number;audience:string;offer:string;faq:string;tone:string};
export type PathOption={id:string;payload_hash:string;funnel_type:FunnelType;headline:string;basePaise:number;tier:string};
export type Copy={audience:string;offer:string;faq:string};
export type LandingInput={pathId:string;pathHash:string;brainId:string;brainHash:string;format:Format;copy:Copy};
export type LandingContext={headline:string;funnelType:FunnelType;basePaise:number;tier:string;brainVersion:number;copy:Copy};
export type LandingDraft={id:string;created_at:string;created_by:string;path_id:string;path_hash:string;brain_id:string;brain_hash:string;format:Format;context_json:LandingContext;payload_hash:string;template_version:1};
export type ReviewReceipt={id:string;draft_id:string;draft_hash:string;created_at:string;created_by:string;confirmed_ids:number[]};
export type LandingState={workspaceName:string;role:string;brain:BrainOption|null;paths:PathOption[];drafts:LandingDraft[];reviews:ReviewReceipt[]};
export type LandingMutation={outcome:"ok";draft:LandingDraft}|{outcome:"reviewed";receipt:ReviewReceipt}|{outcome:"conflict"}|{outcome:"incompatible"};
export type Command={operation:"generate";input:LandingInput;privacyReviewed:true}|{operation:"review";draftId:string;expectedHash:string;confirmedIds:number[];acknowledged:true};
const obj=(x:unknown):Record<string,unknown>=>{if(!x||typeof x!=="object"||Array.isArray(x))throw new Error("Expected an object.");return x as Record<string,unknown>;};
const exact=(o:Record<string,unknown>,keys:readonly string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function safeCopy(v:unknown,max=2500,required=false):string{
 if(typeof v!=="string"||v.length>max||(required&&!v.trim())||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/u.test(v))throw new Error("Invalid page copy or length.");
 if(Object.keys(scrubPii(v).counts).length)throw new Error("Possible sensitive identifier in page copy. Remove it before exporting.");
 return v;
}
export function parseLandingInput(v:unknown):LandingInput{
 const x=obj(v);if(!exact(x,["pathId","pathHash","brainId","brainHash","format","copy"])||typeof x.pathId!=="string"||!uuid.test(x.pathId)||typeof x.brainId!=="string"||!uuid.test(x.brainId)||typeof x.pathHash!=="string"||!digest.test(x.pathHash)||typeof x.brainHash!=="string"||!digest.test(x.brainHash)||!FORMATS.includes(x.format as Format))throw new Error("Choose an exact PATH blueprint and active Brain version.");
 const copy=obj(x.copy);if(!exact(copy,["audience","offer","faq"]))throw new Error("Invalid copy fields.");
 return {...x,pathId:x.pathId.toLowerCase(),brainId:x.brainId.toLowerCase(),copy:{audience:safeCopy(copy.audience,2500,true),offer:safeCopy(copy.offer,2500,true),faq:safeCopy(copy.faq,2500,true)}} as LandingInput;
}
// Manual-only point IDs. Automated and blocking points cannot be manually overridden.
export const MANUAL_IDS=[5,6,11,12,23,29,30,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58] as const;
export function parseCommand(v:unknown):Command{
 const x=obj(v);if(x.operation==="generate"&&exact(x,["operation","input","privacyReviewed"])&&x.privacyReviewed===true)return {operation:"generate",input:parseLandingInput(x.input),privacyReviewed:true};
 if(x.operation==="review"&&exact(x,["operation","draftId","expectedHash","confirmedIds","acknowledged"])&&x.acknowledged===true&&typeof x.draftId==="string"&&uuid.test(x.draftId)&&typeof x.expectedHash==="string"&&digest.test(x.expectedHash)&&Array.isArray(x.confirmedIds)&&x.confirmedIds.length<=MANUAL_IDS.length&&new Set(x.confirmedIds).size===x.confirmedIds.length&&x.confirmedIds.every(i=>typeof i==="number"&&MANUAL_IDS.includes(i as typeof MANUAL_IDS[number])))return {operation:"review",draftId:x.draftId.toLowerCase(),expectedHash:x.expectedHash,confirmedIds:[...x.confirmedIds].sort((a,b)=>a-b),acknowledged:true};
 throw new Error("Invalid landing draft or human review request.");
}
