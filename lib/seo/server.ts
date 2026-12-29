import "server-only";
import {supabaseServer} from "../supabase/server";
import {keyFromEnv} from "./sign";
import {allowedHosts,crawlEvidence} from "./crawl";
import type {Session} from "./http";
import type {Access} from "./model";
// Process-local guard against overlapping crawls. A shared rate limiter is required for scale-out.
const recent=new Map<string,number>();let active=0;
async function limitedCrawl(w:string,url:string,hosts:string[]){
 const now=Date.now();for(const [id,at] of recent)if(now-at>=30000)recent.delete(id);
 if(active>=4||recent.has(w)||recent.size>=500)throw Error("Crawler busy.");
 recent.set(w,now);active++;
 try{return await crawlEvidence(url,hosts);}finally{active--;}
}
export async function seoSession():Promise<Session>{
 try{
   const client=await supabaseServer();if(!client)return {kind:"unconfigured"};
   const {data,error}=await client.auth.getUser();if(error||!data.user)return {kind:"unauthenticated"};
   let workspaceIdForCrawl:string|null=null;
   return {kind:"ready",key:keyFromEnv(process.env),access:async(w,review)=>{
     const {data,error}=await client.rpc("seo_workspace_access",{w,review});if(error)throw Error("SEO workspace lookup failed.");if(data&&!review)workspaceIdForCrawl=w;return data as Access|null;
   },hosts:w=>allowedHosts(process.env.SEO_CRAWL_TARGETS,w),crawl:(url,hosts)=>{if(!workspaceIdForCrawl)throw Error("Crawler access required.");return limitedCrawl(workspaceIdForCrawl,url,hosts);}};
 }catch{return {kind:"unconfigured"};}
}
