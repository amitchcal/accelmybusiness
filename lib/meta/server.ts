import "server-only";
import {supabaseServer} from "../supabase/server";
import type {Session} from "./http";
import type {State,Mutation,Submit,Gate} from "./model";
export async function metaSession():Promise<Session>{try{
 const client=await supabaseServer();if(!client)return {kind:"unconfigured"};const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
 const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw Error("Meta request failed");return data as T|null;};
 return {kind:"ready",list:w=>call<State>("list_meta_studio",{w}),create:(w,x)=>call<Mutation>("create_meta_plan",{w,x}),submit:(w,id,h)=>call<Submit>("submit_meta_plan",{w,plan_id:id,expected_hash:h}),gate:(w,id,h)=>call<Gate>("check_meta_plan_gate",{w,plan_id:id,expected_hash:h})};
}catch{return {kind:"unconfigured"};}}
