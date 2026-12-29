import "server-only";
import { supabaseServer } from "../supabase/server";
import type { EconomicsSession } from "./http";
import type { Sheet,SheetList } from "./sheet";
export async function economicsSession():Promise<EconomicsSession>{
 try{
   const client=await supabaseServer();
   if(!client)return {kind:"unconfigured"};
   const {data,error}=await client.auth.getUser();
   if(error||!data.user)return {kind:"unauthenticated"};
   const rpc=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{
     const {data,error}=await client.rpc(name,args);
     if(error)throw new Error("Economics request failed");
     return data as T|null;
   };
   return {kind:"ready",list:w=>rpc<SheetList>("list_workspace_economics",{w}),save:(w,x)=>rpc<Sheet>("save_workspace_economics",{w,x})};
 }catch{return {kind:"unconfigured"};}
}
