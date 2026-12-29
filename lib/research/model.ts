import {scrubPii} from "../security/pii-scrubber";
export type Evidence={id:string;kind:"ad"|"review"|"source";publisher:string;url:string;quote:string;host:string};
export type ResearchInput={ads:Evidence[];reviews:Evidence[];sources:Evidence[]};
export type ResearchAccess={workspaceName:string;role:string};
const maxBytes=256*1024;
const normalize=(s:string)=>s.normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
export function parseEvidence(raw:unknown,kind:Evidence["kind"]):Evidence[]{
 if(typeof raw!=="string"||new TextEncoder().encode(raw).length>maxBytes||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffd]/u.test(raw))throw new Error("Paste bounded UTF-8 evidence.");
 const lines=raw.split(/\r?\n/).filter(x=>x.trim());
 if(kind==="ad"&&(lines.length<2||lines.length>30))throw new Error("Provide 2–30 competitor ads.");
 if(kind==="review"&&(lines.length<30||lines.length>50))throw new Error("Provide 30–50 distinct customer reviews.");
 if(kind==="source"&&lines.length>20)throw new Error("Provide at most 20 supplementary verification sources.");
 const quotes=new Set<string>();
 return lines.map((line,i)=>{
   const a=line.indexOf("|"),b=line.indexOf("|",a+1);
   if(a<1||b<a+2)throw new Error("Each evidence line needs publisher | HTTPS source URL | exact quote.");
   const publisher=line.slice(0,a).trim(),rawUrl=line.slice(a+1,b).trim(),quote=line.slice(b+1).replace(/^ /,"");
   if(!publisher||publisher.length>100||rawUrl.length>800||!quote.trim()||quote.length>2000)throw new Error("Check evidence publisher, URL and quote lengths.");
   let url:URL;try{url=new URL(rawUrl);}catch{throw new Error("Provide a valid HTTPS source URL for each quote.");}
   if(url.protocol!=="https:"||url.username||url.password||!url.hostname.includes(".")||/^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(url.hostname))throw new Error("Use public HTTPS source URLs without credentials.");
   // Evidence is never fetched. Detect common identifiers without modifying a quote.
   if(Object.keys(scrubPii(publisher+"\n"+quote).counts).length)throw new Error("Possible sensitive identifier detected. Redact it in the privacy workspace and re-paste the sanitized evidence.");
   const key=normalize(quote);if(quotes.has(key))throw new Error("Duplicate quotes are not independent observations. Remove duplicates.");quotes.add(key);
   return {id:(kind==="ad"?"A":kind==="review"?"R":"S")+String(i+1).padStart(2,"0"),kind,publisher,url:url.href,host:url.hostname.toLowerCase().replace(/^www\./,""),quote};
 });
}
export function parseResearchInput(body:unknown):ResearchInput{
 if(!body||typeof body!=="object"||Array.isArray(body))throw new Error("Invalid research input.");
 const x=body as Record<string,unknown>;
 if(Object.keys(x).length!==4||x.privacyReviewed!==true)throw new Error("Confirm that evidence is authorized and manually privacy-reviewed.");
 const ads=parseEvidence(x.ads,"ad"),reviews=parseEvidence(x.reviews,"review"),sources=parseEvidence(x.sources,"source");
 if(new Set(ads.map(a=>normalize(a.publisher))).size<2)throw new Error("Provide ads from at least two different competitors.");
 return {ads,reviews,sources};
}
export function distinctSources(a:Evidence,b:Evidence){
 // Conservative: shared host or publisher is not sufficient, including two subdomains of the same platform.
 const family=(host:string)=>{const parts=host.split(".");return parts.slice(parts.length>=3&&parts.at(-1)!.length===2&&["co","com","org","net","gov","ac"].includes(parts.at(-2)!)?-3:-2).join(".");};
 return a.id!==b.id&&normalize(a.publisher)!==normalize(b.publisher)&&family(a.host)!==family(b.host)&&normalize(a.quote)!==normalize(b.quote);
}
