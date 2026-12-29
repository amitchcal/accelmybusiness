import {uuid,digest} from "../privacy/model";
import {scrubPii} from "../security/pii-scrubber";
import catalog from "./negatives.json";
import type {Approval} from "../approvals/model";
export const NEGATIVES=catalog;
export const CATEGORIES=["jobs","free","learning","support"] as const;
export type Category=typeof CATEGORIES[number];
export type Input={campaignCode:string;landingUrl:string;seeds:string[];negativeCategories:Category[];customNegatives:string[];privacyReviewed:true};
export type Term={term:string;theme:string;state:"eligible"|"negative_conflict"|"policy_review"|"research_or_support"|"intent_unverified";negative:string|null};
export type RSA={headlines:string[];descriptions:string[];callouts:string[];sitelinkSuggestions:{text:string;url:null}[];assetStatus:"verification_required"};
export type Group={theme:string;name:string;keywords:{term:string;matchTypes:["Phrase","Exact"]}[];rsa:RSA;pmax:{name:string;searchThemes:string[];headlines:string[];longHeadlines:string[];descriptions:string[];requiredAssets:string[];ready:false}};
export type Result={campaign:string;pmaxCampaign:string;landingUrl:string;suffix:string;negativeKeywords:{term:string;categories:string[];matchType:"Negative phrase"}[];terms:Term[];groups:Group[];held:Term[];uniqueTerms:number;duplicatesRemoved:number;launchAllowed:false};
export type Plan={id:string;created_at:string;created_by:string;input_json:Input;result_json:Result;payload_hash:string;template_version:1};
export type State={workspaceName:string;role:string;plans:Plan[]};
export type Mutation={outcome:"ok";plan:Plan}|{outcome:"conflict"};
export type Submit={outcome:"ok";entry:Approval}|{outcome:"conflict"|"blocked"};
export type Export={outcome:"ok";plan:Plan;approvalId:string;humanApprovalRecorded:true;complianceVerified:false;launchAllowed:false}|{outcome:"blocked"};
export type Command={operation:"create";input:Input}|{operation:"submit"|"export";id:string;expectedHash:string};
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Expected an object.");return v as Record<string,unknown>;};
const exact=(o:Record<string,unknown>,keys:string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const keyword=(v:unknown):v is string=>typeof v==="string"&&v.length>=2&&v.length<=80&&/^[A-Za-z][A-Za-z0-9 -]*[A-Za-z0-9]$/.test(v)&&!/[0-9]{10,}/.test(v)&&v.split(/ +/).length<=10&&!Object.keys(scrubPii(v.replace(/\baccounting\b/gi,"bookkeeping")).counts).length;
const urlPattern=/^https:\/\/([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,63}(\/[A-Za-z0-9/_~.-]*)?$/;
export function parseInput(v:unknown):Input{
 const x=object(v);if(!exact(x,["campaignCode","landingUrl","seeds","negativeCategories","customNegatives","privacyReviewed"])||x.privacyReviewed!==true)throw Error("Confirm public keyword data and required fields.");
 if(typeof x.campaignCode!=="string"||! /^[A-Za-z][A-Za-z0-9_-]{0,39}$/.test(x.campaignCode)||/[0-9]{10,}/.test(x.campaignCode))throw Error("Enter a short non-sensitive campaign code.");
 if(typeof x.landingUrl!=="string"||x.landingUrl.length>2048||!urlPattern.test(x.landingUrl)||/[0-9]{10,}/.test(x.landingUrl)||Object.keys(scrubPii(x.landingUrl).counts).length)throw Error("Use a public HTTPS domain/path without query, fragment, credentials or personal identifiers.");
 if(!Array.isArray(x.seeds)||x.seeds.length<1||x.seeds.length>80||!x.seeds.every(keyword)||!Array.isArray(x.customNegatives)||x.customNegatives.length>40||!x.customNegatives.every(keyword))throw Error("Enter 1–80 English keyword seeds and up to 40 custom negatives, 2–80 characters and at most 10 words each.");
 if(!Array.isArray(x.negativeCategories)||new Set(x.negativeCategories).size!==x.negativeCategories.length||x.negativeCategories.some(c=>!CATEGORIES.includes(c as Category)))throw Error("Select each negative category at most once.");
 return x as Input;
}
export function parseCommand(v:unknown):Command{
 const x=object(v);
 if(x.operation==="create"&&exact(x,["operation","input"]))return {operation:"create",input:parseInput(x.input)};
 if((x.operation==="submit"||x.operation==="export")&&exact(x,["operation","id","expectedHash"])&&typeof x.id==="string"&&uuid.test(x.id)&&typeof x.expectedHash==="string"&&digest.test(x.expectedHash))return {operation:x.operation,id:x.id.toLowerCase(),expectedHash:x.expectedHash};
 throw Error("Invalid exact-version plan request.");
}
export const parseLines=(s:string)=>s.split(/\r?\n/).map(t=>t.trim()).filter(Boolean);
export function validRSA(r:RSA){
 return r.headlines.length===15&&r.descriptions.length===4&&new Set(r.headlines).size===15&&new Set(r.descriptions).size===4&&r.headlines.every(v=>v.length>0&&v.length<=30&&/^[ -~]+$/.test(v))&&r.descriptions.every(v=>v.length>0&&v.length<=90&&/^[ -~]+$/.test(v));
}
