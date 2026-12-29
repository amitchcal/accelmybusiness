import {pathSession} from "@/lib/path/server";
import {pathRequest} from "@/lib/path/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return pathRequest(req,await pathSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return pathRequest(req,await pathSession(),(await params).id);}
