import {researchSession} from "@/lib/research/server";
import {researchRequest} from "@/lib/research/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return researchRequest(req,await researchSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return researchRequest(req,await researchSession(),(await params).id);}
