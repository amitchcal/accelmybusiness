import {mcpRequest} from "@/lib/workflow/http";
import {workflowSession} from "@/lib/workflow/server";
export const dynamic="force-dynamic";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){return mcpRequest(req,await workflowSession(),(await params).id);}
