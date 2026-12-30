import {captureStore} from "@/lib/payments/server";
import {captureRequest} from "@/lib/payments/http";
export const dynamic="force-dynamic";
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){return captureRequest(req,(await params).id,captureStore());}
