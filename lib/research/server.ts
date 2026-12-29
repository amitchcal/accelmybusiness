import "server-only";
import {supabaseServer} from "../supabase/server";
import type {ResearchSession} from "./http";
import type {ResearchAccess} from "./model";
export async function researchSession():Promise<ResearchSession>{
 try{
   const client=await supabaseServer();if(!client)return {kind:"unconfigured"};
   const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
   return {kind:"ready",access:async(w,operation)=>{const {data,error}=await client.rpc("research_workspace_access",{w,operation});if(error)throw new Error("Research access failed");return data as ResearchAccess|null;}};
 }catch{return {kind:"unconfigured"};}
}
