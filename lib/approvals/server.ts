import "server-only";
import {supabaseServer} from "../supabase/server";
import type {ApprovalSession} from "./http";
import type {ApprovalList,MutationResult} from "./model";
export async function approvalSession():Promise<ApprovalSession>{
 try{
   const client=await supabaseServer();
   if(!client)return {kind:"unconfigured"};
   const {data,error}=await client.auth.getUser();
   if(error||!data.user)return {kind:"unauthenticated"};
   const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{
     const {data,error}=await client.rpc(name,args);if(error)throw new Error("Approval request failed");return data as T|null;
   };
   return {kind:"ready",list:w=>call<ApprovalList>("list_my_approvals",{w:w??null}),
     submit:(w,x)=>call<MutationResult>("submit_workspace_approval",{w,request_key_arg:x.requestKey,required:x.requiresApproval,action:x.actionType,p:x.payload}),
     decide:(w,id,x)=>call<MutationResult>("decide_workspace_approval",{w,approval_id:id,operation:x.operation,expected_hash:x.expectedHash})};
 }catch{return {kind:"unconfigured"};}
}
