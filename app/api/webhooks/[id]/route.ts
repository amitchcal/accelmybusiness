import {webhookStore} from "@/lib/crm/server";
import {webhookRequest} from "@/lib/crm/http";
export const dynamic="force-dynamic";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){return webhookRequest(req,(await params).id,webhookStore());}
