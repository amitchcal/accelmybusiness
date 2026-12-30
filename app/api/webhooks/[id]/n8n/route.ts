import {createClient} from "@supabase/supabase-js";
import {reply} from "@/lib/workspaces/http";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(process.env.N8N_ERROR_RECEIVER_ENABLED!=="true"||!url||!key)return reply({error:"Sandbox error receiver disabled."},503);
 const w=(await params).id,secret=req.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!secret||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(w))return reply({error:"Unauthorized."},401);
 if(req.headers.get("content-type")?.split(";")[0]!=="application/json")return reply({error:"Expected JSON."},415);
 try{
 const reader=req.body?.getReader();if(!reader)return reply({error:"Missing request."},400);
 const chunks:Uint8Array[]=[];let size=0;try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();return reply({error:"Request too large."},413);}chunks.push(value);}}finally{reader.releaseLock();}
 const x=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));
 if(!x||typeof x!=="object"||Object.keys(x).length!==3||typeof x.ref!=="string"||typeof x.workflow!=="string"||typeof x.node!=="string")return reply({error:"Invalid normalized event."},400);
 const c=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data,error}=await c.rpc("workflow_receive_error",{w,secret,ref:x.ref,f:x.workflow,n:x.node});
 if(error)return reply({error:"Receiver unavailable."},503);
 const outcome=data?.outcome;return outcome==="ok"||outcome==="duplicate"?reply({outcome,externalDelivery:false}):reply({error:"Rejected."},outcome==="unauthorized"?401:outcome==="conflict"?409:400);
 }catch{return reply({error:"Invalid request."},400);}
}
