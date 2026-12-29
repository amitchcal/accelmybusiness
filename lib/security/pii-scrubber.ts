/** Best-effort deterministic redaction for reviewed text, never proof of anonymization. */
export interface ScrubResult { text:string; counts:Record<string,number>; requiresReview:true }
export function scrubPii(input:string,knownNames:readonly string[]=[]):ScrubResult {
  if(typeof input!=="string"||input.length>1_000_000)throw new RangeError("Expected text ≤1 MB characters");
  const counts:Record<string,number>={}; let text=input;
  const redact=(pattern:RegExp,kind:string)=>{text=text.replace(pattern,()=>{counts[kind]=(counts[kind]??0)+1;return "["+kind+"_REDACTED]";});};
  // Prefer labeled credentials and IDs before overlapping generic number patterns.
  redact(/\b(?:account(?:\s+(?:number|no))?|a\/c|bank\s+account|card\s+(?:number|no)|passport(?:\s+(?:number|no))?|otp|pin|cvv|aadhaar|aadhar|pan)\s*[:=#-]?\s*[A-Z0-9][A-Z0-9 -]{2,30}(?=\s*(?:[,;\n]|$))/gi,"CREDENTIAL");
  redact(/\b(?:\d[ -]?){13,19}\b/g,"LONG_NUMBER");
  redact(/\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g,"AADHAAR");
  redact(/\b[A-Z]{5}\d{4}[A-Z]\b/gi,"PAN");
  redact(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,"EMAIL");
  redact(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g,"PHONE");
  redact(/\b[A-Z0-9._-]{2,}@(?!\[)[A-Z][A-Z0-9_-]{1,}\b/gi,"UPI");
  const names=[...new Set(knownNames.map(x=>x.trim()).filter(Boolean))].sort((a,b)=>b.length-a.length);
  for(const [i,name] of names.entries()){
    const safe=name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    text=text.replace(new RegExp("(?<![\\p{L}\\p{N}])"+safe+"(?![\\p{L}\\p{N}])","giu"),()=>{counts.NAME=(counts.NAME??0)+1;return "C"+String(i+1).padStart(3,"0");});
  }
  return {text,counts,requiresReview:true};
}
