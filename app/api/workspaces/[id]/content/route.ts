import {contentSession} from "@/lib/content/server";
import {contentRequest} from "@/lib/content/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return contentRequest(req,await contentSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return contentRequest(req,await contentSession(),(await params).id);}
