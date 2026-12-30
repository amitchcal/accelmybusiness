import {workflowRequest} from "@/lib/workflow/http";
import {workflowSession} from "@/lib/workflow/server";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return workflowRequest(req,await workflowSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return workflowRequest(req,await workflowSession(),(await params).id,process.env.N8N_VAULT_KEY??"");}
