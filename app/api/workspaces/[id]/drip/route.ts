import {dripSession} from "@/lib/drip/server";
import {dripRequest} from "@/lib/drip/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return dripRequest(req,await dripSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return dripRequest(req,await dripSession(),(await params).id);}
