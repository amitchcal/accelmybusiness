export const QUESTIONS=[
 {key:"brand_audience",organ:"brand_voice",label:"Who do you serve, and what outcome do they need?"},
 {key:"brand_tone",organ:"brand_voice",label:"What brand voice, tone and wording should we use or avoid?"},
 {key:"offer_product",organ:"offer",label:"What product or service is offered, and what is included?"},
 {key:"offer_price",organ:"offer",label:"What is the exact price, currency, taxes and any payment terms?"},
 {key:"offer_proof",organ:"offer",label:"What verified evidence or proof can we use? State 'Not documented' if none."},
 {key:"faq_common",organ:"faq_objections",label:"What are the most common customer questions and verified answers?"},
 {key:"objection_response",organ:"faq_objections",label:"What objections occur, and what truthful response should we give?"},
 {key:"sop_delivery",organ:"sop",label:"What are the steps for delivering the product or service?"},
 {key:"sop_quality",organ:"sop",label:"What checks, escalation rules and quality standards apply?"}
] as const;
export const ORGANS={brand_voice:"Brand & voice",offer:"Offer",faq_objections:"FAQ & objections",sop:"SOP"} as const;
export type FactKey=typeof QUESTIONS[number]["key"];
export type Answers=Record<FactKey,string>;
export type Release={id:string;version:number;status:"pending_review"|"active"|"archived"|"rejected";answers:Answers;content_hash:string;created_at:string;submitted_by:string;reviewed_by:string|null;reviewed_at:string|null};
export type BrainState={workspaceName:string;role:"owner"|"admin"|"manager"|"editor";releases:Release[]};
export type Evidence={organ:keyof typeof ORGANS;factKey:FactKey;version:number;answer:string;docId:string;score?:number};
export type StressItem={question:string;key:string;expected:string|null;answer:string|null;pass:boolean;docId:string|null};
export type StressReport={version:number|null;passed:number;total:10;items:StressItem[]};
export type BrainMutation={outcome:"ok";release:Release}|{outcome:"conflict"};
export const versionLabel=(v:number)=>v===1?"v1":"v1."+String(v-1);
export const EMPTY_ANSWERS=Object.fromEntries(QUESTIONS.map(q=>[q.key,""])) as Answers;
export function parseAnswers(input:unknown):Answers{
 if(!input||typeof input!=="object"||Array.isArray(input))throw new Error("Expected interview answers.");
 const value=input as Record<string,unknown>;
 if(Object.keys(value).length!==QUESTIONS.length||!QUESTIONS.every(q=>Object.hasOwn(value,q.key)))throw new Error("All nine interview responses are required.");
 for(const {key} of QUESTIONS){const s=value[key];if(typeof s!=="string"||!s.trim()||s.length>2500)throw new Error("Each response must have 1–2,500 characters.");}
 return Object.fromEntries(QUESTIONS.map(q=>[q.key,(value[q.key] as string).trim()])) as Answers;
}
export type BrainCommand={operation:"submit";answers:Answers}|{operation:"publish"|"reject";releaseId:string;expectedHash:string}|{operation:"search";query:string}|{operation:"stress"};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function parseBrainCommand(raw:unknown):BrainCommand{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new Error("Invalid request.");
 const x=raw as Record<string,unknown>;const keys=Object.keys(x);
 if(x.operation==="submit"&&keys.length===2&&Object.hasOwn(x,"answers"))return {operation:"submit",answers:parseAnswers(x.answers)};
 if((x.operation==="publish"||x.operation==="reject")&&keys.length===3&&typeof x.releaseId==="string"&&uuid.test(x.releaseId)&&typeof x.expectedHash==="string"&&/^[a-f0-9]{64}$/.test(x.expectedHash))return {operation:x.operation,releaseId:x.releaseId,expectedHash:x.expectedHash};
 if(x.operation==="search"&&keys.length===2&&typeof x.query==="string"&&x.query.trim().length>0&&x.query.trim().length<=500)return {operation:"search",query:x.query.trim()};
 if(x.operation==="stress"&&keys.length===1)return {operation:"stress"};
 throw new Error("Invalid Business Brain command.");
}
