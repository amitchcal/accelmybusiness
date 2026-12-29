import {geoSession} from "@/lib/geo/server";
import {geoRequest} from "@/lib/geo/http";
export const dynamic="force-dynamic";
export const runtime="nodejs";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return geoRequest(req,await geoSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return geoRequest(req,await geoSession(),(await params).id);}
