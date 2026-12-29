import "server-only";
import {supabaseServer} from "../supabase/server";
import type {SkillSession} from "./http";
import type {SkillList,SaveResult,PrepareResult} from "./model";
export async function skillSession():Promise<SkillSession>{
 try{
   const client=await supabaseServer();
   if(!client)return {kind:"unconfigured"};
   const {data,error}=await client.auth.getUser();
   if(error||!data.user)return {kind:"unauthenticated"};
   const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw new Error("Skill request failed");return data as T|null;};
   return {kind:"ready",list:w=>call<SkillList>("list_workspace_skills",{w}),save:(w,id,revision,x)=>call<SaveResult>("save_workspace_skill",{w,skill_id:id,expected_revision:revision,x}),prepare:(w,id)=>call<PrepareResult>("prepare_workspace_skill",{w,skill_id:id})};
 }catch{return {kind:"unconfigured"};}
}
