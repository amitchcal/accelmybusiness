import {resolve4} from "node:dns/promises";
import {request} from "node:https";
import {isIP} from "node:net";
import {publicUrl,type Evidence} from "./model";
import {robotDecision} from "./robots";
export const BOT="AccelMyBusinessAudit";
export function publicIPv4(ip:string){
 if(isIP(ip)!==4)return false;
 const [a,b,c]=ip.split(".").map(Number);
 return !(a===0||a===10||a===127||a>=224||a===100&&b>=64&&b<=127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&(b===168||b===0||b===88&&c===99)||a===198&&(b===18||b===19||b===51&&c===100)||a===203&&b===0&&c===113);
}
export function allowedHosts(raw:string|undefined,w:string):string[]{
 try{
   const x=JSON.parse(raw??"{}");if(!x||typeof x!=="object"||!Object.hasOwn(x,w)||!Array.isArray(x[w]))return [];
   return x[w].filter((v:unknown)=>typeof v==="string"&&v===v.toLowerCase()&&publicUrl("https://"+v).hostname===v).slice(0,20);
 }catch{return [];}
}
export type Fetched={status:number|null;text:string|null;xRobots:string|null};
export type Fetcher=(url:URL,maxBytes:number,kind:"html"|"robots")=>Promise<Fetched>;
const unknown=():Fetched=>({status:null,text:null,xRobots:null});
export const fetchPublic:Fetcher=async(url,maxBytes,kind)=>{
 // DNS only, no system /etc/hosts lookup. IPv6 intentionally unsupported; pin the exact checked IP.
 const u=publicUrl(url.href);
 let timer:ReturnType<typeof setTimeout>|undefined;
 let addresses:string[];
 try{addresses=await Promise.race([resolve4(u.hostname),new Promise<string[]>((_,reject)=>{timer=setTimeout(()=>reject(Error("DNS timeout")),3000);})]);}catch{return unknown();}finally{clearTimeout(timer);}
 if(!addresses.length||addresses.some(ip=>!publicIPv4(ip)))return unknown();
 return new Promise(resolve=>{
   let finished=false;let timeout:ReturnType<typeof setTimeout>;
   const finish=(v:Fetched)=>{if(!finished){finished=true;clearTimeout(timeout);resolve(v);}};
   const req=request({protocol:"https:",hostname:addresses[0],port:443,path:u.pathname,method:"GET",servername:u.hostname,rejectUnauthorized:true,headers:{Host:u.hostname,"User-Agent":BOT+"/1.0","Accept":kind==="html"?"text/html,application/xhtml+xml":"text/plain","Accept-Encoding":"identity"},agent:false},res=>{
     const status=res.statusCode??null;const type=(res.headers["content-type"]??"").toLowerCase();const encoding=res.headers["content-encoding"];
     // Do not follow redirects or parse compressed/non-HTML payloads.
     if(status!==200||encoding&&encoding!=="identity"||kind==="html"&&!/^text\/html\b|^application\/xhtml\+xml\b/.test(type)||kind==="robots"&&!/^text\/plain\b/.test(type)){finish({status,text:null,xRobots:null});res.destroy();return;}
     const declared=Number(res.headers["content-length"]);if(Number.isFinite(declared)&&declared>maxBytes){finish({status,text:null,xRobots:null});res.destroy();return;}
     const chunks:Buffer[]=[];let bytes=0;res.on("data",(c:Buffer)=>{bytes+=c.length;if(bytes>maxBytes){finish({status,text:null,xRobots:null});res.destroy();}else chunks.push(c);});
     res.on("end",()=>{const text=Buffer.concat(chunks).toString("utf8");const x=res.headers["x-robots-tag"];finish({status,text:text.includes("\ufffd")?null:text,xRobots:typeof x==="string"&&x.length<=2000?x:x===undefined?"":null});});
     res.on("error",()=>finish(unknown()));res.on("aborted",()=>finish(unknown()));
   });
   timeout=setTimeout(()=>{finish(unknown());req.destroy();},6000);
   req.on("error",()=>finish(unknown()));req.end();
 });
};
export async function crawlEvidence(url:string,hosts:string[],fetcher:Fetcher=fetchPublic):Promise<Evidence>{
 const u=publicUrl(url);if(!hosts.includes(u.hostname))throw Error("This workspace has no authorized crawler target for that host.");
 const r=await fetcher(new URL("/robots.txt",u),100000,"robots");
 const e:Evidence={status:null,html:null,robotsStatus:r.status,robots:r.text,xRobots:null};
 // No crawling if unknown or blocked. A 404/410 robots response is permitted.
 if(robotDecision(r.status,r.text,BOT,u.pathname)!=="allowed")return e;
 const h=await fetcher(u,500000,"html");return {...e,status:h.status,html:h.text,xRobots:h.xRobots};
}
