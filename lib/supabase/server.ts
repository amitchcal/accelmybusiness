import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Session, Workspace } from "@/lib/workspaces/http";
export async function supabaseServer() {
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return null;
 const jar=await cookies();
 return createServerClient(url,key,{cookies:{getAll:()=>jar.getAll(),setAll:(values)=>{for(const {name,value,options} of values)jar.set(name,value,{...options,httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production"});}}});
}
export async function workspaceSession():Promise<Session> {
 try {
   const client=await supabaseServer();
   if(!client)return {kind:"unconfigured"};
   const {data,error}=await client.auth.getUser();
   if(error||!data.user)return {kind:"unauthenticated"};
   const call=async(name:string,args?:Record<string,string>):Promise<Workspace[]>=>{
     const {data,error}=await client.rpc(name,args);
     if(error||!Array.isArray(data))throw new Error("Workspace request failed");
     return data as Workspace[];
   };
   return {kind:"ready",store:{list:()=>call("list_my_workspaces"),read:id=>call("read_my_workspace",{w:id}),rename:(id,name)=>call("rename_my_workspace",{w:id,new_name:name})}};
 } catch { return {kind:"unconfigured"}; }
}
