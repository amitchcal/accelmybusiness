import {reply,sameOrigin} from "../workspaces/http";
import {sealVault} from "./crypto";
export type Session={kind:"ready";rpc:(name:string,args:Record<string,unknown>)=>Promise<unknown>}|{kind:"unconfigured"|"unauthenticated"};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function readJson(req:Request){
 if(!sameOrigin(req)||req.headers.get("content-type")?.split(";")[0]!=="application/json")throw Error("Invalid origin or content type");
 const r=req.body?.getReader();if(!r)throw Error("Missing body");let size=0;const chunks:Uint8Array[]=[];
 try{while(true){const {done,value}=await r.read();if(done)break;size+=value.length;if(size>160000){await r.cancel();throw Error("Body too large");}chunks.push(value);}return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));}finally{r.releaseLock();}
}
function gate(s:Session,w:string){return s.kind==="unconfigured"?reply({error:"Workspace service is not configured."},503):s.kind==="unauthenticated"?reply({error:"Sign in required."},401):!uuid.test(w)?reply({error:"Workspace not found."},404):null;}
export async function workflowRequest(req:Request,s:Session,w:string,master=""){
 const denied=gate(s,w);if(denied)return denied;if(s.kind!=="ready")return reply({error:"Unavailable."},503);
 try{
 if(req.method==="GET"){const d=await s.rpc("workflow_dashboard",{w});return d?reply(d):reply({error:"Workspace not found."},404);}
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 if(!sameOrigin(req))return reply({error:"Invalid origin."},403);
 let x;try{x=await readJson(req);if(!x||typeof x!=="object"||Array.isArray(x))throw Error();}catch{return reply({error:"Invalid JSON command."},400);}
 let name:string,args:Record<string,unknown>;
 switch(x.operation){
 case "vault":if(!master)return reply({error:"Vault encryption key not configured."},503);if(typeof x.url!=="string"||typeof x.key!=="string"||x.url.length>1000)return reply({error:"Invalid vault input."},400);try{args={w,e:sealVault(w,x.url,x.key,master)};}catch{return reply({error:"Invalid vault input."},400);}name="workflow_save_vault";break;
 case "simulate":name="workflow_simulate";args={w,k:x.requestKey,f:x.workflow,n:x.node??null};break;
 case "set":name="citation_save_set";args={w,b:x.brand,c:x.competitors,p:x.prompts};break;
 case "observation":name="citation_record";args={w,m:x.month,f:x.platform,x:x.results};break;
 case "report":name="report_generate";args={w,k:x.requestKey,f:x.kind,d:x.period,x:x.inputs};break;
 default:return reply({error:"Unsupported operation."},400);
 }
 const value=await s.rpc(name,args) as {outcome?:string}|null;if(!value)return reply({error:"Workspace not found or action not allowed."},404);
 return value.outcome==="ok"?reply(value):reply({error:value.outcome==="conflict"?"Existing immutable record conflicts.":"Invalid input."},value.outcome==="conflict"?409:400);
 }catch{return reply({error:"Workspace request unavailable."},503);}
}
export async function mcpRequest(req:Request,s:Session,w:string){
 const denied=gate(s,w);if(denied)return denied;if(s.kind!=="ready")return reply({error:"Unavailable."},503);
 if(req.method!=="POST")return reply({error:"Method not allowed."},405);
 let x;try{x=await readJson(req);}catch{return reply({error:"Invalid JSON request."},400);}
 if(!x||x.jsonrpc!=="2.0"||!(typeof x.id==="string"||typeof x.id==="number"))return reply({error:"Invalid JSON-RPC request."},400);
 const result=(r:unknown)=>reply({jsonrpc:"2.0",id:x.id,result:r});
 const error=(code:number,message:string)=>reply({jsonrpc:"2.0",id:x.id,error:{code,message}});
 try{
 const summary=await s.rpc("workflow_summary",{w});if(!summary)return reply({error:"Workspace not found."},404);
 if(x.method==="initialize")return result({protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"accelmybusiness-read-only-sandbox",version:"0.1.0"}});
 if(x.method==="tools/list")return result({tools:[{name:"business_summary",description:"Aggregate sandbox metrics, no personal data or writes",inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:true}}]});
 if(x.method==="tools/call"&&x.params?.name==="business_summary"&&(!x.params.arguments||Object.keys(x.params.arguments).length===0))return result({content:[{type:"text",text:JSON.stringify(summary)}]});
 return error(-32601,"Read-only method or tool unavailable.");
 }catch{return reply({error:"Workspace unavailable."},503);}
}
