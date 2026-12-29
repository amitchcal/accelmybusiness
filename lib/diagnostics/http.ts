import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../privacy/model";
import {parseInput,type Access,type Source} from "./model";
import {buildDiagnostics} from "./engine";
export type Session={kind:"ready";list(w:string):Promise<Access|null>;source(w:string,id:string):Promise<Source|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function diagnosticsRequest(req:Request,s:Session,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Diagnostics workspace not found."},404);
 try{
 if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,autoSpendAllowed:false}):reply({error:"Diagnostics workspace not found."},404);}
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
 if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
 let x;try{const raw=await req.text();if(raw.length>1_700_000)return reply({error:"Request too large."},413);x=parseInput(JSON.parse(raw));}catch(e){return reply({error:e instanceof SyntaxError?"Invalid JSON.":e instanceof Error?e.message:"Invalid request."},400);}
 const source=await s.source(w,x.economicsId);if(!source||source.sheet.id!==x.economicsId)return reply({error:"Diagnostics workspace or economics source not found."},404);
 try{return reply({report:buildDiagnostics(x,source),autoSpendAllowed:false});}catch(e){return reply({error:e instanceof Error?e.message:"Invalid CSV evidence."},400);}
 }catch{return reply({error:"Diagnostics service unavailable."},503);}
}
