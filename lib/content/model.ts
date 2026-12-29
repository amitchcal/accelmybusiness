import {uuid,hashPattern} from "../approvals/model";
export const DEFAULT_BANNED=["guarantee","guaranteed","guarantees","revolutionary","game changer","unbelievable","best ever","miracle","instant results","risk free","secret hack","ultimate","unbeatable","life changing"] as const;
export const TYPES=["youtube","reel_1","reel_2","reel_3","reel_4","carousel","community_poll","story_sequence","whatsapp","blog_intro","edit_plan","social_caption"] as const;
export type Kind=typeof TYPES[number];
export const LABELS:Record<Kind,string>={youtube:"YouTube HRRS script",reel_1:"Reel / Short 1",reel_2:"Reel / Short 2",reel_3:"Reel / Short 3",reel_4:"Reel / Short 4",carousel:"Instagram carousel",community_poll:"YouTube community poll",story_sequence:"Five-frame story sequence",whatsapp:"WhatsApp broadcast draft",blog_intro:"Blog introduction",edit_plan:"CapCut / Premiere edit plan",social_caption:"Companion social caption"};
export type Segment={text:string;startSec:number|null;endSec:number|null};
export type Input={brandId:string;brandHash:string;requestKey:string;topic:string;mode:"brief"|"transcript";sourceRef:string;segments:Segment[];bannedTerms:string[];authorized:true};
export type Brand={id:string;version:number;hash:string;audience:string;tone:string};
export type Asset={kind:Kind;hook:string;script:string;cta:string;reason:string;sourceIndexes:number[];dayOffset:number|null};
export type Result={assets:Asset[];voiceMode:string;brandGuidance:{audience:string;tone:string};gaps:string[];bannedTerms:string[];estimatedTimeline:{label:string;startSec:number;endSec:number;sourceStartSec:number|null;sourceEndSec:number|null}[];externalInference:false};
export type Package={id:string;created_at:string;status:"draft"|"approved"|"rejected"|"scheduled";input_json:Input;result_json:Result;brand_id:string;brand_hash:string;payload_hash:string;brand_version:number;reviewed_at:string|null;scheduled_start:string|null;calendar:{id:string;asset_type:Kind;status:string;planned_for:string|null}[]};
export type State={workspaceName:string;role:string;brand:Brand|null;packages:Package[]};
export type Mutation={outcome:"ok";package:Package}|{outcome:"blocked"|"conflict"|"invalid"};
export const norm=(s:string)=>s.trim().replace(/\s+/g," ");
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Expected an object.");return v as Record<string,unknown>;};
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const text=(v:unknown,max:number,required=false)=>{if(typeof v!=="string"||v.length>max||/[\u0000-\u001f\u007f]/.test(v)||required&&!v.trim())throw Error("Missing or oversized text. Use plain text.");return norm(v);};
export function parseInput(v:unknown):Input{
 const x=obj(v);if(!exact(x,["brandId","brandHash","requestKey","topic","mode","sourceRef","segments","bannedTerms","authorized"])||typeof x.brandId!=="string"||!uuid.test(x.brandId)||typeof x.brandHash!=="string"||!hashPattern.test(x.brandHash)||typeof x.requestKey!=="string"||!uuid.test(x.requestKey)||!["brief","transcript"].includes(String(x.mode))||typeof x.mode!=="string"||x.authorized!==true||!Array.isArray(x.segments)||x.segments.length>12||!Array.isArray(x.bannedTerms)||x.bannedTerms.length>20)throw Error("Invalid content brief or missing authorization.");
 const topic=text(x.topic,120,true),sourceRef=text(x.sourceRef,400);
 const segments=x.segments.map(v=>{const s=obj(v);if(!exact(s,["text","startSec","endSec"]))throw Error("Invalid source segment.");const t=text(s.text,700,true);if(t.split(/\s+/).length>65)throw Error("Use source excerpts of at most 65 words.");
   const a=s.startSec,b=s.endSec;if((a===null)!==(b===null)||a!==null&&(!Number.isInteger(a)||!Number.isInteger(b)||Number(a)<0||Number(b)<=Number(a)||Number(b)>86400)||x.mode==="brief"&&a!==null)throw Error("Use valid optional transcript start/end seconds.");return {text:t,startSec:a as number|null,endSec:b as number|null};});
 if(segments.length&&!sourceRef)throw Error("Supply the evidence/source reference.");
 if(new Set(segments.map(s=>s.text.toLowerCase())).size!==segments.length)throw Error("Use distinct source excerpts.");
 const timed=segments.filter(s=>s.startSec!==null);if(timed.some((s,i)=>i>0&&s.startSec!<timed[i-1].endSec!))throw Error("Transcript time ranges must be ordered and non-overlapping.");
 const bannedTerms=x.bannedTerms.map(v=>{const t=text(v,60,true).toLowerCase();if(!/^[a-z0-9]+(?:[ -][a-z0-9]+)*$/.test(t))throw Error("Banned terms must be letters/digits separated by single spaces or hyphens.");return t.replace(/-/g," ");});
 if(new Set(bannedTerms).size!==bannedTerms.length)throw Error("Duplicate banned terms.");
 return {brandId:x.brandId,brandHash:x.brandHash,requestKey:x.requestKey,topic,mode:x.mode as Input["mode"],sourceRef,segments,bannedTerms,authorized:true};
}
export type Command={operation:"generate";input:Input}|{operation:"approve"|"reject";id:string;expectedHash:string;checked:true}|{operation:"schedule";id:string;expectedHash:string;startDate:string};
export function parseCommand(v:unknown):Command{
 const x=obj(v);
 if(x.operation==="generate"&&exact(x,["operation","input"]))return {operation:"generate",input:parseInput(x.input)};
 if(typeof x.id!=="string"||!uuid.test(x.id)||typeof x.expectedHash!=="string"||!hashPattern.test(x.expectedHash))throw Error("Review an exact saved package.");
 if((x.operation==="approve"||x.operation==="reject")&&exact(x,["operation","id","expectedHash","checked"])&&x.checked===true)return {operation:x.operation,id:x.id,expectedHash:x.expectedHash,checked:true};
 if(x.operation==="schedule"&&exact(x,["operation","id","expectedHash","startDate"])&&typeof x.startDate==="string"&&/^20\d{2}-\d{2}-\d{2}$/.test(x.startDate)&&Number.isFinite(Date.parse(x.startDate))&&new Date(x.startDate).toISOString().slice(0,10)===x.startDate)return {operation:"schedule",id:x.id,expectedHash:x.expectedHash,startDate:x.startDate};
 throw Error("Invalid content factory command.");
}
// Plain paragraphs are split at sentence boundaries; actual transcript ranges are retained verbatim.
export function parseSourceLines(raw:string,mode:Input["mode"]):Segment[]{
 if(raw.length>16000)throw Error("Source is too large; select the key factual excerpts.");
 const result:Segment[]=[];
 const seconds=(s:string)=>{const parts=s.split(":").map(Number);if(parts.length>1&&parts.slice(1).some(v=>v>=60))throw Error("Invalid transcript timecode.");return parts.reduce((n,v)=>n*60+v,0);};
 for(const line of raw.split(/\r?\n/).map(norm).filter(Boolean)){
   const time=/^(\d{1,5}(?::\d{2}){0,2})\s*-\s*(\d{1,5}(?::\d{2}){0,2})\s*\|\s*(.+)$/.exec(line);
   if(time){if(mode!=="transcript")throw Error("Select transcript mode to enter timecodes.");result.push({text:time[3],startSec:seconds(time[1]),endSec:seconds(time[2])});continue;}
   if(line.includes("|")&&/^\d/.test(line))throw Error("Use start-end | excerpt for transcript timecodes.");
   if(line.split(/\s+/).length<=65&&line.length<=700){result.push({text:line,startSec:null,endSec:null});continue;}
   let current="";
   for(const {segment} of new Intl.Segmenter("en",{granularity:"sentence"}).segment(line)){
     const next=norm(segment);if(!next)continue;
     if(next.length>700||next.split(/\s+/).length>65)throw Error("Split a long sentence into an authorized shorter excerpt.");
     const joined=current?current+" "+next:next;
     if(joined.length>700||joined.split(/\s+/).length>65){result.push({text:current,startSec:null,endSec:null});current=next;}else current=joined;
   }
   if(current)result.push({text:current,startSec:null,endSec:null});
 }
 if(result.length>12)throw Error("Use up to 12 source excerpts per mother content package.");
 return result;
}
