import "server-only";
import {supabaseServer} from "../supabase/server";
import type {Session} from "./http";
import type {Access,Source} from "./model";
export async function diagnosticsSession():Promise<Session>{try{
 const client=await supabaseServer();if(!client)return {kind:"unconfigured"};const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
 const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw Error("Diagnostics request failed");return data as T|null;};
 return {kind:"ready",list:w=>call<Access>("list_diagnostics_context",{w}),source:(w,id)=>call<Source>("get_diagnostics_economics",{w,sheet_id:id})};
}catch{return {kind:"unconfigured"};}}
