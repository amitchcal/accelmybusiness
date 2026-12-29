import {uuid} from "../privacy/model";
import type {Sheet} from "../economics/sheet";
export const PLATFORMS=["meta","google"] as const;
export type Platform=typeof PLATFORMS[number];
export const FIELDS=["spendPaise","impressions","clicks","video3s","video15s","landingViews","leads","customers"] as const;
export type Field=typeof FIELDS[number];
export type Row={platform:Platform;date:string;ad:string;audience:"cold"|"warm"|"unknown"}&Record<Field,number|null>;
export type Frequency={platform:Platform;ad:string;start:string;end:string;frequencyMilli:number};
export const CHECKS=[
 {id:"pixel",label:"Pixel / Google tag",detail:"Check the intended dataset/tag ID, page route and one expected event in the platform debug view."},
 {id:"gtm",label:"GTM preview",detail:"Inspect Tag Assistant firing order, triggers and duplicate tags before container publication."},
 {id:"event_name",label:"Event name mapping",detail:"Verify exact browser and server event names for the same test occurrence."},
 {id:"event_id",label:"Shared event ID",detail:"Verify one shared unique occurrence ID across browser and server; retries reuse that ID."},
 {id:"dedup",label:"Platform deduplication",detail:"Inspect Events Manager Test Events / diagnostics for browser and server pairing and deduplication."},
 {id:"value_currency",label:"Value and currency",detail:"Compare purchase value, currency and event time against the authorized test transaction."},
 {id:"consent",label:"Consent / data minimization",detail:"Test consent denied and granted paths; do not send raw identifiers or unauthorized events."},
 {id:"attribution",label:"Attribution and offline QA",detail:"Reconcile click identifiers, landing page views, CRM outcomes and attribution windows; avoid duplicate conversion counting."}
] as const;
export type CheckId=typeof CHECKS[number]["id"];
export type CheckState="unknown"|"pass"|"fail"|"na";
export type EventSample={event:string;alias:string;source:"browser"|"server"};
export const EVENT_NAMES=["PageView","ViewContent","Lead","Purchase","CompleteRegistration","AddToCart","InitiateCheckout","Contact","Schedule","SubmitApplication"] as const;
export type Input={economicsId:string;metaCsv:string;googleCsv:string;frequencyCsv:string;eventCsv:string;checks:Record<CheckId,CheckState>;businessRevenuePaise:number|null;businessMediaPaise:number|null;acknowledged:true};
export type Access={workspaceName:string;role:string;economics:{id:string;name:string;mac:number;maxLeadCost:number}[]};
export type Source={sheet:Sheet;economicsHash:string};
export type MetricKey="cpm"|"ctr"|"hook"|"hold"|"connect"|"lpCvr"|"cpl"|"cpa";
export type Metric={value:number|null;unit:"paise"|"percent"|"ratio";reason:string|null};
export type Metrics=Record<MetricKey,Metric>;
export type Finding={platform:Platform;stage:MetricKey;score:number;detail:string;action:string;basis:"trend"|"economics"|"zero_outcome"};
export type Fatigue={platform:Platform;ad:string;status:"flagged"|"not_flagged"|"unknown"|"not_applicable";frequency:number|null;earlyCtr:number|null;lateCtr:number|null;earlyCpm:number|null;lateCpm:number|null;reason:string};
export const initialChecks=():Record<CheckId,CheckState>=>Object.fromEntries(CHECKS.map(c=>[c.id,"unknown"])) as Record<CheckId,CheckState>;
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=="object"||Array.isArray(v))throw Error("Expected an object.");return v as Record<string,unknown>;};
const exact=(o:Record<string,unknown>,keys:string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function parseInput(v:unknown):Input{
 const x=object(v);
 if(!exact(x,["economicsId","metaCsv","googleCsv","frequencyCsv","eventCsv","checks","businessRevenuePaise","businessMediaPaise","acknowledged"])||x.acknowledged!==true||typeof x.economicsId!=="string"||!uuid.test(x.economicsId))throw Error("Select a saved economics snapshot and confirm aggregate-only INR data.");
 for(const k of ["metaCsv","googleCsv","frequencyCsv","eventCsv"]){if(typeof x[k]!=="string"||(x[k] as string).length>400000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/u.test(x[k] as string))throw Error("CSV input is too large or contains invalid characters.");}
 if(!(x.metaCsv as string).trim()&&!(x.googleCsv as string).trim())throw Error("Provide at least one seven-day platform CSV.");
 const checks=object(x.checks);if(!exact(checks,CHECKS.map(c=>c.id))||Object.values(checks).some(s=>!["unknown","pass","fail","na"].includes(s as string)))throw Error("Every tracking checklist item requires a state.");
 for(const k of ["businessRevenuePaise","businessMediaPaise"]){if(x[k]!==null&&(typeof x[k]!=="number"||!Number.isSafeInteger(x[k])||Number(x[k])<0||Number(x[k])>5_000_000_000))throw Error("Business totals must be nonnegative integer paise, up to ₹5 crore.");}
 if((x.businessRevenuePaise===null)!==(x.businessMediaPaise===null))throw Error("Provide both business totals for MER, or leave both blank.");
 return {...x,economicsId:x.economicsId.toLowerCase()} as Input;
}

export const METRIC_LABELS:Record<MetricKey,string>={cpm:"CPM (net)",ctr:"Link CTR",hook:"Hook rate (3s / impressions)",hold:"Hold rate (15s / 3s)",connect:"Connect rate (LPV / clicks)",lpCvr:"Landing-page CVR (leads / LPV)",cpl:"CPL (net)",cpa:"CPA (gross, incl. assumed GST)"};
