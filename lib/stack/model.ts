import {MAX_PAISE} from "../economics/sheet";
import {scrubPii} from "../security/pii-scrubber";
export const TEXT_FIELDS=["offerDoc","audienceProfile","specificOutcome","deliveryScope","assuranceTerms","bonuses","magnet","avatar","goal","interval","container","freeResource","entryOffer"] as const;
export const GUARANTEES=["none","delivery","revision","refund"] as const;
export const CHECKS=["sourceEvidence","controlledPromise","clearTerms","costsAndMargins","honestPricing"] as const;
export const CHECK_LABELS:Record<typeof CHECKS[number],string>={
 sourceEvidence:"I checked the offer document, audience evidence and factual claims.",
 controlledPromise:"I verified that any promise is limited to deliverables or remedies we control, not customer results.",
 clearTerms:"I reviewed eligibility, timing, exclusions, customer obligations and remedy terms.",
 costsAndMargins:"I checked full estimated delivery, bonus, refund, acquisition and transaction costs and margin assumptions.",
 honestPricing:"I checked honest pricing, optional bonuses, no fabricated proof, false scarcity or deceptive discounts."
};
export type Checklist=Record<typeof CHECKS[number],true>;
export type Tier={scope:string;pricePaise:number;costPaise:number};
export type StackInput=Record<typeof TEXT_FIELDS[number],string>&{deliveryDays:number;guarantee:typeof GUARANTEES[number];tiers:[Tier,Tier,Tier];entryPricePaise:number;entryCostPaise:number;targetMarginBps:number;outcomeScore:number;likelihoodScore:number;delayScore:number;effortScore:number};
export type StackRecord={id:string;created_at:string;created_by:string;input_json:StackInput;payload_hash:string;status:"pending_review"|"approved"|"rejected";reviewed_by:string|null;reviewed_at:string|null;review_checklist:Checklist|null};
export type StackState={workspaceName:string;role:string;offers:StackRecord[]};
export type StackMutation={outcome:"ok";offer:StackRecord}|{outcome:"conflict"}|{outcome:"margin_blocked"};
export type StackCommand={operation:"create";input:StackInput;privacyReviewed:true}|{operation:"review";id:string;expectedHash:string;decision:"approve"|"reject";checklist:Checklist|null};
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=="object"||Array.isArray(v))throw new Error("Expected an object.");return v as Record<string,unknown>;};
const exact=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const whole=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;
function text(v:unknown,max:number){if(typeof v!=="string"||!v.trim()||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/u.test(v))throw new Error("Complete all text fields within their length limits.");if(Object.keys(scrubPii(v).counts).length)throw new Error("Potential sensitive data. Redact identifiers before attaching the text.");return v;}
export function parseStackInput(v:unknown):StackInput{
 const x=obj(v);
 if(!exact(x,[...TEXT_FIELDS,"deliveryDays","guarantee","tiers","entryPricePaise","entryCostPaise","targetMarginBps","outcomeScore","likelihoodScore","delayScore","effortScore"]))throw new Error("Unexpected or missing offer fields.");
 for(const k of TEXT_FIELDS)text(x[k],k==="offerDoc"||k==="audienceProfile"?12000:k==="magnet"||k==="avatar"||k==="goal"||k==="interval"||k==="container"?100:2000);
 if(!whole(x.deliveryDays,1,3650)||!GUARANTEES.includes(x.guarantee as StackInput["guarantee"]))throw new Error("Choose a controlled guarantee type and delivery window.");
 if(!whole(x.targetMarginBps,1,10000)||!whole(x.entryPricePaise,1,MAX_PAISE)||!whole(x.entryCostPaise,0,MAX_PAISE))throw new Error("Invalid entry price, cost or target margin.");
 for(const k of ["outcomeScore","likelihoodScore","delayScore","effortScore"])if(!whole(x[k],1,10))throw new Error("Value scores must be 1–10.");
 if(!Array.isArray(x.tiers)||x.tiers.length!==3)throw new Error("Enter exactly three pricing tiers.");
 let previous=x.entryPricePaise;
 for(const raw of x.tiers){const t=obj(raw);if(!exact(t,["scope","pricePaise","costPaise"])||!whole(t.pricePaise,1,MAX_PAISE)||!whole(t.costPaise,0,MAX_PAISE)||t.pricePaise<=previous)throw new Error("Entry, Good, Better and Best prices must strictly increase; money must be integer paise.");text(t.scope,2000);previous=t.pricePaise;}
 return x as StackInput;
}
export function parseChecklist(v:unknown):Checklist{const x=obj(v);if(!exact(x,CHECKS)||!CHECKS.every(k=>x[k]===true))throw new Error("All five human review conditions must be explicitly confirmed.");return x as Checklist;}
export function parseStackCommand(v:unknown):StackCommand{
 const x=obj(v);
 if(x.operation==="create"&&exact(x,["operation","input","privacyReviewed"])&&x.privacyReviewed===true)return {operation:"create",input:parseStackInput(x.input),privacyReviewed:true};
 if(x.operation==="review"&&exact(x,["operation","id","expectedHash","decision","checklist"])&&typeof x.id==="string"&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x.id)&&typeof x.expectedHash==="string"&&/^[a-f0-9]{64}$/.test(x.expectedHash)){
   if(x.decision==="approve")return {operation:"review",id:x.id,expectedHash:x.expectedHash,decision:"approve",checklist:parseChecklist(x.checklist)};
   if(x.decision==="reject"&&x.checklist===null)return {operation:"review",id:x.id,expectedHash:x.expectedHash,decision:"reject",checklist:null};
 }
 throw new Error("Invalid offer request or missing authorization acknowledgement.");
}
