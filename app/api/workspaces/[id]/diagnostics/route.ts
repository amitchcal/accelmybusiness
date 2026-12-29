import {diagnosticsSession} from "@/lib/diagnostics/server";
import {diagnosticsRequest} from "@/lib/diagnostics/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return diagnosticsRequest(req,await diagnosticsSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return diagnosticsRequest(req,await diagnosticsSession(),(await params).id);}
