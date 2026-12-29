import {reply,sameOrigin} from "../workspaces/http";
import {parsePrivacyCommand,uuid,type PrivacyState,type PrivacyMutation,type Source,type PrivacyCommand} from "./model";
import {ingest} from "./ingest";
import {scrubPii} from "../security/pii-scrubber";
import {newPreviewId,previewSignature,reviewSignature,textHash} from "./sign";
export type PrivacySession={kind:"ready";actorId:string;key:Buffer|null;list(w:string):Promise<PrivacyState|null>;register(w:string,id:string,source:Source,hash:string,count:number,signature:string):Promise<PrivacyMutation|null>;review(w:string,id:string,hash:string,decision:string,signature:string):Promise<PrivacyMutation|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function privacyRequest(req:Request,s:PrivacySession,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Privacy workspace not found."},404);
 try{
   if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,signingConfigured:s.key!==null,externalInference:false}):reply({error:"Privacy workspace not found."},404);}
   if(req.method!=="POST")return reply({error:"Method not allowed."},405);
   if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
   if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
   if(!s.key)return reply({error:"Privacy signing is not configured. No external inference is enabled."},503);
   let c:PrivacyCommand;
   try{const body=await req.text();if(body.length>1_600_000)return reply({error:"Request too large."},413);c=parsePrivacyCommand(JSON.parse(body));}catch{return reply({error:"Invalid classified input or review details."},400);}
   if(c.operation==="preview"){
     let masked;try{masked=ingest(c);}catch(e){return reply({error:e instanceof Error?e.message:"Invalid input."},400);}
     const id=newPreviewId(),hash=textHash(masked.text);
     const result=await s.register(w,id,c.source,hash,masked.total,previewSignature(s.key,w,s.actorId,id,c.source,hash,masked.total));
     if(!result)return reply({error:"Privacy workspace not found."},404);
     if(result.outcome==="conflict")return reply({error:"Preview conflict. Create a new preview."},409);
     return reply({record:result.record,maskedText:masked.text,counts:masked.counts,warnings:masked.warnings,externalInference:false},201);
   }
   if(textHash(c.maskedText)!==c.expectedHash)return reply({error:"Preview content changed. Scrub and review again."},409);
   // A second deterministic scan is defense-in-depth; unknown identifiers still need human review.
   if(c.decision!=="reject"&&Object.keys(scrubPii(c.maskedText).counts).length)return reply({error:"Potential remaining sensitive data. Reject and create a new preview."},422);
   const result=await s.review(w,c.previewId,c.expectedHash,c.decision,reviewSignature(s.key,w,s.actorId,c.previewId,c.expectedHash,c.decision));
   if(!result)return reply({error:"Privacy preview not found."},404);
   if(result.outcome==="conflict")return reply({error:"Preview expired, changed or already processed. Create a new preview."},409);
   return reply({record:result.record,externalInference:false,rawIdentifiersTransmitted:0,mode:c.decision==="simulate"?"simulation_only":"local_review"});
 }catch{return reply({error:"Privacy service unavailable. No external inference was attempted."},503);}
}
