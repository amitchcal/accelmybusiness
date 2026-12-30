import {gbpSession} from "@/lib/gbp/server";
import {gbpRequest} from "@/lib/gbp/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return gbpRequest(req,await gbpSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return gbpRequest(req,await gbpSession(),(await params).id);}
