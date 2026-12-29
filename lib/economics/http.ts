import { reply,sameOrigin } from "../workspaces/http";
import { parseSheet,type SheetInput,type Sheet,type SheetList } from "./sheet";
export type EconomicsSession={kind:"ready";list(w:string):Promise<SheetList|null>;save(w:string,x:SheetInput):Promise<Sheet|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function economicsRequest(req:Request,session:EconomicsSession,w:string){
 if(session.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(session.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(w))return reply({error:"Workspace not found."},404);
 try{
   if(req.method==="GET"){const data=await session.list(w);return data?reply(data):reply({error:"Workspace not found."},404);}
   if(req.method==="POST"){
     if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
     if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
     let input:SheetInput;
     try{const raw=await req.text();if(raw.length>4096)return reply({error:"Sheet is too large."},413);input=parseSheet(JSON.parse(raw));}
     catch(e){return reply({error:e instanceof SyntaxError?"Invalid JSON.":e instanceof Error?e.message:"Invalid sheet."},400);}
     const data=await session.save(w,input);
     return data?reply({sheet:data},201):reply({error:"Workspace not found."},404);
   }
   return reply({error:"Method not allowed."},405);
 }catch{return reply({error:"Economics service unavailable."},503);}
}
