export const BOTS=["Googlebot","OAI-SearchBot","Claude-SearchBot","PerplexityBot","Google-Extended"] as const;
export const PILLARS=["Accessibility","Extractability","Authority","Presence"] as const;
export type Pillar=typeof PILLARS[number];
export type Observation="yes"|"no"|"unknown";
export type Evidence={status:number|null;html:string|null;robotsStatus:number|null;robots:string|null;xRobots:string|null};
export type Vitals={source:"CrUX"|"Search Console"|"Other field data";date:string;scope:"url"|"origin";device:"mobile"|"desktop";lcpMs:number|null;inpMs:number|null;cls:number|null};
export type Input={url:string;mode:"snapshot"|"crawl";acknowledged:true;evidence:Evidence|null;vitals:Vitals|null;observations:{noJs:Observation;indexed:Observation;citations:Observation;authority:Observation}};
export type Access={workspaceName:string;role:string};
export type Finding={id:string;pillar:Pillar;severity:"Critical"|"Important"|"Nice-to-have";state:"pass"|"issue"|"unknown";title:string;evidence:string;action:string};
export const initialObservations=()=>({noJs:"unknown",indexed:"unknown",citations:"unknown",authority:"unknown"} as const);
export function publicUrl(raw:string):URL{
 if(raw.length>500||/[\s\u0000-\u001f\\]/.test(raw))throw Error("Enter a public HTTPS URL without query or fragment.");
 let u:URL;try{u=new URL(raw);}catch{throw Error("Enter a valid HTTPS URL.");}
 const host=u.hostname;
 if(u.protocol!=="https:"||u.username||u.password||u.port||u.search||u.hash||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(host)||/\.(localhost|local|internal|test|invalid|example|onion|lan|home|arpa)$/.test(host))throw Error("Use a public HTTPS domain, default port and no credentials, query or fragment.");
 if(!/^\/[A-Za-z0-9/_~.%-]*$/.test(u.pathname)||/%(?:2f|5c|00|0a|0d|25)/i.test(u.pathname))throw Error("Use a simple public page path without encoded separators.");
 return u;
}
const object=(x:unknown):Record<string,unknown>=>{if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Expected an object.");return x as Record<string,unknown>;};
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const status=(v:unknown)=>v===null||typeof v==="number"&&Number.isInteger(v)&&v>=100&&v<=599;
const bounded=(v:unknown,n:number)=>v===null||typeof v==="string"&&new TextEncoder().encode(v).byteLength<=n;
export function parseInput(v:unknown):Input{
 const x=object(v);if(!exact(x,["url","mode","acknowledged","evidence","vitals","observations"])||typeof x.url!=="string"||(x.mode!=="snapshot"&&x.mode!=="crawl")||x.acknowledged!==true)throw Error("Invalid audit input or missing public-data confirmation.");
 const url=publicUrl(x.url).href;
 if(x.mode==="snapshot"){
   const e=object(x.evidence);if(!exact(e,["status","html","robotsStatus","robots","xRobots"])||!status(e.status)||!status(e.robotsStatus)||!bounded(e.html,500000)||!bounded(e.robots,100000)||!bounded(e.xRobots,2000))throw Error("Invalid or oversized snapshot.");
   if(e.status!==200&&e.html!==null||e.robotsStatus!==200&&e.robots!==null||e.status!==200&&e.xRobots!==null)throw Error("HTML, robots text and indexing headers must correspond to a confirmed HTTP 200 response.");
 }else if(x.evidence!==null)throw Error("Live audit must not include a snapshot.");
 const o=object(x.observations);if(!exact(o,["noJs","indexed","citations","authority"])||Object.values(o).some(t=>typeof t!=="string"||!["yes","no","unknown"].includes(t)))throw Error("Invalid observations.");
 if(x.vitals!==null){
   const p=object(x.vitals);
   if(!exact(p,["source","date","scope","device","lcpMs","inpMs","cls"])||typeof p.source!=="string"||!["CrUX","Search Console","Other field data"].includes(p.source)||(p.scope!=="url"&&p.scope!=="origin")||(p.device!=="mobile"&&p.device!=="desktop")||typeof p.date!=="string"||!/^20\d{2}-\d{2}-\d{2}$/.test(p.date)||!Number.isFinite(Date.parse(p.date))||new Date(p.date).toISOString().slice(0,10)!==p.date)throw Error("Select valid field-data provenance and date.");
   for(const k of ["lcpMs","inpMs","cls"]){const n=p[k];if(n!==null&&(typeof n!=="number"||!Number.isFinite(n)||n<0||n>(k==="cls"?100:600000)))throw Error("Invalid field metric.");}
 }
 return {...x,url} as Input;
}
