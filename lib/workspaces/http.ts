export type WorkspaceRole = "owner"|"admin"|"manager"|"editor"|"client_viewer";
export type Workspace = { id:string; agency_id:string; name:string; role:WorkspaceRole };
export interface WorkspaceStore {
 list():Promise<Workspace[]>;
 read(id:string):Promise<Workspace[]>;
 rename(id:string,name:string):Promise<Workspace[]>;
}
export type Session = { kind:"ready"; store:WorkspaceStore } | {kind:"unauthenticated"|"unconfigured"};
export const reply = (body:unknown,status=200) => Response.json(body,{status,headers:{"Cache-Control":"no-store, private","Vary":"Cookie"}});
export function sameOrigin(req:Request) { return req.headers.get("origin")===new URL(req.url).origin; }
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function workspaceRequest(req:Request,session:Session,id?:string) {
 if(session.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(session.kind==="unauthenticated")return reply({error:"Sign in required."},401);
 if(session.kind!=="ready")return reply({error:"Workspace service unavailable."},503);
 if(id!==undefined&&!uuid.test(id))return reply({error:"Workspace not found."},404);
 try {
   if(req.method==="GET"){
     if(id===undefined)return reply({workspaces:await session.store.list()});
     const rows=await session.store.read(id);
     return rows.length===1?reply({workspace:rows[0]}):reply({error:"Workspace not found."},404);
   }
   if(req.method==="PATCH"&&id!==undefined){
     if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
     if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
     let body:unknown;
     try { body=await req.json(); } catch { return reply({error:"Invalid request."},400); }
     if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).length!==1||!("name" in body)||typeof body.name!=="string"||body.name.trim().length<1||body.name.trim().length>100)return reply({error:"Enter a workspace name of 1–100 characters."},400);
     const rows=await session.store.rename(id,body.name.trim());
     return rows.length===1?reply({workspace:rows[0]}):reply({error:"Workspace not found."},404);
   }
   return reply({error:"Method not allowed."},405);
 } catch { return reply({error:"Workspace service unavailable."},503); }
}
