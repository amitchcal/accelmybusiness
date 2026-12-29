import {approvalSession} from "@/lib/approvals/server";
import {approvalRequest} from "@/lib/approvals/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return approvalRequest(req,await approvalSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return approvalRequest(req,await approvalSession(),(await params).id);}
