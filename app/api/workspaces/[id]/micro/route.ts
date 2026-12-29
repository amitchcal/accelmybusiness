import {microSession} from "@/lib/micro/server";
import {microRequest} from "@/lib/micro/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return microRequest(req,await microSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return microRequest(req,await microSession(),(await params).id);}
