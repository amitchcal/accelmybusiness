import {reply,sameOrigin} from "../workspaces/http";
import {uuid,parseSubmission,parseDecision,type Submission,type Decision,type ApprovalList,type MutationResult} from "./model";
export type ApprovalSession={kind:"ready";list(w?:string):Promise<ApprovalList|null>;submit(w:string,x:Submission):Promise<MutationResult|null>;decide(w:string,id:string,x:Decision):Promise<MutationResult|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function approvalRequest(req:Request,session:ApprovalSession,w?:string,id?:string){
 if(session.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(session.kind!=="ready")return reply({error:"Sign in required."},401);
 if(w!==undefined&&!uuid.test(w)||id!==undefined&&!uuid.test(id))return reply({error:"Approval not found."},404);
 try{
   if(req.method==="GET"&&id===undefined){const data=await session.list(w);return data?reply(data):reply({error:"Approval not found."},404);}
   if((req.method==="POST"&&w!==undefined&&id===undefined)||(req.method==="PATCH"&&w!==undefined&&id!==undefined)){
     if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
     if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
     let raw:unknown;try{const str=await req.text();if(str.length>24000)return reply({error:"Approval payload too large."},413);raw=JSON.parse(str);}catch{return reply({error:"Invalid JSON."},400);}
     let result:MutationResult|null;
     if(id===undefined){
       let input:Submission;try{input=parseSubmission(raw);}catch(e){return reply({error:e instanceof Error?e.message:"Invalid request."},400);}
       result=await session.submit(w!,input);
     }else{
       let input:Decision;try{input=parseDecision(raw);}catch(e){return reply({error:e instanceof Error?e.message:"Invalid decision."},400);}
       result=await session.decide(w!,id,input);
     }
     if(!result)return reply({error:"Approval not found."},404);
     if(result.outcome==="conflict")return reply({error:"The request has changed or was already processed. Refresh and review again."},409);
     return reply({entry:result.entry},id===undefined?201:200);
   }
   return reply({error:"Method not allowed."},405);
 }catch{return reply({error:"Approval service unavailable."},503);}
}
