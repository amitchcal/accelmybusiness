import "server-only";
import {supabaseServer} from "../supabase/server";
import {keyFromEnv} from "./sign";
import type {PrivacySession} from "./http";
import type {PrivacyMutation,PrivacyState} from "./model";
export async function privacySession():Promise<PrivacySession>{
 try{
   const client=await supabaseServer();if(!client)return {kind:"unconfigured"};
   const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
   const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw new Error("Privacy request failed");return data as T|null;};
   return {kind:"ready",actorId:data.user.id,key:keyFromEnv(process.env),list:w=>call<PrivacyState>("list_workspace_privacy",{w}),register:(w,id,source,hash,count,signature)=>call<PrivacyMutation>("register_privacy_preview",{w,preview_id:id,source,masked_hash_arg:hash,redaction_count_arg:count,signature}),review:(w,id,hash,decision,signature)=>call<PrivacyMutation>("review_privacy_preview",{w,preview_id:id,masked_hash_arg:hash,decision,signature})};
 }catch{return {kind:"unconfigured"};}
}
