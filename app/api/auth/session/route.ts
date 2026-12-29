import { supabaseServer } from "@/lib/supabase/server";
import { reply, sameOrigin } from "@/lib/workspaces/http";
export const dynamic="force-dynamic";
export async function POST(req:Request){
 if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
 if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
 try{
   const client=await supabaseServer();
   if(!client)return reply({error:"Workspace service is not configured."},503);
   const body=await req.json().catch(()=>null);
   if(!body||typeof body.email!=="string"||typeof body.password!=="string"||body.email.length>320||body.password.length>1024)return reply({error:"Invalid sign-in details."},400);
   const {error}=await client.auth.signInWithPassword({email:body.email,password:body.password});
   return error?reply({error:"Sign-in failed."},401):reply({ok:true});
 }catch{return reply({error:"Sign-in service unavailable."},503);}
}
export async function DELETE(req:Request){
 if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
 try{
   const client=await supabaseServer();
   if(!client)return reply({error:"Workspace service is not configured."},503);
   const {error}=await client.auth.signOut({scope:"local"});
   return error?reply({error:"Sign-out failed."},503):reply({ok:true});
 }catch{return reply({error:"Sign-out service unavailable."},503);}
}
