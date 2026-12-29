import {createHash,createHmac,randomUUID} from "node:crypto";
import type {Source} from "./model";
export const textHash=(text:string)=>createHash("sha256").update(text,"utf8").digest("hex");
export const newPreviewId=()=>randomUUID();
export function keyFromEnv(env:Record<string,string|undefined>):Buffer|null{const s=env.PII_REVIEW_SIGNING_KEY;return s&&/^[a-fA-F0-9]{64}$/.test(s)?Buffer.from(s,"hex"):null;}
export function previewSignature(key:Buffer,w:string,actor:string,id:string,source:Source,hash:string,count:number){return createHmac("sha256",key).update(["preview",w.toLowerCase(),actor.toLowerCase(),id.toLowerCase(),source,hash,String(count)].join("|")).digest("hex");}
export function reviewSignature(key:Buffer,w:string,actor:string,id:string,hash:string,decision:string){return createHmac("sha256",key).update(["review",w.toLowerCase(),actor.toLowerCase(),id.toLowerCase(),hash,decision].join("|")).digest("hex");}
