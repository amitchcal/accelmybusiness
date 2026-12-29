export const SOURCES=["csv","whatsapp","transcript","text","skill_prompt"] as const;
export type Source=typeof SOURCES[number];
export const SOURCE_LABELS:Record<Source,string>={csv:"CSV spreadsheet",whatsapp:"WhatsApp text export",transcript:"Call transcript (text)",text:"Classified plain text",skill_prompt:"Prepared skill prompt"};
export const MAX_BYTES=256*1024;
export const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const digest=/^[a-f0-9]{64}$/;
export type PreviewInput={source:Source;raw:string;knownNames:string[]};
export type ReviewInput={previewId:string;expectedHash:string;maskedText:string;acknowledged:true;decision:"approve"|"reject"|"simulate"};
export type PrivacyCommand={operation:"preview"}&PreviewInput|{operation:"review"}&ReviewInput;
export type PrivacyRecord={id:string;source_kind:Source;masked_hash:string;redaction_count:number;status:"pending_review"|"reviewed"|"rejected"|"simulated";created_at:string;expires_at:string;reviewed_at:string|null;simulated_at:string|null};
export type PrivacyState={workspaceName:string;records:PrivacyRecord[]};
export type PrivacyMutation={outcome:"ok";record:PrivacyRecord}|{outcome:"conflict"};
export function checkText(t:unknown):t is string{return typeof t==="string"&&t.trim().length>0&&new TextEncoder().encode(t).length<=MAX_BYTES&&!/[\u0000\u0001-\u0008\u000b\u000c\u000e-\u001f\ufffd]/u.test(t);}
export function parsePrivacyCommand(raw:unknown):PrivacyCommand{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw new Error("Invalid privacy request.");
 const x=raw as Record<string,unknown>,n=Object.keys(x).length;
 if(x.operation==="preview"&&n===4&&SOURCES.includes(x.source as Source)&&checkText(x.raw)&&Array.isArray(x.knownNames)&&x.knownNames.length<=100&&x.knownNames.every(v=>typeof v==="string"&&v.trim().length>0&&v.length<=100))return {operation:"preview",source:x.source as Source,raw:x.raw,knownNames:x.knownNames.map(v=>v.trim())};
 if(x.operation==="review"&&n===6&&typeof x.previewId==="string"&&uuid.test(x.previewId)&&typeof x.expectedHash==="string"&&digest.test(x.expectedHash)&&checkText(x.maskedText)&&x.acknowledged===true&&(x.decision==="approve"||x.decision==="reject"||x.decision==="simulate"))return {operation:"review",previewId:x.previewId,expectedHash:x.expectedHash,maskedText:x.maskedText,acknowledged:true,decision:x.decision};
 throw new Error("Choose a supported source, bounded UTF-8 text and valid review details.");
}
