import {complianceSession} from "@/lib/compliance/server";
import {complianceRequest} from "@/lib/compliance/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return complianceRequest(req,await complianceSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return complianceRequest(req,await complianceSession(),(await params).id);}
