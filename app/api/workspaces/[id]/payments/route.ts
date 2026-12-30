import {paymentSession} from "@/lib/payments/server";
import {paymentRequest} from "@/lib/payments/http";
export const dynamic="force-dynamic";
type Context={params:Promise<{id:string}>};
export async function GET(req:Request,{params}:Context){return paymentRequest(req,await paymentSession(),(await params).id);}
export async function POST(req:Request,{params}:Context){return paymentRequest(req,await paymentSession(),(await params).id);}
