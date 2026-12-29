import {scrubPii} from "../security/pii-scrubber";
import {checkText,type PreviewInput} from "./model";
export type Masked={text:string;counts:Record<string,number>;total:number;warnings:string[]};
const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
const normal=(s:string)=>s.trim().normalize("NFKC").toLocaleLowerCase("en-IN");
const header=(s:string)=>normal(s).replace(/[\s_-]+/g," ").replace(/[^a-z0-9 ]/g,"").trim();
const nameHeaders=new Set(["name","full name","first name","last name","customer name","client name","contact name","lead name","contact person","person name"]);
const sensitiveHeader=(s:string):string|null=>{
 if(/^(?:phone|mobile|telephone|contact number|phone number|mobile number|whatsapp|whatsapp number|customer phone|customer mobile|email|email address|customer email|client email|contact email)$/.test(s))return /email/.test(s)?"EMAIL":"PHONE";
 if(/(?:bank account|account number|account no|card number|credit card|debit card|upi|ifsc|iban|swift|routing number|cvv|otp|pin code|password|api key|access token|payment id)/.test(s))return "FINANCIAL_ID";
 if(/(?:aadhaar|aadhar|passport|pan number|government id|national id|voter id|driving licen[cs]e|tax id|social security)/.test(s)||s==="pan")return "GOV_ID";
 if(/(?:address|date of birth|birth date|dob|postal code|zip code)/.test(s))return "PERSONAL_DETAIL";
 return null;
};
/** Strict bounded parser: preserves escaped quotes, quoted line breaks, commas, CRLF. */
export function parseCsv(raw:string):string[][]{
 const rows:string[][]=[];let row:string[]=[],cell="",quoted=false,closed=false;
 function pushCell(){row.push(cell);cell="";closed=false;if(row.length>100)throw new Error("CSV has too many columns.");}
 function pushRow(){pushCell();rows.push(row);row=[];if(rows.length>1001)throw new Error("CSV has too many rows.");}
 for(let i=0;i<raw.length;i++){
   const c=raw[i];
   if(quoted){if(c==='"'){if(raw[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
   if(c==='"'){if(cell!==""||closed)throw new Error("Malformed CSV quoting.");quoted=true;continue;}
   if(c===","){pushCell();continue;}
   if(c==="\n"||c==="\r"){if(c==="\r"&&raw[i+1]==="\n")i++;pushRow();continue;}
   if(closed)throw new Error("Malformed CSV after closing quote.");cell+=c;
 }
 if(quoted)throw new Error("Unterminated CSV quote.");
 if(cell!==""||row.length>0||closed)pushRow();
 if(rows.length<2||rows[0].length<2||rows.some(r=>r.length!==rows[0].length)||rows[0].some(h=>!h.trim()))throw new Error("CSV needs a header and consistent comma-separated rows.");
 return rows;
}
function writeCsv(rows:string[][]){return rows.map(row=>row.map(v=>'"'+v.replace(/"/g,'""')+'"').join(",")).join("\n");}
const knownTextNames=(raw:string,source:PreviewInput["source"])=>{
 const names:string[]=[];
 for(const line of raw.split(/\r?\n/)){
   const named=line.match(/^\s*(?:customer|client|contact|lead|full)\s+name\s*[:=]\s*([^,;\n]{1,100})/i);
   if(named)names.push(named[1]);
   if(source==="whatsapp"){
     const m=line.match(/^\s*(?:\[?\d{1,4}[/.\-]\d{1,2}[/.\-]\d{1,4}[^\n]*?\s(?:-\s*|\]\s*))([^:\n]{1,100}):\s/);
     if(m&&/[\p{L}]/u.test(m[1]))names.push(m[1]);
   }
   if(source==="transcript"){
     const m=line.match(/^\s*(?:\[?\d{1,2}:\d{2}(?::\d{2})?\]?\s*)?(?:speaker\s+)?([\p{L}][\p{L}\p{M} .'-]{1,80}):\s/iu);
     if(m&&!/^(?:note|summary|phone|email|address|date|time|customer name|account|bank account|card number|transcript|speaker)$/i.test(m[1].trim()))names.push(m[1]);
   }
 }
 return names;
};
export function ingest(input:PreviewInput):Masked{
 if(!checkText(input.raw))throw new Error("Expected classified UTF-8 text, up to 256 KiB.");
 const raw=input.raw.replace(/^\ufeff/,"").normalize("NFKC");
 const counts:Record<string,number>={};
 const add=(k:string,n=1)=>{counts[k]=(counts[k]??0)+n;};
 const rows=input.source==="csv"?parseCsv(raw):null;
 const names=[...input.knownNames,...knownTextNames(raw,input.source)];
 if(rows)for(const r of rows.slice(1))r.forEach((v,i)=>{if(nameHeaders.has(header(rows[0][i]))&&v.trim())names.push(v.trim());});
 const mapping=new Map<string,{name:string;alias:string}>();
 for(const n of names){const key=normal(n);if(!key||key.length>100||mapping.has(key))continue;if(mapping.size>=1000)throw new Error("Too many distinct names; split the input.");mapping.set(key,{name:n.trim().normalize("NFKC"),alias:"C"+String(mapping.size+1).padStart(3,"0")});}
 const sorted=[...mapping.values()].sort((a,b)=>b.name.length-a.name.length);
 // Replace all names in one pass to avoid accidentally reprocessing aliases.
 const nameRegex=sorted.length?new RegExp("(?<![\\p{L}\\p{N}])(?:"+sorted.map(x=>escape(x.name)).join("|")+")(?![\\p{L}\\p{N}])","giu"):null;
 function maskText(value:string){
   const named=nameRegex?value.replace(nameRegex,n=>{const alias=mapping.get(normal(n))?.alias;if(!alias)return n;add("NAME");return alias;}):value;
   const result=scrubPii(named);
   for(const [k,n] of Object.entries(result.counts))add(k,n);
   return result.text;
 }
 const text=rows?writeCsv(rows.map((r,ri)=>r.map((v,i)=>{
   if(ri===0)return (nameHeaders.has(header(v))||sensitiveHeader(header(v)))&&/^[A-Za-z _-]+$/.test(v)?v:maskText(v);
   if(!v.trim())return v;
   const h=header(rows[0][i]);
   if(nameHeaders.has(h)){const m=mapping.get(normal(v));if(m){add("NAME");return m.alias;}add("NAME");return "[NAME_REDACTED]";}
   const sensitive=sensitiveHeader(h);if(sensitive){add(sensitive);return "["+sensitive+"_REDACTED]";}
   return maskText(v);
 }))):maskText(raw);
 if(!checkText(text))throw new Error("Masked preview exceeds size limit or is invalid.");
 return {text,counts,total:Object.values(counts).reduce((a,b)=>a+b,0),warnings:["Deterministic masking is not guaranteed anonymization. Review unknown names, addresses, context and indirect identifiers manually.","No raw input or name mapping is stored. No external inference is enabled.",...(rows?["CSV headers and row structure are preserved; unsupported or unrecognized columns require manual review."]:[ "Speaker and labeled-name detection is format-dependent; supply additional names before review."])]};
}
