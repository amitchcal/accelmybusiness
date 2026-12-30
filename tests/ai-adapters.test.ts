import {describe,it,expect,vi,afterEach} from "vitest";
import {createHash} from "node:crypto";
vi.mock("server-only",()=>({}));
import {generateReviewedDraft} from "../lib/ai/server";
import {configuredAdapters,ModelProviderError} from "../lib/ai/adapters";
import {runModel,GROUNDING_RULES,type Provider} from "../lib/ai/router";
const env={AI_EXTERNAL_INFERENCE_ENABLED:"true",OPENAI_API_KEY:"fake-openai",ANTHROPIC_API_KEY:"fake-anthropic",GEMINI_API_KEY:"fake-gemini",AI_TIER_2_PROVIDER:"openai",AI_TIER_2_MODEL:"demo-model"};
const input={model:"demo-model",system:"System grounding",prompt:"Fictional customer prompt"};
const openai={status:"completed",output:[{type:"message",role:"assistant",status:"completed",content:[{type:"output_text",text:"Draft"}]}]};
const anthropic={type:"message",role:"assistant",stop_reason:"end_turn",content:[{type:"text",text:"Draft"}]};
const gemini={candidates:[{finishReason:"STOP",content:{role:"model",parts:[{text:"Draft"}]}}]};
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
const fake=(data:unknown,status=200)=>vi.fn<typeof fetch>(async()=>Response.json(data,{status}));
describe("credential-independent AI provider adapters",()=>{
 it("defaults disabled even with credentials, and excludes absent or malformed credentials",()=>{
  const transport=fake(openai);expect(configuredAdapters({...env,AI_EXTERNAL_INFERENCE_ENABLED:"false"},transport)).toEqual({});
  expect(Object.keys(configuredAdapters({AI_EXTERNAL_INFERENCE_ENABLED:"true",GEMINI_API_KEY:"abc",ANTHROPIC_API_KEY:"a\nb"},transport))).toEqual(["gemini"]);expect(transport).not.toHaveBeenCalled();
 });
 it.each([
  ["openai",openai,"https://api.openai.com/v1/responses","Authorization","Bearer fake-openai"],
  ["anthropic",anthropic,"https://api.anthropic.com/v1/messages","x-api-key","fake-anthropic"],
  ["gemini",gemini,"https://generativelanguage.googleapis.com/v1beta/models/demo-model:generateContent","x-goog-api-key","fake-gemini"]
 ] as const)("sends %s text-only request with fixed HTTPS endpoint, bounded output and no redirect",async(p,result,url,header,key)=>{
  const transport=fake(result);expect(await configuredAdapters(env,transport)[p]!.generate(input)).toBe("Draft");
  expect(transport).toHaveBeenCalledTimes(1);const [target,options]=transport.mock.calls[0];expect(target).toBe(url);
  expect(options).toMatchObject({method:"POST",redirect:"error",cache:"no-store",headers:{[header]:key}});
  const body=JSON.parse(String(options?.body));expect(JSON.stringify(body)).toContain(input.system);expect(JSON.stringify(body)).toContain(input.prompt);expect(JSON.stringify(body)).not.toContain(key);expect(body.tools).toBeUndefined();
  if(p==="openai")expect(body).toMatchObject({store:false,max_output_tokens:4096,instructions:input.system});
  if(p==="anthropic")expect(body).toMatchObject({max_tokens:4096});
  if(p==="gemini")expect(body.generationConfig).toMatchObject({maxOutputTokens:4096,candidateCount:1});
 });
 it("routes only to selected provider and returns a human-review draft",async()=>{
  const transport=fake(openai),adapters=configuredAdapters(env,transport);
  const r=await runModel({tier:"TIER_2_WORKHORSE",prompt:{text:input.prompt,reviewedForExternalInference:true},env,adapters});
  expect(r).toMatchObject({text:"Draft",route:{provider:"openai",model:"demo-model"},requiresHumanApproval:true});
  expect(JSON.parse(String(transport.mock.calls[0][1]?.body)).instructions).toBe(GROUNDING_RULES);
  expect(transport).toHaveBeenCalledTimes(1);
 });
 it.each([["openai",{...openai,status:"incomplete"}],["anthropic",{...anthropic,stop_reason:"max_tokens"}],["gemini",{candidates:[{finishReason:"SAFETY"}]}]] as const)("rejects incomplete or safety-blocked %s output",async(p,result)=>{
  await expect(configuredAdapters(env,fake(result))[p]!.generate(input)).rejects.toMatchObject({code:"incomplete"});
 });
 it("does not return refusal, tool calls or blank output as successful drafts",async()=>{
  for(const result of [{...openai,output:[{type:"function_call"}]},{...openai,output:[{type:"message",role:"assistant",status:"completed",content:[{type:"refusal",refusal:"no"}]}]},{...openai,output:[]}]){
   await expect(configuredAdapters(env,fake(result)).openai!.generate(input)).rejects.toBeInstanceOf(ModelProviderError);
  }
 });
 it("excludes hidden reasoning from plain-text output",async()=>{
  const result={...gemini,candidates:[{finishReason:"STOP",content:{role:"model",parts:[{thought:true,text:"hidden"},{text:"Draft"}]}}]};
  expect(await configuredAdapters(env,fake(result)).gemini!.generate(input)).toBe("Draft");
 });
 it.each([[401,"rejected"],[429,"rate_limited"],[503,"unavailable"]] as const)("sanitizes HTTP %i and never retries or falls back",async(status,code)=>{
  const transport=fake({error:"fake-openai private prompt"},status);
  await expect(configuredAdapters(env,transport).openai!.generate(input)).rejects.toMatchObject({code,message:"Model provider request failed: "+code});
  expect(transport).toHaveBeenCalledTimes(1);
 });
 it("rejects model path injection, oversized prompt and missing prompt before transport",async()=>{
  const transport=fake(openai);
  const model=configuredAdapters(env,transport).gemini!;
  for(const i of [{...input,model:"https://evil.example/x"},{...input,prompt:"a".repeat(128001)},{...input,prompt:" "}])await expect(model.generate(i)).rejects.toMatchObject({code:"invalid_input"});
  expect(transport).not.toHaveBeenCalled();
 });
 it("rejects malformed or oversized response and sanitizes transport exceptions",async()=>{
  for(const res of [new Response("not JSON"),new Response("a".repeat(1_000_001)),new Response("{}",{headers:{"content-length":"1000001"}})]){
   await expect(configuredAdapters(env,vi.fn<typeof fetch>(async()=>res)).openai!.generate(input)).rejects.toMatchObject({code:"invalid_response"});
  }
  const transport=vi.fn<typeof fetch>(async()=>{throw Error("fake-openai private body")});
  await expect(configuredAdapters(env,transport).openai!.generate(input)).rejects.toMatchObject({code:"unavailable",message:"Model provider request failed: unavailable"});
 });
 it("fails closed for missing adapter and unreviewed input with zero requests",async()=>{
  const transport=fake(openai),adapters=configuredAdapters({...env,OPENAI_API_KEY:""},transport);
  await expect(runModel({tier:"TIER_2_WORKHORSE",prompt:{text:"Test",reviewedForExternalInference:true},env,adapters})).rejects.toThrow("disabled");
  await expect(runModel({tier:"TIER_2_WORKHORSE",prompt:{text:"Test",reviewedForExternalInference:false as true},env,adapters:configuredAdapters(env,transport)})).rejects.toThrow("Reviewed prompt required");
  expect(transport).not.toHaveBeenCalled();
 });
});

describe("server-only reviewed inference seam",()=>{
 it("requires exact prompt hash, route, PII screen and explicit enablement before network",async()=>{
  for(const [key,value] of Object.entries(env))vi.stubEnv(key,value);
  const transport=fake(openai);vi.stubGlobal("fetch",transport);
  const prompt={text:"Fictional test prompt",reviewedForExternalInference:true as const};
  const review={promptHash:createHash("sha256").update(prompt.text).digest("hex"),route:{provider:"openai" as const,model:"demo-model"}};
  await expect(generateReviewedDraft("TIER_2_WORKHORSE",prompt,{...review,promptHash:"changed"})).rejects.toThrow("Exact prompt");
  await expect(generateReviewedDraft("TIER_2_WORKHORSE",prompt,{...review,route:{...review.route,model:"another-model"}})).rejects.toThrow("route changed");
  const pii={...prompt,text:"fictional@example.test"};
  await expect(generateReviewedDraft("TIER_2_WORKHORSE",pii,{...review,promptHash:createHash("sha256").update(pii.text).digest("hex")})).rejects.toThrow("Potential PII");
  vi.stubEnv("AI_EXTERNAL_INFERENCE_ENABLED","false");
  await expect(generateReviewedDraft("TIER_2_WORKHORSE",prompt,review)).rejects.toThrow("disabled");
  expect(transport).not.toHaveBeenCalled();
  vi.stubEnv("AI_EXTERNAL_INFERENCE_ENABLED","true");
  expect(await generateReviewedDraft("TIER_2_WORKHORSE",prompt,review)).toMatchObject({text:"Draft",requiresHumanApproval:true});
  expect(transport).toHaveBeenCalledTimes(1);
 });
});
