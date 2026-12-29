import "server-only";
import {supabaseServer} from "../supabase/server";
import type {PathSession} from "./http";
import type {PathState,PathMutation} from "./model";
export async function pathSession():Promise<PathSession>{try{
 const client=await supabaseServer();if(!client)return {kind:"unconfigured"};const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
 const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw new Error("Funnel request failed");return data as T|null;};
 return {kind:"ready",list:w=>call<PathState>("list_path_blueprints",{w}),generate:(w,x)=>call<PathMutation>("create_path_blueprint",{w,x,privacy_reviewed:true})};
 }catch{return {kind:"unconfigured"};}}
