import { workspaceSession } from "@/lib/supabase/server";
import { workspaceRequest } from "@/lib/workspaces/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return workspaceRequest(req,await workspaceSession(),(await params).id);}
export async function PATCH(req:Request,{params}:Context){return workspaceRequest(req,await workspaceSession(),(await params).id);}
