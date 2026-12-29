import {googleSession} from "@/lib/google-ads/server";
import {googleRequest} from "@/lib/google-ads/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return googleRequest(req,await googleSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return googleRequest(req,await googleSession(),(await params).id);}
