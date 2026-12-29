import {uuid,digest} from "../privacy/model";
import {scrubPii} from "../security/pii-scrubber";
import {MAX_PAISE} from "../economics/sheet";
export const KINDS=["emi","roi","fee","package","quiz"] as const;
export type Kind=typeof KINDS[number];
export const LABELS:Record<Kind,string>={emi:"EMI calculator",roi:"ROI estimator",fee:"Fee calculator",package:"Package selector",quiz:"Lead qualification quiz"};
export type Logic={title:string;kind:Kind;low:number;high:number};
export type Values=Record<string,number>;
export type Case={id:string;inputs:Values;expected:number};
export type ToolRecord={id:string;created_at:string;created_by:string;rule_version:1;logic_json:Logic;test_cases_json:Case[];payload_hash:string;status:"pending_review"|"verified"|"rejected";reviewed_at:string|null;reviewed_by:string|null;manual_results:number[]|null};
export type MicroState={workspaceName:string;role:string;tools:ToolRecord[]};
export type Mutation={outcome:"ok";tool:ToolRecord}|{outcome:"conflict"}|{outcome:"mismatch"};
export type Command={operation:"create";logic:Logic}|{operation:"review";id:string;expectedHash:string;decision:"verify"|"reject";manualResults:number[]|null;acknowledged:true}|{operation:"export";id:string;expectedHash:string};
type Field={key:string;label:string;unit:"paise"|"bps"|"whole";min:number;max:number;initial:number};
export const FIELDS:Record<Kind,readonly Field[]>={
 emi:[{key:"principal",label:"Loan principal (₹)",unit:"paise",min:1,max:MAX_PAISE,initial:10000000},{key:"annualRate",label:"Annual interest rate (%)",unit:"bps",min:0,max:10000,initial:1200},{key:"months",label:"Months",unit:"whole",min:1,max:360,initial:12}],
 roi:[{key:"cost",label:"Scenario cost (₹)",unit:"paise",min:1,max:MAX_PAISE,initial:100000},{key:"revenue",label:"Scenario revenue (₹)",unit:"paise",min:0,max:MAX_PAISE,initial:150000}],
 fee:[{key:"amount",label:"Base amount (₹)",unit:"paise",min:0,max:MAX_PAISE,initial:100000},{key:"rate",label:"Fee rate (%)",unit:"bps",min:0,max:10000,initial:250},{key:"fixed",label:"Fixed fee (₹)",unit:"paise",min:0,max:MAX_PAISE,initial:1000}],
 package:[{key:"budget",label:"Budget (₹)",unit:"paise",min:0,max:MAX_PAISE,initial:500000}],
 quiz:[{key:"need",label:"Clarity of need (0–4)",unit:"whole",min:0,max:4,initial:2},{key:"readiness",label:"Readiness to evaluate options (0–4)",unit:"whole",min:0,max:4,initial:2},{key:"scope",label:"Clarity of project scope (0–4)",unit:"whole",min:0,max:4,initial:2}]
};
export const RULES:Record<Kind,string>={emi:"Monthly payment = principal × monthly rate × (1 + rate)^months ÷ ((1 + rate)^months − 1); at zero rate, principal ÷ months. Fixed-rate estimate, no fees.",roi:"Scenario ROI = (revenue − cost) ÷ cost × 100%. Cost must be positive; not a forecast.",fee:"Fee = base amount × fee rate + fixed fee. No taxes or other costs unless entered separately.",package:"Budget below low → Entry; at least low but below high → Standard; at least high → Premium. Budget bands only.",quiz:"Sum the three 0–4 self-ratings; below low → Explore; at least low but below high → Evaluate; at least high → Ready to discuss. Not a qualification decision."};
export const RESULT_LABELS:Record<Kind,string>={emi:"Monthly installment (rounded)",roi:"Scenario ROI",fee:"Estimated fee",package:"Budget band",quiz:"Self-assessment band"};
const obj=(x:unknown):Record<string,unknown>=>{if(!x||typeof x!=="object"||Array.isArray(x))throw new Error("Expected an object.");return x as Record<string,unknown>;};
const exact=(o:Record<string,unknown>,keys:readonly string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const int=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min&&v<=max;
export function parseLogic(v:unknown):Logic{
 const x=obj(v);if(!exact(x,["title","kind","low","high"])||typeof x.title!=="string"||!x.title.trim()||x.title.length>100||/[\u0000-\u001f\ufffd]/u.test(x.title)||Object.keys(scrubPii(x.title).counts).length||!KINDS.includes(x.kind as Kind))throw new Error("Enter a privacy-safe title and a supported rule.");
 if(x.kind==="package"||x.kind==="quiz"){const max=x.kind==="package"?MAX_PAISE:12;if(!int(x.low,1,max)||!int(x.high,1,max)||x.high<=x.low)throw new Error("Enter two strictly increasing thresholds within the valid range.");}
 else if(x.low!==0||x.high!==0)throw new Error("This rule does not use thresholds.");
 return {...x,title:x.title.trim()} as Logic;
}
export function parseValues(logic:Logic,v:unknown):Values{
 const x=obj(v),fields=FIELDS[logic.kind];if(!exact(x,fields.map(f=>f.key)))throw new Error("Unexpected or missing input fields.");
 for(const f of fields)if(!int(x[f.key],f.min,f.max))throw new Error("Enter "+f.label+" within the declared range and precision.");
 return x as Values;
}
export function parseCommand(v:unknown):Command{
 const x=obj(v);if(x.operation==="create"&&exact(x,["operation","logic"]))return {operation:"create",logic:parseLogic(x.logic)};
 if(typeof x.id==="string"&&uuid.test(x.id)&&typeof x.expectedHash==="string"&&digest.test(x.expectedHash)){
   if(x.operation==="export"&&exact(x,["operation","id","expectedHash"]))return {operation:"export",id:x.id.toLowerCase(),expectedHash:x.expectedHash};
   if(x.operation==="review"&&exact(x,["operation","id","expectedHash","decision","manualResults","acknowledged"])&&x.acknowledged===true){
     if(x.decision==="verify"&&Array.isArray(x.manualResults)&&x.manualResults.length===3&&x.manualResults.every(n=>int(n,-50000000000000,50000000000000)))return {operation:"review",id:x.id.toLowerCase(),expectedHash:x.expectedHash,decision:"verify",manualResults:x.manualResults,acknowledged:true};
     if(x.decision==="reject"&&x.manualResults===null)return {operation:"review",id:x.id.toLowerCase(),expectedHash:x.expectedHash,decision:"reject",manualResults:null,acknowledged:true};
   }
 }
 throw new Error("Invalid tool command or missing hand-verification acknowledgement.");
}
