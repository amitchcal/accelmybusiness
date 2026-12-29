import {privacySession} from "@/lib/privacy/server";
import {privacyRequest} from "@/lib/privacy/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return privacyRequest(req,await privacySession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return privacyRequest(req,await privacySession(),(await params).id);}
