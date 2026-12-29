import "server-only";
import {supabaseServer} from "../supabase/server";
import type {BrainSession} from "./http";
import type {BrainState,BrainMutation,Evidence,StressReport} from "./model";
export async function brainSession():Promise<BrainSession>{
 try{
   const client=await supabaseServer();
   if(!client)return {kind:"unconfigured"};
   const {data,error}=await client.auth.getUser();
   if(error||!data.user)return {kind:"unauthenticated"};
   const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw new Error("Brain request failed");return data as T|null;};
   return {kind:"ready",list:w=>call<BrainState>("list_workspace_brain",{w}),submit:(w,x)=>call<BrainMutation>("submit_workspace_brain",{w,x}),review:(w,id,operation,hash)=>call<BrainMutation>("review_workspace_brain",{w,release_id_arg:id,operation,expected_hash:hash}),search:(w,query)=>call<Evidence[]>("search_workspace_brain",{w,query}),stress:w=>call<StressReport>("stress_workspace_brain",{w})};
 }catch{return {kind:"unconfigured"};}
}
