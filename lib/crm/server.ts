import "server-only";
import {createHash,randomBytes} from "node:crypto";
import {createClient} from "@supabase/supabase-js";
import {supabaseServer} from "../supabase/server";
import type {Session,WebhookStore} from "./http";
import type {Mutation,State} from "./model";
export function webhookStore():WebhookStore|null{
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key||process.env.CRM_WEBHOOK_ENABLED!=="true")return null;
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 return {ingest:async(w,secret,payload)=>{const {data,error}=await client.rpc("ingest_crm",{w,secret,x:payload});if(error)throw Error("Ingest failed.");return data as Mutation;}};
}
export async function crmSession():Promise<Session>{
 try{
 const client=await supabaseServer();if(!client)return {kind:"unconfigured"};
 const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
 const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw Error("CRM request failed.");return data as T|null;};
 return {kind:"ready",list:w=>call<State>("list_crm",{w}),mutate:async(w,c)=>{
 if(c.operation==="configure"){const secret=randomBytes(32).toString("hex");const r=await call<Mutation>("configure_crm",{w,h:createHash("sha256").update(secret).digest("hex"),src:c.sources});return r?.outcome==="ok"?{...r,secret}:r;}
 if(c.operation==="disable")return call<Mutation>("configure_crm",{w,h:null,src:[]});
 if(c.operation==="move")return call<Mutation>("move_crm_lead",{w,lead:c.lead,expected:c.expected,next_stage:c.stage});
 return call<Mutation>("ack_crm_alert",{w,alert:c.alert});
 }};
 }catch{return {kind:"unconfigured"};}
}
