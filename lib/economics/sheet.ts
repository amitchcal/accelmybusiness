/** US-1.2 v1: all monetary inputs/results in integer paise, percentage inputs in basis points. */
export const MAX_PAISE=5_000_000_000;
export const MONEY_FIELDS=["aov","fulfillment","desiredProfit","mediaSpend","revenue","rtoCost"] as const;
export const PERCENT_FIELDS=["grossMargin","closeRate","gatewayFee"] as const;
export type SheetInput={campaignName:string; acquiredCustomers:number; lifetimeProfit:number|null}
 & Record<typeof MONEY_FIELDS[number]|typeof PERCENT_FIELDS[number],number>;
export type Metrics={gstInclusiveSpend:number;mac:number;maxNetMediaCpa:number;maxLeadCost:number;breakEvenRoas:number|null;realCpa:number|null;mer:number|null;ltvCac:number|null;cpaExceedsMac:boolean|null;offerUnprofitable:boolean};
export type Sheet={id:string;created_at:string;input_json:SheetInput;result_json:Metrics};
export type SheetList={workspaceName:string;canSave:boolean;sheets:Sheet[]};
const integer=(v:unknown,max:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=max;
export function parseSheet(v:unknown):SheetInput{
 if(!v||typeof v!=="object"||Array.isArray(v))throw new Error("Enter valid sheet inputs.");
 const x=v as Record<string,unknown>;
 const keys=["campaignName","acquiredCustomers","lifetimeProfit",...MONEY_FIELDS,...PERCENT_FIELDS];
 if(Object.keys(x).length!==keys.length||!keys.every(k=>Object.hasOwn(x,k)))throw new Error("Unexpected or missing sheet fields.");
 if(typeof x.campaignName!=="string"||x.campaignName.trim().length<1||x.campaignName.trim().length>100)throw new Error("Enter a campaign name of 1–100 characters.");
 for(const k of MONEY_FIELDS)if(!integer(x[k],MAX_PAISE))throw new Error("Money inputs must be nonnegative integer paise, at most ₹5 crore.");
 for(const k of PERCENT_FIELDS)if(!integer(x[k],10000))throw new Error("Percentages must be between 0 and 100.");
 if(!integer(x.acquiredCustomers,10_000_000))throw new Error("Customers must be a nonnegative whole number (max 10 million).");
 if(x.lifetimeProfit!==null&&!integer(x.lifetimeProfit,MAX_PAISE))throw new Error("Invalid lifetime gross profit.");
 return {...x,campaignName:x.campaignName.trim()} as SheetInput;
}
/** Exact half-up ratio; BigInt intermediate prevents floating point money errors. */
const round=(n:bigint,d:bigint)=>Number((n*2n+d)/(2n*d));
const ratio=(n:bigint,d:bigint)=>{if(d===0n)return null;const q=(n*2_000_000n+d)/(2n*d);return Number(`${q/1_000_000n}.${(q%1_000_000n).toString().padStart(6,"0")}`);};
export function calculateSheet(input:SheetInput):Metrics{
 const x=parseSheet(input),b=BigInt;
 const spend=round(b(x.mediaSpend)*118n,100n);
 const contribution=b(x.aov)*b(x.grossMargin-x.gatewayFee)-b(x.fulfillment+x.desiredProfit+x.rtoCost)*10000n;
 const mac=contribution<0n?0:round(contribution,10000n);
 const cpa=x.acquiredCustomers===0?null:round(b(spend),b(x.acquiredCustomers));
 return {gstInclusiveSpend:spend,mac,maxNetMediaCpa:round(b(mac)*100n,118n),
   maxLeadCost:round(b(mac)*b(x.closeRate),11800n),
   breakEvenRoas:ratio(10000n,b(x.grossMargin)),realCpa:cpa,mer:ratio(b(x.revenue),b(spend)),
   ltvCac:x.lifetimeProfit===null||spend===0||x.acquiredCustomers===0?null:ratio(b(x.lifetimeProfit)*b(x.acquiredCustomers),b(spend)),
   cpaExceedsMac:cpa===null?null:cpa>mac,offerUnprofitable:contribution<0n};
}
export function parseDecimal(s:string,max:number,decimals=2):number{
 if(!/^\d+(?:\.\d{1,2})?$/.test(s)||decimals===0&&s.includes("."))throw new Error("Enter a nonnegative number with the permitted decimal precision.");
 const [whole,fraction=""]=s.split(".");
 const n=decimals===0?Number(whole):Number(whole)*100+Number(fraction.padEnd(2,"0"));
 if(!integer(n,max))throw new Error("Value is outside the allowed range.");
 return n;
}
