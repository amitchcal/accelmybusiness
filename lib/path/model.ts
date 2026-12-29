import {MAX_PAISE} from "../economics/sheet";
import {scrubPii} from "../security/pii-scrubber";
import {uuid,digest} from "../privacy/model";
export const TYPES=["direct","lead_magnet","workshop","whatsapp","call_booking","ecommerce"] as const;
export const LABELS:Record<FunnelType,string>={direct:"Direct offer",lead_magnet:"Lead magnet",workshop:"₹99 workshop / webinar",whatsapp:"Click-to-WhatsApp",call_booking:"Call booking",ecommerce:"E-commerce"};
export type FunnelType=typeof TYPES[number];
export const GOALS=["sale","email_lead","workshop","conversation","consultation","cart"] as const;
export const GOAL_LABELS:Record<typeof GOALS[number],string>={sale:"Direct sales",email_lead:"Email lead capture",workshop:"Paid workshop / webinar",conversation:"Qualified conversation",consultation:"Booked consultation",cart:"Product cart purchase"};
export const TIERS=["entry","good","better","best"] as const;
export type Tier=typeof TIERS[number];
export type OfferOption={id:string;payload_hash:string;goal:string;avatar:string;entryPricePaise:number;tiers:{scope:string;pricePaise:number}[];specificOutcome:string;deliveryScope:string;deliveryDays:number};
export type AddOn={label:string;pricePaise:number;takeRateBps:number;defaultSelected:false};
export type PathInput={offerId:string;offerHash:string;goal:typeof GOALS[number];readiness:"cold"|"warm";selection:"auto"|FunnelType;tier:Tier;adHeadline:string;quickProof:string;objections:string;bump:AddOn;upsell:AddOn};
export type Aov={basePaise:number;checkoutPaise:number;projectedPaise:number};
export type PathRecord={id:string;created_at:string;created_by:string;offer_id:string;offer_hash:string;input_json:PathInput;funnel_type:FunnelType;recommendation:FunnelType;result_json:Aov;payload_hash:string;template_version:1};
export type PathState={workspaceName:string;role:string;offers:OfferOption[];blueprints:PathRecord[]};
export type PathMutation={outcome:"ok";blueprint:PathRecord}|{outcome:"conflict"}|{outcome:"workshop_price"};
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=="object"||Array.isArray(v))throw new Error("Expected an object.");return v as Record<string,unknown>;};
const exact=(x:Record<string,unknown>,k:readonly string[])=>Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const int=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;
function checkedText(v:unknown,max:number,required=false):string{
 if(typeof v!=="string"||v.length>max||(required&&!v.trim())||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/u.test(v))throw new Error("Invalid planning text or length.");
 if(Object.keys(scrubPii(v).counts).length)throw new Error("Possible sensitive identifier found. Remove identifiers before using this text.");
 return v;
}
function addOn(v:unknown):AddOn{
 const x=object(v);if(!exact(x,["label","pricePaise","takeRateBps","defaultSelected"])||x.defaultSelected!==false||!int(x.pricePaise,0,MAX_PAISE)||!int(x.takeRateBps,0,10000))throw new Error("Add-ons must be optional, unticked, with integer paise and a 0–100% rate.");
 checkedText(x.label,100,x.pricePaise>0);
 if(x.pricePaise===0&&(x.takeRateBps!==0||x.label!==""))throw new Error("Disabled add-ons require blank label, zero price and zero rate.");
 return x as AddOn;
}
export function parsePathInput(v:unknown):PathInput{
 const x=object(v);
 if(!exact(x,["offerId","offerHash","goal","readiness","selection","tier","adHeadline","quickProof","objections","bump","upsell"])||typeof x.offerId!=="string"||!uuid.test(x.offerId)||typeof x.offerHash!=="string"||!digest.test(x.offerHash)||!GOALS.includes(x.goal as PathInput["goal"])||!(x.readiness==="cold"||x.readiness==="warm")||(x.selection!=="auto"&&!TYPES.includes(x.selection as FunnelType))||!TIERS.includes(x.tier as Tier))throw new Error("Choose an approved offer, tier, funnel goal and readiness.");
 checkedText(x.adHeadline,200,true);checkedText(x.quickProof,2000);checkedText(x.objections,2000);
 return {...x,offerId:x.offerId.toLowerCase(),bump:addOn(x.bump),upsell:addOn(x.upsell)} as PathInput;
}
export function parsePathCommand(v:unknown):PathInput{
 const x=object(v);if(!exact(x,["operation","input","privacyReviewed"])||x.operation!=="generate"||x.privacyReviewed!==true)throw new Error("Confirm authorized, privacy-reviewed planning inputs.");
 return parsePathInput(x.input);
}
