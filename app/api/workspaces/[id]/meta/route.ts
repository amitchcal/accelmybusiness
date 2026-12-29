import {metaSession} from "@/lib/meta/server";
import {metaRequest} from "@/lib/meta/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return metaRequest(req,await metaSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return metaRequest(req,await metaSession(),(await params).id);}
