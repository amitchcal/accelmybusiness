import "server-only";
import {createClient} from "@supabase/supabase-js";
import {supabaseServer} from "../supabase/server";
import type {Session,CaptureStore} from "./http";
import type {Mutation,State} from "./model";
export function captureStore():CaptureStore|null{
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key||process.env.PAYMENTS_TEST_ENABLED!=="true")return null;
 let config:Record<string,unknown>;try{const x=JSON.parse(process.env.PAYMENTS_TEST_WEBHOOK_SECRETS??"{}");if(!x||typeof x!=="object"||Array.isArray(x))return null;config=x;}catch{return null;}
 const client=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 return {secret:w=>{const s=Object.hasOwn(config,w.toLowerCase())?config[w.toLowerCase()]:null;return typeof s==="string"&&Buffer.byteLength(s)>=16&&Buffer.byteLength(s)<=128?s:null;},capture:async(w,raw,sig,event_ref_arg)=>{const {data,error}=await client.rpc("reconcile_test_capture",{w,raw,sig,event_ref_arg});if(error)throw Error("Capture failed.");return data as Mutation;}};
}
export async function paymentSession():Promise<Session>{
 try{
 const c=await supabaseServer();if(!c)return {kind:"unconfigured"};const {data,error}=await c.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
 const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await c.rpc(name,args);if(error)throw Error("Payment request failed.");return data as T|null;};
 return {kind:"ready",list:w=>call<State>("list_test_payments",{w}),mutate:(w,x)=>x.operation==="register"?call<Mutation>("register_test_order",{w,l:x.lead,k:x.requestKey,x:x.input}):call<Mutation>("rehearse_test_payment",{w,p:x.payment,h:x.hash,checked:x.checked})};
 }catch{return {kind:"unconfigured"};}
}
