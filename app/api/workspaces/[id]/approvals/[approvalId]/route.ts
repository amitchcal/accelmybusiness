import {approvalSession} from "@/lib/approvals/server";
import {approvalRequest} from "@/lib/approvals/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string;approvalId:string}>};
export async function PATCH(req:Request,{params}:Context){const p=await params;return approvalRequest(req,await approvalSession(),p.id,p.approvalId);}
