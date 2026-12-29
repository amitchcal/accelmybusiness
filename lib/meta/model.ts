import {uuid,digest} from "../privacy/model";
import {scrubPii} from "../security/pii-scrubber";
import {MAX_PAISE} from "../economics/sheet";
import concepts from "./concepts.json";
import type {Approval} from "../approvals/model";
export const CONCEPTS=concepts;
export const STRUCTURES=["two_campaigns","three_ad_sets"] as const;
export const EVENTS=["lead","purchase"] as const;
export const TIERS=["entry","good","better","best"] as const;
export type Input={offerId:string;offerHash:string;economicsId:string;tier:typeof TIERS[number];structure:typeof STRUCTURES[number];event:typeof EVENTS[number];dailyBudgetPaise:number;campaignCode:string;draftCopy:string;privacyReviewed:true};
export type Concept=typeof CONCEPTS[number];
export type AdSet={key:string;name:string;campaign:string;budgetPaise:number;phase:"test"|"scale_only"|"both";include:string[];exclude:string[];adKeys:string[];ads:{name:string;conceptKey:string}[]};
export type Result={scope:string;tierPricePaise:number;outcome:string;deliveryScope:string;macPaise:number;eventCeilingPaise:number;dailyBudgetPaise:number;coldBudgetPaise:number;warmBudgetPaise:number;campaigns:{name:string;budgetMode:"ABO"|"CBO";phase:string}[];adSets:AdSet[];concepts:Concept[];copySignals:{id:string;title:string}[];weeklyColdEventsAtCeiling:number|null;weeklyWarmEventsAtCeiling:number|null;requiredDailyNetPaise:number|null;utm:string;safeZones:{ratio:string;width:number;height:number;top:number;bottom:number;left:number;right:number;basis:string}[];economicsAovPaise:number;offerUnprofitable:boolean;launchAllowed:false};
export type Plan={id:string;created_at:string;offer_id:string;offer_hash:string;economics_id:string;economics_hash:string;payload_hash:string;template_version:1;input_json:Input;result_json:Result};
export type State={workspaceName:string;role:string;offers:{id:string;hash:string;name:string;goal:string}[];economics:{id:string;name:string;mac:number;maxLeadCost:number;maxNetMediaCpa:number;aov:number}[];plans:Plan[]};
export type Mutation={outcome:"ok";plan:Plan}|{outcome:"conflict"};
export type Submit={outcome:"ok";entry:Approval}|{outcome:"conflict"|"economics_blocked"};
export type Gate={outcome:"ok"|"blocked";humanApprovalRecorded:boolean;approvalStatus:string|null;approvalId:string|null;complianceVerified:false;launchAllowed:false};
export type Command={operation:"create";input:Input}|{operation:"submit"|"gate";id:string;expectedHash:string};
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Expected an object.");return v as Record<string,unknown>;};
const exact=(o:Record<string,unknown>,keys:string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function parseInput(v:unknown):Input{
 const x=object(v);
 if(!exact(x,["offerId","offerHash","economicsId","tier","structure","event","dailyBudgetPaise","campaignCode","draftCopy","privacyReviewed"])||x.privacyReviewed!==true||typeof x.offerId!=="string"||!uuid.test(x.offerId)||typeof x.economicsId!=="string"||!uuid.test(x.economicsId)||typeof x.offerHash!=="string"||!digest.test(x.offerHash)||!TIERS.includes(x.tier as Input["tier"])||!STRUCTURES.includes(x.structure as Input["structure"])||!EVENTS.includes(x.event as Input["event"]))throw Error("Choose an exact approved offer, economics snapshot and campaign options.");
 if(typeof x.dailyBudgetPaise!=="number"||!Number.isSafeInteger(x.dailyBudgetPaise)||x.dailyBudgetPaise<500||x.dailyBudgetPaise>MAX_PAISE)throw Error("Daily net media budget must be ₹5 to ₹5 crore in integer paise.");
 if(typeof x.campaignCode!=="string"||! /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(x.campaignCode)||/[0-9]{10,}/.test(x.campaignCode))throw Error("Use a short non-sensitive campaign code with letters, digits, hyphens or underscores.");
 if(typeof x.draftCopy!=="string"||!x.draftCopy.trim()||x.draftCopy.length>2000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/u.test(x.draftCopy)||Object.keys(scrubPii(x.draftCopy).counts).length)throw Error("Enter public-facing draft copy without personal identifiers or credentials.");
 return {...x,offerId:x.offerId.toLowerCase(),economicsId:x.economicsId.toLowerCase()} as Input;
}
export function parseCommand(v:unknown):Command{
 const x=object(v);
 if(x.operation==="create"&&exact(x,["operation","input"]))return {operation:"create",input:parseInput(x.input)};
 if((x.operation==="submit"||x.operation==="gate")&&exact(x,["operation","id","expectedHash"])&&typeof x.id==="string"&&uuid.test(x.id)&&typeof x.expectedHash==="string"&&digest.test(x.expectedHash))return {operation:x.operation,id:x.id.toLowerCase(),expectedHash:x.expectedHash};
 throw Error("Invalid exact-version plan request.");
}
export function allocation(budget:number,structure:Input["structure"],ceiling:number){
 if(!Number.isSafeInteger(budget)||budget<500||budget>MAX_PAISE||!Number.isSafeInteger(ceiling)||ceiling<0||ceiling>MAX_PAISE)throw Error("Invalid budget or event cost.");
 const warm=structure==="three_ad_sets"?Math.floor(budget/5):0,cold=budget-warm;
 return {coldBudgetPaise:cold,warmBudgetPaise:warm,weeklyColdEventsAtCeiling:ceiling?Math.floor(cold*7/ceiling):null,weeklyWarmEventsAtCeiling:ceiling&&warm?Math.floor(warm*7/ceiling):null,requiredDailyNetPaise:ceiling?Math.ceil(ceiling*50/7):null};
}
