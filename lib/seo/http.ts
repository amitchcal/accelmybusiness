import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../privacy/model";
import {parseInput,type Access,type Evidence} from "./model";
import {buildReport,clientReport,type Report} from "./engine";
import {seal,verify} from "./sign";
export type Session={kind:"ready";key:Buffer|null;access(w:string,review:boolean):Promise<Access|null>;hosts(w:string):string[];crawl(url:string,hosts:string[]):Promise<Evidence>}|{kind:"unconfigured"|"unauthenticated"};
export async function seoRequest(req:Request,s:Session,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"SEO workspace not found."},404);
 try{
   if(req.method==="GET"){
     const a=await s.access(w,false);return a?reply({...a,reviewConfigured:s.key!==null,canReview:["owner","admin","manager"].includes(a.role),crawlHosts:s.hosts(w),externalInference:false}):reply({error:"SEO workspace not found."},404);
   }
   if(req.method!=="POST")return reply({error:"Method not allowed."},405);
   if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
   if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
   let c:Record<string,unknown>;try{
     const raw=await req.text();if(Buffer.byteLength(raw)>700000)return reply({error:"Request too large."},413);
     c=JSON.parse(raw);if(!c||typeof c!=="object"||Array.isArray(c))throw Error();
   }catch{return reply({error:"Invalid audit command."},400);}
   if(c.operation==="audit"&&Object.keys(c).length===2){
     const a=await s.access(w,false);if(!a)return reply({error:"SEO workspace not found."},404);
     let x;try{x=parseInput(c.input);}catch(e){return reply({error:e instanceof Error?e.message:"Invalid audit input."},400);}
     let e:Evidence;
     if(x.mode==="crawl"){
       const hosts=s.hosts(w);if(!hosts.includes(new URL(x.url).hostname))return reply({error:"Crawler not authorized for this workspace and host."},403);
       e=await s.crawl(x.url,hosts);
     }else e=x.evidence!;
     try{const report=buildReport(x,e);return reply({report,receipt:s.key?seal(s.key,w,report):null,clientExportAllowed:false});}catch{return reply({error:"Snapshot cannot be safely inspected. Supply a smaller, valid public HTML page."},400);}
   }
   if(c.operation==="review"&&Object.keys(c).length===4&&c.acknowledged===true){
     const a=await s.access(w,true);if(!a)return reply({error:"SEO review not available."},404);
     if(!s.key)return reply({error:"SEO review signing is not configured."},503);
     if(!verify(s.key,w,c.report,c.receipt))return reply({error:"Report changed, expired, or belongs to another workspace. Run audit again."},409);
     const reviewedAt=new Date().toISOString();
     return reply({reportText:clientReport(c.report as Report,reviewedAt),reviewedAt,clientExportAllowed:true,reviewType:"human_review_attestation"});
   }
   return reply({error:"Invalid audit command."},400);
 }catch{return reply({error:"SEO audit service unavailable."},503);}
}
