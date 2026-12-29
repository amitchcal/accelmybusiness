import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../privacy/model";
import {parseCommand,type Input,type State,type Mutation,type Gate} from "./model";
export type Session={kind:"ready";list(w:string):Promise<State|null>;create(w:string,x:Input):Promise<Mutation|null>;review(w:string,id:string,hash:string,d:"clear"|"reject"):Promise<Mutation|null>;gate(w:string,id:string,hash:string):Promise<Gate|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function complianceRequest(req:Request,s:Session,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Compliance workspace not found."},404);
 try{
 if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,launchAllowed:false}):reply({error:"Compliance workspace not found."},404);}
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
 if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
 let c;try{const raw=await req.text();if(raw.length>40000)return reply({error:"Request too large."},413);c=parseCommand(JSON.parse(raw));}catch(e){return reply({error:e instanceof SyntaxError?"Invalid JSON.":e instanceof Error?e.message:"Invalid request."},400);}
 const r=c.operation==="create"?await s.create(w,c.input):c.operation==="review"?await s.review(w,c.id,c.expectedHash,c.decision):await s.gate(w,c.id,c.expectedHash);
 if(!r)return reply({error:"Compliance workspace or audit not found."},404);
 if(r.outcome==="conflict")return reply({error:"Exact version conflict or already reviewed."},409);
 if(r.outcome==="blocked")return reply({...r,error:"Compliance blocked: unresolved findings, unreviewed or mismatched version.",launchAllowed:false},422);
 return reply({...r,launchAllowed:false,externalInference:false},c.operation==="create"?201:200);
 }catch{return reply({error:"Compliance service unavailable."},503);}
}
