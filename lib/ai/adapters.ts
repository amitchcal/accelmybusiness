import "server-only";
import type { ModelAdapter, Provider } from "./router";

type Env=Record<string,string|undefined>;
type Transport=typeof fetch;
type Input=Parameters<ModelAdapter["generate"]>[0];
type Obj=Record<string,unknown>;
const MAX_INPUT_BYTES=128_000;
const MAX_RESPONSE_BYTES=1_000_000;
const MAX_OUTPUT_TOKENS=4096;
const TIMEOUT_MS=45_000;
const keyNames:Record<Provider,string>={openai:"OPENAI_API_KEY",anthropic:"ANTHROPIC_API_KEY",gemini:"GEMINI_API_KEY"};
const providers:Provider[]=["openai","anthropic","gemini"];
const obj=(x:unknown):Obj=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Obj:{};
const arr=(x:unknown):unknown[]=>Array.isArray(x)?x:[];
const text=(x:unknown):string=>typeof x==="string"?x:"";
export type ProviderFailure="invalid_input"|"unavailable"|"rate_limited"|"rejected"|"timeout"|"invalid_response"|"incomplete";
export class ModelProviderError extends Error{
 constructor(public readonly provider:Provider,public readonly code:ProviderFailure){
   super("Model provider request failed: "+code);this.name="ModelProviderError";
 }
}
function fail(p:Provider,c:ProviderFailure):never{throw new ModelProviderError(p,c);}
function validate(p:Provider,input:Input){
 // Model identifiers are explicitly configured and cannot redirect a request or select a URL.
 if(!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(input.model)||!input.system.trim()||!input.prompt.trim()||
  Buffer.byteLength(input.system,"utf8")+Buffer.byteLength(input.prompt,"utf8")>MAX_INPUT_BYTES)fail(p,"invalid_input");
}
function request(p:Provider,k:string,input:Input):{url:string;headers:Record<string,string>;body:Obj}{
 const {model,system,prompt}=input;
 const headers={"Content-Type":"application/json",Accept:"application/json"};
 switch(p){
  case "openai":return {url:"https://api.openai.com/v1/responses",headers:{...headers,Authorization:"Bearer "+k},body:{model,instructions:system,input:prompt,store:false,max_output_tokens:MAX_OUTPUT_TOKENS}};
  case "anthropic":return {url:"https://api.anthropic.com/v1/messages",headers:{...headers,"x-api-key":k,"anthropic-version":"2026-10-21"},body:{model,system,messages:[{role:"user",content:prompt}],max_tokens:MAX_OUTPUT_TOKENS}};
  case "gemini":return {url:"https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",headers:{...headers,"x-goog-api-key":k},body:{systemInstruction:{parts:[{text:system}]},contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{candidateCount:1,maxOutputTokens:MAX_OUTPUT_TOKENS}}};
 }
}
async function readJson(p:Provider,response:Response):Promise<unknown>{
 if(!response.body)fail(p,"invalid_response");
 const len=response.headers.get("content-length");
 if(len!==null&&(!/^\d+$/.test(len)||Number(len)>MAX_RESPONSE_BYTES)){await response.body.cancel();fail(p,"invalid_response");}
 const reader=response.body.getReader();const chunks:Uint8Array[]=[];let size=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_RESPONSE_BYTES){await reader.cancel();fail(p,"invalid_response");}chunks.push(value);}
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));
 }finally{reader.releaseLock();}
}
function extract(p:Provider,raw:unknown):string{
 const r=obj(raw);let pieces:string[]=[];
 if(p==="openai"){
  if(r.status!=="completed")fail(p,"incomplete");
  const outputs=arr(r.output).map(obj);
  for(const o of outputs){
   if(o.type==="reasoning")continue;
   if(o.type!=="message"||o.role!=="assistant"||o.status!=="completed")fail(p,"invalid_response");
   for(const c of arr(o.content).map(obj)){if(c.type!=="output_text"||typeof c.text!=="string")fail(p,"rejected");pieces.push(c.text);}
  }
 }else if(p==="anthropic"){
  if(r.stop_reason!=="end_turn"&&r.stop_reason!=="stop_sequence")fail(p,"incomplete");
  if(r.role!=="assistant"||r.type!=="message")fail(p,"invalid_response");
  for(const c of arr(r.content).map(obj)){
   if(c.type==="thinking"||c.type==="redacted_thinking")continue;
   if(c.type!=="text"||typeof c.text!=="string")fail(p,"rejected");pieces.push(c.text);
  }
 }else{
  if(obj(r.promptFeedback).blockReason)fail(p,"rejected");
  const cs=arr(r.candidates);if(cs.length!==1)fail(p,"invalid_response");
  const c=obj(cs[0]);if(c.finishReason!=="STOP")fail(p,"incomplete");
  const content=obj(c.content);if(content.role!=="model")fail(p,"invalid_response");
  for(const part of arr(content.parts).map(obj)){
   if(part.thought===true)continue;
   if(typeof part.text!=="string"||Object.keys(part).some(k=>!["text","thought","thoughtSignature"].includes(k)))fail(p,"rejected");
   pieces.push(text(part.text));
  }
 }
 const result=pieces.join("\n").trim();if(!result)fail(p,"invalid_response");return result;
}
function adapter(p:Provider,k:string,transport:Transport):ModelAdapter{
 return {async generate(input){
  validate(p,input);const req=request(p,k,input);
  const signal=AbortSignal.timeout(TIMEOUT_MS);
  try{
   const response=await transport(req.url,{method:"POST",headers:req.headers,body:JSON.stringify(req.body),redirect:"error",cache:"no-store",signal});
   if(!response.ok){await response.body?.cancel();fail(p,response.status===429?"rate_limited":response.status>=500?"unavailable":"rejected");}
   let raw:unknown;
   try{raw=await readJson(p,response);}catch(e){if(e instanceof ModelProviderError)throw e;if(signal.aborted)fail(p,"timeout");fail(p,"invalid_response");}
   return extract(p,raw);
  }catch(e){
   // Never forward provider error response, request body, credentials, or URL to a caller.
   if(e instanceof ModelProviderError)throw e;
   fail(p,signal.aborted?"timeout":"unavailable");
  }
 }};
}
/** Server callers only. Import through lib/ai/server.ts; no client routes invoke it. */
export function configuredAdapters(env:Env,transport:Transport=fetch):Partial<Record<Provider,ModelAdapter>>{
 if(env.AI_EXTERNAL_INFERENCE_ENABLED!=="true")return {};
 const result:Partial<Record<Provider,ModelAdapter>>={};
 for(const p of providers){const key=env[keyNames[p]]?.trim();if(key&&key.length<=4096&&!/[\r\n]/.test(key))result[p]=adapter(p,key,transport);}
 return result;
}
