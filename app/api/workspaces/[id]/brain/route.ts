import {brainSession} from "@/lib/brain/server";
import {brainRequest} from "@/lib/brain/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return brainRequest(req,await brainSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return brainRequest(req,await brainSession(),(await params).id);}
