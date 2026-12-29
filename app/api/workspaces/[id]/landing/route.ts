import {landingSession} from "@/lib/landing/server";
import {landingRequest} from "@/lib/landing/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return landingRequest(req,await landingSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return landingRequest(req,await landingSession(),(await params).id);}
