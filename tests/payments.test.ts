import {describe,it,expect} from "vitest";
import {createHmac} from "node:crypto";
import {captureRequest,paymentRequest,validSignature,type CaptureStore,type Session} from "../lib/payments/http";
import {taxPreview,rupeesToPaise,parseCommand} from "../lib/payments/model";
const id="20000000-0000-0000-0000-000000000001",url="http://localhost/api/webhooks/"+id+"/razorpay",secret="test-webhook-fixture-1234567890";
const raw='{"event": "payment.captured"}',sign=(s:string)=>createHmac("sha256",secret).update(s).digest("hex");
const post=(body=raw,sig=sign(body),origin="http://localhost")=>new Request(url,{method:"POST",headers:{"Content-Type":"application/json","X-Razorpay-Signature":sig,"X-Razorpay-Event-Id":"event-demo",Origin:origin},body});
describe("test payment HTTP and money",()=>{
 it("verifies original bytes and rejects reserialized changed body",()=>{expect(validSignature(Buffer.from(raw),secret,sign(raw))).toBe(true);expect(validSignature(Buffer.from(JSON.stringify(JSON.parse(raw))),secret,sign(raw))).toBe(false);});
 it("fails closed without configured store, rejects mismatched signature before persistence",async()=>{
  const store:CaptureStore={secret:()=>secret,capture:async()=>{throw Error("must not call");}};
  expect((await captureRequest(post(),id,null)).status).toBe(503);expect((await captureRequest(post(raw,"0".repeat(64)),id,store)).status).toBe(401);
 });
 it("passes raw signed bytes unchanged and bounds request size",async()=>{
  const store:CaptureStore={secret:()=>secret,capture:async(w,r,s,event)=>{expect(w).toBe(id);expect(r).toBe(raw);expect(s).toBe(sign(raw));expect(event).toBe("event-demo");return {outcome:"ok"};}};
  const r=await captureRequest(post(),id,store);expect(await r.json()).toEqual({accepted:true,outcome:"ok",mode:"test",externalDelivery:false});expect((await captureRequest(post("x".repeat(65537)),id,store)).status).toBe(413);
 });
 it("uses integer paise and conservative rounding",()=>{expect(rupeesToPaise("100.01")).toBe(10001);expect(rupeesToPaise("100.001")).toBeNull();expect(taxPreview(10001,1800)).toEqual({net:10001,gst:1800,total:11801});expect(taxPreview(3,1800)).toEqual({net:3,gst:1,total:4});});
 it("rejects forged checkout status command and cross-origin mutations",async()=>{expect(()=>parseCommand({operation:"paid",id})).toThrow();const s:Session={kind:"ready",list:async()=>null,mutate:async()=>({outcome:"ok"})};expect((await paymentRequest(post("{}","0".repeat(64),"https://evil.test"),s,id)).status).toBe(403);});
});
