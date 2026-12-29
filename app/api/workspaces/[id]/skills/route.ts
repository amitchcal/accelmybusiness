import {skillSession} from "@/lib/skills/server";
import {skillRequest} from "@/lib/skills/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return skillRequest(req,await skillSession(),(await params).id,process.env);}
export async function POST(req:Request,{params}:Context){return skillRequest(req,await skillSession(),(await params).id,process.env);}
