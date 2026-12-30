import "server-only";
import {createClient} from "@supabase/supabase-js";
import {supabaseServer} from "../supabase/server";
import type {Session,ExitStore} from "./http";
import type {Mutation,State} from "./model";
export function exitStore():ExitStore|null{
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key||process.env.CRM_WEBHOOK_ENABLED!=="true")return null;
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 return {ingest:async(w,secret,x)=>{const {data,error}=await client.rpc("ingest_drip_exit",{w,secret,x});if(error)throw Error("Exit request failed.");return data as Mutation;}};
}
export async function dripSession():Promise<Session>{
 try{
 const client=await supabaseServer();if(!client)return {kind:"unconfigured"};
 const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
 const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw Error("Drip request failed.");return data as T|null;};
 return {kind:"ready",list:w=>call<State>("list_drip",{w}),mutate:async(w,c)=>{
 if(c.operation==="create")return call<Mutation>("create_drip_template",{w,k:c.requestKey,x:c.input});
 if(c.operation==="review")return call<Mutation>("review_drip_template",{w,t:c.template,h:c.hash,decision:c.decision,checked:c.checked});
 if(c.operation==="enroll")return call<Mutation>("enroll_drip",{w,l:c.lead,t:c.template,h:c.hash,consent:c.consent});
 if(c.operation==="exit")return call<Mutation>("record_drip_exit",{w,l:c.lead,ref:c.ref,kind_arg:c.kind,ch:c.channel});
 if(c.operation==="simulate")return call<Mutation>("simulate_drip_touch",{w,d:c.sequence,expected:c.expected});
 return call<Mutation>("ack_drip_handoff",{w,e:c.event});
 }};
 }catch{return {kind:"unconfigured"};}
}
