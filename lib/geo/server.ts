import "server-only";
import {supabaseServer} from "../supabase/server";
import {keyFromEnv} from "./sign";
import type {Session} from "./http";
import type {Access} from "./model";
export async function geoSession():Promise<Session>{
 try{
   const client=await supabaseServer();if(!client)return {kind:"unconfigured"};
   const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
   return {kind:"ready",key:keyFromEnv(process.env),access:async(w,review)=>{
     const {data,error}=await client.rpc("geo_workspace_access",{w,review});if(error)throw Error("GEO workspace lookup failed.");return data as Access|null;
   }};
 }catch{return {kind:"unconfigured"};}
}
