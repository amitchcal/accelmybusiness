import {createHmac,timingSafeEqual,createHash} from "node:crypto";
import type {Report} from "./engine";
export const keyFromEnv=(env:NodeJS.ProcessEnv)=>/^[a-f0-9]{64}$/i.test(env.SEO_REVIEW_SIGNING_KEY??"")?Buffer.from(env.SEO_REVIEW_SIGNING_KEY!,"hex"):null;
const digest=(r:unknown)=>createHash("sha256").update(JSON.stringify(r)).digest("hex");
export type Receipt={hash:string;expiresAt:number;signature:string};
const signature=(k:Buffer,w:string,hash:string,exp:number)=>createHmac("sha256",k).update(JSON.stringify(["seo-review-v1",w,hash,exp])).digest("hex");
export function seal(k:Buffer,w:string,r:Report,now=Date.now()):Receipt{
 const hash=digest(r),expiresAt=now+30*60*1000;return {hash,expiresAt,signature:signature(k,w,hash,expiresAt)};
}
export function verify(k:Buffer,w:string,r:unknown,receipt:unknown,now=Date.now()){
 if(!receipt||typeof receipt!=="object"||Array.isArray(receipt))return false;
 const q=receipt as Receipt;
 if(typeof q.hash!=="string"||typeof q.signature!=="string"||!(/^[a-f0-9]{64}$/.test(q.hash)&&/^[a-f0-9]{64}$/.test(q.signature))||!Number.isSafeInteger(q.expiresAt)||q.expiresAt<now||q.expiresAt>now+30*60*1000||q.hash!==digest(r))return false;
 return timingSafeEqual(Buffer.from(q.signature,"hex"),Buffer.from(signature(k,w,q.hash,q.expiresAt),"hex"));
}
