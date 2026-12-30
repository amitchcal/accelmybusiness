import "server-only";
import {supabaseServer} from "../supabase/server";
import type {Session} from "./http";
export async function workflowSession():Promise<Session>{
 try{const c=await supabaseServer();if(!c)return {kind:"unconfigured"};const {data,error}=await c.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
 return {kind:"ready",rpc:async(name,args)=>{const {data,error}=await c.rpc(name,args);if(error)throw Error("Workflow request failed");return data;}};
 }catch{return {kind:"unconfigured"};}
}
