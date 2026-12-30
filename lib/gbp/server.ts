import "server-only";
import {supabaseServer} from "../supabase/server";
import type {Session} from "./http";
import type {Mutation,State} from "./model";
export async function gbpSession():Promise<Session>{
 try{
 const client=await supabaseServer();if(!client)return {kind:"unconfigured"};
 const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
 const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw Error("GBP request failed.");return data as T|null;};
 return {kind:"ready",list:w=>call<State>("list_gbp",{w}),mutate:(w,c)=>call<Mutation>(c.operation==="profile"?"save_gbp_profile":"log_gbp_event",{w,k:c.requestKey,expected:c.expectedHash,x:c.input})};
 }catch{return {kind:"unconfigured"};}
}
