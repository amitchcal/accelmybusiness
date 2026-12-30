import {createHmac,timingSafeEqual} from "node:crypto";
import {reply,sameOrigin} from "../workspaces/http";
import {uuid} from "../approvals/model";
import {parseCommand,type Command,type Mutation,type State} from "./model";
export type Session={kind:"ready";list(w:string):Promise<State|null>;mutate(w:string,c:Command):Promise<Mutation|null>}|{kind:"unauthenticated"|"unconfigured"};
export type CaptureStore={secret(w:string):string|null;capture(w:string,raw:string,signature:string,eventId:string):Promise<Mutation>};
async function body(req:Request,max:number){
 if(Number(req.headers.get("content-length"))>max)return {status:413 as const};
 const r=req.body?.getReader();if(!r)return {status:400 as const};
 let n=0;const chunks:Uint8Array[]=[];
 try{while(true){const {value,done}=await r.read();if(done)break;n+=value.byteLength;if(n>max){await r.cancel();return {status:413 as const};}chunks.push(value);}return {bytes:Buffer.concat(chunks)};}catch{return {status:400 as const};}finally{r.releaseLock();}
}
export function validSignature(raw:Buffer,secret:string,sig:string){
 if(!/^[a-f0-9]{64}$/.test(sig)||Buffer.byteLength(secret)<16||Buffer.byteLength(secret)>128)return false;
 return timingSafeEqual(createHmac("sha256",secret).update(raw).digest(),Buffer.from(sig,"hex"));
}
export async function captureRequest(req:Request,w:string,store:CaptureStore|null){
 if(!store)return reply({error:"Test payment receiver disabled."},503);
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 const sig=req.headers.get("x-razorpay-signature"),eventId=req.headers.get("x-razorpay-event-id");
 if(!uuid.test(w)||!sig||!/^[a-f0-9]{64}$/.test(sig))return reply({error:"Unauthorized."},401);
 const secret=store.secret(w);if(!secret)return reply({error:"Unauthorized."},401);
 if(!eventId||!/^[A-Za-z0-9_:-]{1,128}$/.test(eventId))return reply({error:"Invalid event reference."},400);
 if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return reply({error:"Expected JSON."},415);
 try{const b=await body(req,65536);if("status" in b)return reply({error:"Invalid request."},b.status);
 if(!validSignature(b.bytes,secret,sig))return reply({error:"Unauthorized."},401);
 // Preserve original UTF-8 bytes; reject invalid UTF-8 or NUL rather than reserialize.
 const raw=new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(b.bytes);
 if(raw.includes("\0"))return reply({error:"Invalid request."},400);
 const r=await store.capture(w,raw,sig,eventId);
 if(r.outcome==="unauthorized")return reply({error:"Unauthorized."},401);
 if(r.outcome==="invalid")return reply({error:"Invalid event."},400);
 if(r.outcome==="conflict")return reply({error:"Reconciliation conflict."},409);
 if(!["ok","duplicate","ignored"].includes(r.outcome))return reply({error:"Unavailable."},503);
 return reply({accepted:true,outcome:r.outcome,mode:"test",externalDelivery:false});
 }catch{return reply({error:"Test capture unavailable."},503);}
}
export async function paymentRequest(req:Request,s:Session,w:string){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Workspace not found."},404);
 try{
 if(req.method==="GET"){const r=await s.list(w);return r?reply({...r,externalDelivery:false}):reply({error:"Workspace not found."},404);}
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 if(!sameOrigin(req))return reply({error:"Invalid origin."},403);
 if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")return reply({error:"Expected JSON."},415);
 const b=await body(req,16000);if("status" in b)return reply({error:"Invalid request."},b.status);
 let c;try{c=parseCommand(JSON.parse(b.bytes.toString("utf8")));}catch{return reply({error:"Invalid command."},400);}
 const r=await s.mutate(w,c);if(!r)return reply({error:"Workspace or resource not found."},404);
 if(r.outcome==="invalid")return reply({error:"Invalid test order or attestation."},400);
 if(r.outcome==="conflict")return reply({error:"Order or review conflict."},409);
 if(r.outcome==="blocked")return reply({error:"Consent or rehearsal gate blocked."},422);
 if(r.outcome!=="ok")return reply({error:"Unavailable."},503);
 return reply({...r,externalDelivery:false});
 }catch{return reply({error:"Payment service unavailable."},503);}
}
