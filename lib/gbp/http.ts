import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../approvals/model";
import {parseCommand,type Command,type State,type Mutation} from "./model";
export type Session={kind:"ready";list(w:string):Promise<State|null>;mutate(w:string,c:Command):Promise<Mutation|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function gbpRequest(req:Request,s:Session,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Workspace not found."},404);
 try{
 if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,outboundAllowed:false}):reply({error:"Workspace not found."},404);}
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
 if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
 let c;try{const raw=await req.text();if(Buffer.byteLength(raw)>64000)return reply({error:"Request too large."},413);c=parseCommand(JSON.parse(raw));}catch{return reply({error:"Invalid command."},400);}
 const r=await s.mutate(w,c);
 if(!r)return reply({error:"Workspace not found."},404);
 if(r.outcome==="invalid")return reply({error:"Invalid profile, review reference, photo date or consent evidence. Check the fields."},400);
 if(r.outcome==="conflict")return reply({error:"Profile changed or event reference already used. Reload before continuing."},409);
 return reply({...r,outboundAllowed:false},201);
 }catch{return reply({error:"Local SEO service unavailable."},503);}
}
