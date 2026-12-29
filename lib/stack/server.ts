import "server-only";
import {supabaseServer} from "../supabase/server";
import type {StackSession} from "./http";
import type {StackState,StackMutation} from "./model";
export async function stackSession():Promise<StackSession>{
 try{const client=await supabaseServer();if(!client)return {kind:"unconfigured"};const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
 const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw new Error("Offer request failed");return data as T|null;};
 return {kind:"ready",list:w=>call<StackState>("list_stack_offers",{w}),create:(w,x)=>call<StackMutation>("create_stack_offer",{w,x,privacy_reviewed:true}),review:(w,id,hash,decision,checks)=>call<StackMutation>("review_stack_offer",{w,offer_id:id,expected_hash:hash,decision,checks})};
 }catch{return {kind:"unconfigured"};}
}
