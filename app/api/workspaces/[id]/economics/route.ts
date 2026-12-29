import { economicsSession } from "@/lib/economics/server";
import { economicsRequest } from "@/lib/economics/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return economicsRequest(req,await economicsSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return economicsRequest(req,await economicsSession(),(await params).id);}
