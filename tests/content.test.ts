import {describe,it,expect,vi} from "vitest";
import {parseInput,parseCommand,parseSourceLines,type Brand,type Package} from "../lib/content/model";
import {contentRequest,type Session} from "../lib/content/http";
import {contentInput} from "./content-fixture";
const w="20000000-0000-0000-0000-000000000001",brand:Brand={id:"60000000-0000-0000-0000-000000000099",hash:"a".repeat(64),version:1,audience:"Small businesses",tone:"Plain"};
describe("US-6.3 content input and request contract",()=>{
 it("parses untimed paragraphs and real optional timecodes without synthesizing source timings",()=>{
   expect(parseSourceLines("One point.\n\nSecond point.","brief")).toEqual([{text:"One point.",startSec:null,endSec:null},{text:"Second point.",startSec:null,endSec:null}]);
   expect(parseSourceLines("00:10-00:24 | First point.\n01:00-01:20 | Second point.","transcript")).toEqual([{text:"First point.",startSec:10,endSec:24},{text:"Second point.",startSec:60,endSec:80}]);
   expect(()=>parseSourceLines("00:90-01:20 | Invalid.","transcript")).toThrow();expect(()=>parseSourceLines("10-20 | A point.","brief")).toThrow();
   const sentence="Source evidence contains a specific factual detail that helps a reader understand the example.";
   const long=Array.from({length:9},()=>sentence).join(" ");const parsed=parseSourceLines(long,"brief");expect(parsed.length).toBeGreaterThan(1);expect(parsed.map(p=>p.text).join(" ")).toBe(long);expect(parsed.every(p=>p.startSec===null&&p.text.split(/\s+/).length<=65)).toBe(true);
 });
 it("rejects malformed source, overlapping ranges, repeated excerpts, unauthorized and extra input",()=>{
   const x=contentInput(brand);expect(parseInput(x)).toEqual(x);
   for(const y of [{...x,authorized:false},{...x,brandHash:"bad"},{...x,sourceRef:""},{...x,segments:[{text:"A",startSec:20,endSec:10}]},{...x,segments:[...x.segments,x.segments[0]]},{...x,segments:[{...x.segments[0]}, {...x.segments[1],startSec:12}]},{...x,bannedTerms:["*"]},{...x,public:true}])expect(()=>parseInput(y)).toThrow();
   expect(()=>parseSourceLines("word ".repeat(100),"brief")).toThrow();expect(()=>parseSourceLines(Array.from({length:13},(_,i)=>"Point "+i).join("\n"),"brief")).toThrow();
 });
 it("review requires exact hash, affirmative check, valid schedule date",()=>{
   const p={id:brand.id,expectedHash:brand.hash};expect(parseCommand({operation:"approve",...p,checked:true})).toMatchObject({checked:true});
   expect(()=>parseCommand({operation:"approve",...p,checked:false})).toThrow();expect(()=>parseCommand({operation:"schedule",...p,startDate:"2026-02-30"})).toThrow();
 });
 it("authenticated HTTP contract performs no external send, maps approval failures and denies foreign origins",async()=>{
   const req=(c:unknown,origin="https://app.example.com")=>new Request("https://app.example.com/api/content",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(c)});
   const p={id:brand.id,payload_hash:brand.hash} as Package;
   const list=vi.fn(async()=>({workspaceName:"Demo",role:"owner",brand,packages:[]}));
   const create=vi.fn(async()=>({outcome:"ok" as const,package:p}));
   const review=vi.fn(async()=>({outcome:"conflict" as const}));
   const schedule=vi.fn(async()=>({outcome:"blocked" as const}));
   const s:Session={kind:"ready",list,create,review,schedule};
   const a=await contentRequest(req({operation:"generate",input:contentInput(brand)}),s,w);expect(a.status).toBe(201);expect(await a.json()).toMatchObject({outboundAllowed:false,externalInference:false});
   expect((await contentRequest(req({operation:"approve",id:p.id,expectedHash:p.payload_hash,checked:true}),s,w)).status).toBe(409);
   expect((await contentRequest(req({operation:"schedule",id:p.id,expectedHash:p.payload_hash,startDate:"2026-12-31"}),s,w)).status).toBe(422);
   expect((await contentRequest(req({operation:"generate",input:contentInput(brand)},"https://other.example.com"),s,w)).status).toBe(403);
   expect((await contentRequest(req({operation:"generate",input:contentInput(brand)}),{kind:"unauthenticated"},w)).status).toBe(401);
 });
});
