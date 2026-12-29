import "server-only";
import {supabaseServer} from "../supabase/server";
import type {Session} from "./http";
import type {Mutation,State} from "./model";
export async function contentSession():Promise<Session>{
 try{
   const client=await supabaseServer();if(!client)return {kind:"unconfigured"};
   const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
   const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw Error("Content request failed.");return data as T|null;};
   return {kind:"ready",list:w=>call<State>("list_content_factory",{w}),create:(w,x)=>call<Mutation>("create_content_package",{w,x}),review:(w,id,h,decision,checked)=>call<Mutation>("review_content_package",{w,package_id_arg:id,expected_hash:h,decision,checked}),schedule:(w,id,h,date)=>call<Mutation>("schedule_content_package",{w,package_id_arg:id,expected_hash:h,start_date:date})};
 }catch{return {kind:"unconfigured"};}
}
