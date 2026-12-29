import {stackSession} from "@/lib/stack/server";
import {stackRequest} from "@/lib/stack/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return stackRequest(req,await stackSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return stackRequest(req,await stackSession(),(await params).id);}
