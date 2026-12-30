export const ACTIONS=["email_broadcast","whatsapp_broadcast","publish_ad","change_budget","deploy_page"] as const;
export type ActionType=typeof ACTIONS[number]|"gbp_review_reply"|"gbp_review_request";
export const ACTION_LABELS:Record<ActionType,string>={email_broadcast:"Email broadcast",whatsapp_broadcast:"WhatsApp broadcast",publish_ad:"Publish advertisement",change_budget:"Change ad budget",deploy_page:"Deploy landing page",gbp_review_reply:"GBP review reply",gbp_review_request:"GBP review request"};
export const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const hashPattern=/^[a-f0-9]{64}$/;
export type Payload={targetRef:string;before:string|number;after:string|number};
export type Submission={requestKey:string;requiresApproval:true;actionType:ActionType;payload:Payload};
export type Decision={operation:"approve"|"reject"|"simulate";expectedHash:string};
export type Approval={id:string;workspace_id:string;created_at:string;action_type:ActionType;payload_json:Payload;diff_preview:string;payload_hash:string;status:"pending"|"approved"|"rejected"|"simulated";requested_by:string;reviewed_by:string|null;reviewed_at:string|null;simulated_by:string|null;simulated_at:string|null;simulation_receipt:string|null};
export type ApprovalWorkspace={id:string;name:string;role:"owner"|"admin"|"manager"|"editor"};
export type ApprovalList={workspaces:ApprovalWorkspace[];entries:Approval[]};
export type MutationResult={outcome:"ok";entry:Approval}|{outcome:"conflict"};
const object=(x:unknown):Record<string,unknown>=>{if(!x||typeof x!=="object"||Array.isArray(x))throw new Error("Expected an object.");return x as Record<string,unknown>;};
const exact=(x:Record<string,unknown>,keys:string[])=>keys.length===Object.keys(x).length&&keys.every(k=>Object.hasOwn(x,k));
export function parseSubmission(raw:unknown):Submission{
 const x=object(raw);
 if(!exact(x,["requestKey","requiresApproval","actionType","payload"])||typeof x.requestKey!=="string"||!uuid.test(x.requestKey)||x.requiresApproval!==true||typeof x.actionType!=="string"||!ACTIONS.includes(x.actionType as typeof ACTIONS[number]))throw new Error("Invalid approval request.");
 const payload=object(x.payload);
 if(!exact(payload,["targetRef","before","after"])||typeof payload.targetRef!=="string"||!/^[a-zA-Z0-9_:-]{1,80}$/.test(payload.targetRef))throw new Error("Use an opaque target reference, not contact details or URLs.");
 if(x.actionType==="change_budget"){
   for(const n of [payload.before,payload.after])if(typeof n!=="number"||!Number.isSafeInteger(n)||n<0||n>5_000_000_000)throw new Error("Budget values must be integer paise between 0 and ₹5 crore.");
 }else if(typeof payload.before!=="string"||typeof payload.after!=="string"||payload.before.length>4000||payload.after.length>4000||!payload.after.trim())throw new Error("Enter a proposed change of 1–4000 characters.");
 return {requestKey:x.requestKey,requiresApproval:true,actionType:x.actionType as ActionType,payload:payload as Payload};
}
export function parseDecision(raw:unknown):Decision{
 const x=object(raw);
 if(!exact(x,["operation","expectedHash"])||!["approve","reject","simulate"].includes(String(x.operation))||typeof x.operation!=="string"||typeof x.expectedHash!=="string"||!hashPattern.test(x.expectedHash))throw new Error("Review the exact payload hash before deciding.");
 return x as Decision;
}
