import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../privacy/model";
import {parseInput,type Access} from "./model";
import {buildReport,markdownPage,evidenceManifest,serializeSchema,type Report} from "./engine";
import {seal,verify} from "./sign";
export type Session={kind:"ready";key:Buffer|null;access(w:string,review:boolean):Promise<Access|null>}|{kind:"unconfigured"|"unauthenticated"};
export async function geoRequest(req:Request,s:Session,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"GEO workspace not found."},404);
 try{
   if(req.method==="GET"){const a=await s.access(w,false);return a?reply({...a,reviewConfigured:s.key!==null,canReview:["owner","admin","manager"].includes(a.role),externalInference:false}):reply({error:"GEO workspace not found."},404);}
   if(req.method!=="POST")return reply({error:"Method not allowed."},405);
   if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
   if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
   let c:Record<string,unknown>;try{const raw=await req.text();if(Buffer.byteLength(raw)>1500000)return reply({error:"Request too large."},413);c=JSON.parse(raw);if(!c||typeof c!=="object"||Array.isArray(c))throw Error();}catch{return reply({error:"Invalid GEO command."},400);}
   if(c.operation==="generate"&&Object.keys(c).length===2){
     if(!await s.access(w,false))return reply({error:"GEO workspace not found."},404);
     try{const report=buildReport(parseInput(c.input));return reply({report,receipt:s.key?seal(s.key,w,report):null,exportAllowed:false});}catch(e){return reply({error:e instanceof Error?e.message:"Invalid content input."},400);}
   }
   if(c.operation==="review"&&Object.keys(c).length===5&&c.factsChecked===true&&c.originalDataChecked===true){
     if(!await s.access(w,true))return reply({error:"GEO review not available."},404);
     if(!s.key)return reply({error:"GEO review signing is not configured."},503);
     if(!verify(s.key,w,c.report,c.receipt))return reply({error:"Draft changed, expired, or belongs to another workspace. Generate again."},409);
     const r=c.report as Report;
     if(!r.readyForReview||r.gapCount!==0||r.sections.some(s=>!s.pass)||r.faqs.some(f=>!f.complete)||r.schemaIssues.length||r.comparisonIssues.length)return reply({error:"Resolve all evidence and structural gaps before reviewed export."},422);
     const reviewedAt=new Date().toISOString();
     return reply({files:[{name:"geo-content.md",content:markdownPage(r),mime:"text/markdown"},{name:"geo-schema.json",content:serializeSchema(r),mime:"application/json"},{name:"geo-evidence-manifest.json",content:JSON.stringify({...evidenceManifest(r),reviewedAt,reviewType:"human_fact_and_original_data_attestation"},null,2),mime:"application/json"}],reviewedAt,exportAllowed:true,publishAllowed:false});
   }
   return reply({error:"Invalid GEO command."},400);
 }catch{return reply({error:"GEO content service unavailable."},503);}
}
