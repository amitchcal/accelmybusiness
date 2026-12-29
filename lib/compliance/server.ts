import "server-only";
import {supabaseServer} from "../supabase/server";
import type {Session} from "./http";
import type {State,Mutation,Gate} from "./model";
export async function complianceSession():Promise<Session>{try{
 const client=await supabaseServer();if(!client)return {kind:"unconfigured"};const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
 const call=async<T>(name:string,args:Record<string,unknown>):Promise<T|null>=>{const {data,error}=await client.rpc(name,args);if(error)throw Error("Compliance request failed");return data as T|null;};
 return {kind:"ready",list:w=>call<State>("list_compliance_audits",{w}),create:(w,x)=>call<Mutation>("create_compliance_audit",{w,x}),review:(w,id,h,d)=>call<Mutation>("review_compliance_audit",{w,audit_id:id,expected_hash:h,decision:d,acknowledged:true}),gate:(w,id,h)=>call<Gate>("check_compliance_gate",{w,audit_id:id,expected_hash:h})};
}catch{return {kind:"unconfigured"};}}
