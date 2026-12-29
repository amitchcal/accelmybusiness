import {createHmac,createHash,timingSafeEqual} from "node:crypto";
import type {Report} from "./engine";
export type Receipt={hash:string;expiresAt:number;signature:string};
export const keyFromEnv=(e:NodeJS.ProcessEnv)=>/^[a-f0-9]{64}$/i.test(e.GEO_REVIEW_SIGNING_KEY??"")?Buffer.from(e.GEO_REVIEW_SIGNING_KEY!,"hex"):null;
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const sign=(key:Buffer,w:string,hash:string,exp:number)=>createHmac("sha256",key).update(JSON.stringify(["geo-review-v1",w,hash,exp])).digest("hex");
export function seal(key:Buffer,w:string,r:Report,now=Date.now()):Receipt{
 const hash=digest(r),expiresAt=now+30*60*1000;return {hash,expiresAt,signature:sign(key,w,hash,expiresAt)};
}
export function verify(key:Buffer,w:string,r:unknown,v:unknown,now=Date.now()){
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const q=v as Receipt;
 if(typeof q.hash!=="string"||typeof q.signature!=="string"||!(/^[a-f0-9]{64}$/.test(q.hash)&&/^[a-f0-9]{64}$/.test(q.signature))||!Number.isSafeInteger(q.expiresAt)||q.expiresAt<now||q.expiresAt>now+30*60*1000||q.hash!==digest(r))return false;
 return timingSafeEqual(Buffer.from(q.signature,"hex"),Buffer.from(sign(key,w,q.hash,q.expiresAt),"hex"));
}
