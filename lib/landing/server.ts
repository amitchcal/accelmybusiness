import "server-only";
import {supabaseServer} from "../supabase/server";
import type {LandingSession} from "./http";
import type {LandingState,LandingMutation} from "./model";
export async function landingSession():Promise<LandingSession>{try{
 const client=await supabaseServer();if(!client)return {kind:"unconfigured"};const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
 const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw new Error("Landing request failed");return data as T|null;};
 return {kind:"ready",list:w=>call<LandingState>("list_landing_studio",{w}),generate:(w,x)=>call<LandingMutation>("create_landing_draft",{w,x,privacy_reviewed:true}),review:(w,id,hash,checks)=>call<LandingMutation>("record_landing_draft_review",{w,draft_id:id,expected_hash:hash,confirmed_ids:checks,acknowledged:true})};
 }catch{return {kind:"unconfigured"};}}
