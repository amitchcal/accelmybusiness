import {seoSession} from "@/lib/seo/server";
import {seoRequest} from "@/lib/seo/http";
export const dynamic="force-dynamic";
export const runtime="nodejs";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return seoRequest(req,await seoSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return seoRequest(req,await seoSession(),(await params).id);}
