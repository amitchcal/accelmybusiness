import {approvalSession} from "@/lib/approvals/server";
import {approvalRequest} from "@/lib/approvals/http";
export const dynamic="force-dynamic";
export async function GET(req:Request){return approvalRequest(req,await approvalSession());}
