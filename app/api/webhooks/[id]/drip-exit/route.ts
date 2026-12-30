import {exitStore} from "@/lib/drip/server";
import {exitRequest} from "@/lib/drip/http";
export const dynamic="force-dynamic";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){return exitRequest(req,(await params).id,exitStore());}
