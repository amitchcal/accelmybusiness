import {describe,it,expect,vi} from "vitest";
import {parseInput,publicUrl} from "../lib/seo/model";
import {robotDecision} from "../lib/seo/robots";
import {analyzeHtml} from "../lib/seo/html";
import {buildReport,clientReport} from "../lib/seo/engine";
import {allowedHosts,publicIPv4,crawlEvidence,type Fetcher} from "../lib/seo/crawl";
import {seal,verify} from "../lib/seo/sign";
import {seoRequest,type Session} from "../lib/seo/http";
import {seoInput,url,html,evidence} from "./seo-fixture";
const key=Buffer.alloc(32,9),w="20000000-0000-0000-0000-000000000001",other="20000000-0000-0000-0000-000000000002";
describe("US-6.1 technical SEO and GEO",()=>{
 it("rejects unsafe URL representations, credentials, raw IPs, private names, ports and arbitrary query",()=>{
   expect(publicUrl(url).hostname).toBe("client.example.com");
   for(const u of ["http://client.example.com","https://127.0.0.1","https://2130706433","https://[::1]","https://169.254.169.254","https://abc.internal","https://a.example.com@other.com","https://a.example.com:8443","https://a.example.com/?token=x","https://a.example.com/#f","https://a.example.com/%2fprivate","https://a.example.com\\evil"])expect(()=>publicUrl(u)).toThrow();
   for(const ip of ["127.0.0.1","10.0.0.1","172.16.1.1","192.168.1.1","169.254.169.254","100.64.1.1","192.0.2.1","198.18.0.1","198.51.100.1","203.0.113.1","224.0.0.1","0.1.2.3","::1","::ffff:8.8.8.8"])expect(publicIPv4(ip)).toBe(false);
   expect(publicIPv4("8.8.8.8")).toBe(true);expect(allowedHosts(JSON.stringify({[w]:["client.example.com"]}),w)).toEqual(["client.example.com"]);expect(allowedHosts(JSON.stringify({[other]:["client.example.com"]}),w)).toEqual([]);
 });
 it("interprets specific robots groups, wildcard/terminal, longest rules, tie Allow, missing and unavailable",()=>{
   const r="User-agent: *\nDisallow: /\nUser-agent: Googlebot\nDisallow: /a*\nAllow: /abc$\nUser-agent: Googlebot\nDisallow: /abc$";
   expect(robotDecision(200,r,"Googlebot","/abc")).toBe("allowed");expect(robotDecision(200,r,"Googlebot","/abcd")).toBe("blocked");
   expect(robotDecision(200,r,"OAI-SearchBot","/abc")).toBe("blocked");expect(robotDecision(200,"User-agent: *\nDisallow:","Googlebot","/")).toBe("allowed");
   expect(robotDecision(404,null,"Googlebot","/")).toBe("allowed");expect(robotDecision(403,null,"Googlebot","/")).toBe("unknown");expect(robotDecision(200,"<html>Error</html>","Googlebot","/")).toBe("unknown");expect(robotDecision(200,"User-agent: *\nDisallow: /%61","Googlebot","/a")).toBe("unknown");
 });
 it("fetches only robots then approved page; skips unknown/blocked and rejects unapproved hosts",async()=>{
   const f=vi.fn<Fetcher>().mockImplementation(async u=>u.pathname==="/robots.txt"?{status:200,text:"User-agent: *\nDisallow: /",xRobots:""}:{status:200,text:html,xRobots:""});
   expect((await crawlEvidence(url,["client.example.com"],f)).status).toBeNull();expect(f).toHaveBeenCalledTimes(1);
   f.mockClear();f.mockImplementation(async u=>u.pathname==="/robots.txt"?{status:404,text:null,xRobots:null}:{status:200,text:html,xRobots:""});
   expect((await crawlEvidence(url,["client.example.com"],f)).html).toBe(html);expect(f.mock.calls.map(c=>c[0].pathname)).toEqual(["/robots.txt","/services"]);
   f.mockClear();await expect(crawlEvidence(url,[],f)).rejects.toThrow();expect(f).not.toHaveBeenCalled();
   f.mockResolvedValue({status:301,text:null,xRobots:null});expect((await crawlEvidence(url,["client.example.com"],f)).status).toBeNull();expect(f).toHaveBeenCalledTimes(1);
 });
 it("extracts static text without script/style/template/comments/hidden text; handles meta, headings and schema",()=>{
   const r=analyzeHtml(html,url);expect(r).toMatchObject({hasBody:true,words:95,h1:1,h2:1,titleWords:2,description:1,canonical:"self",schema:{valid:1,invalid:0,unsupported:0,types:["Organization"]}});
   const bad=analyzeHtml(html.replace('{"@context":"https://schema.org","@type":"Organization","name":"Sample"}',"{bad}").replace('href="/services"','href="javascript:alert(1)"'),url);expect(bad.schema.invalid).toBe(1);expect(bad.canonical).toBe("invalid");
   expect(analyzeHtml(html.replace('"name":"Sample"','"description":"Sample"'),url).schema.incomplete).toBe(1);
   expect(analyzeHtml(html.replace("</head>",'<link rel="canonical" href="/"> </head>'),url).canonical).toBe("multiple");
 });
 it("grades explicit p75 field measurements at boundaries, and never invents field or presence data",()=>{
   const x=seoInput(),r=buildReport(x,evidence);expect(r.vitals.every(v=>v.value===null&&v.status==="unknown")).toBe(true);expect(r.pillars.find(p=>p.pillar==="Presence")).toMatchObject({score:null,known:0,total:2});expect(r.priorities.length).toBeLessThanOrEqual(5);
   x.vitals={source:"CrUX",date:"2026-12-28",scope:"url",device:"mobile",lcpMs:2500,inpMs:500,cls:0.251};
   const q=buildReport(x,evidence);expect(q.vitals.map(v=>v.status)).toEqual(["good","needs improvement","poor"]);expect(q.findings.find(f=>f.id==="cwv-cls")?.severity).toBe("Critical");expect(q.vitalsSource?.source).toBe("CrUX");
 });
 it("detects indexing and critical access issues; separate Google-Extended policy and evidence coverage",()=>{
   const x=seoInput();const e={...evidence,xRobots:"googlebot: noindex",robots:"User-agent: *\nDisallow: /"};const r=buildReport(x,e);
   expect(r.findings.find(f=>f.id==="indexing")?.state).toBe("issue");expect(r.findings.find(f=>f.id==="bot-Googlebot")?.state).toBe("issue");expect(r.findings.find(f=>f.id==="bot-Google-Extended")?.state).toBe("unknown");expect(r.priorities[0].severity).toBe("Critical");
   expect(buildReport(x,{...evidence,xRobots:null}).findings.find(f=>f.id==="indexing")?.state).toBe("unknown");
   expect(buildReport(x,{...evidence,html:null,status:null}).findings.find(f=>f.id==="static")?.state).toBe("unknown");
   expect(r.evidenceHash).toMatch(/^[a-f0-9]{64}$/);expect(r.evidenceHash).not.toBe(buildReport(x,evidence).evidenceHash);expect(JSON.stringify(r)).not.toContain("Hidden secret");
 });
 it("strictly validates input and provenance; rejects fabricated commands and inconsistent HTTP snapshots",()=>{
   const x=seoInput();expect(parseInput(x)).toEqual(x);
   for(const y of [{...x,acknowledged:false},{...x,mode:["snapshot"]},{...x,evidence:{...evidence,status:403}},{...x,evidence:{...evidence,html:"x".repeat(500001)}},{...x,observations:{...x.observations,noJs:["yes"]}},{...x,externalInference:true},{...x,mode:"crawl"}])expect(()=>parseInput(y)).toThrow();
   expect(()=>parseInput({...x,vitals:{source:"CrUX",date:"2026-02-30",scope:"url",device:"mobile",lcpMs:0,inpMs:0,cls:0}})).toThrow();
 });
 it("binds the exact server-generated report to workspace, expiry and signing key",()=>{
   const r=buildReport(seoInput(),evidence),q=seal(key,w,r,1000);
   expect(verify(key,w,r,q,1001)).toBe(true);expect(verify(key,other,r,q,1001)).toBe(false);expect(verify(key,w,{...r,url:"https://other.com/"},q,1001)).toBe(false);expect(verify(key,w,r,q,q.expiresAt+1)).toBe(false);expect(verify(Buffer.alloc(32,1),w,r,q,1001)).toBe(false);
   expect(clientReport(r,"2026-12-30").includes("DO THESE FIRST")).toBe(true);
 });
 it("requires role, exact signed report and explicit review to export; fails closed on unauthorized crawler",async()=>{
   const req=(c:unknown,origin="https://app.example.com")=>new Request("https://app.example.com/api/seo",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(c)});
   const crawl=vi.fn(async()=>evidence);let canReview=false;
   const s:Session={kind:"ready",key,access:async(id,review)=>id===w&&(!review||canReview)?{workspaceName:"Client",role:canReview?"owner":"editor"}:null,hosts:()=>[],crawl};
   const res=await seoRequest(req({operation:"audit",input:seoInput()}),s,w);expect(res.status).toBe(200);const b=await res.json();expect(b.clientExportAllowed).toBe(false);
   const review={operation:"review",report:b.report,receipt:b.receipt,acknowledged:true};expect((await seoRequest(req(review),s,w)).status).toBe(404);
   canReview=true;expect((await seoRequest(req({...review,report:{...b.report,mode:"crawl"}}),s,w)).status).toBe(409);expect((await seoRequest(req({...review,acknowledged:false}),s,w)).status).toBe(400);
   const reviewed=await seoRequest(req(review),s,w);expect(reviewed.status).toBe(200);expect((await reviewed.json()).clientExportAllowed).toBe(true);
   expect((await seoRequest(req({operation:"audit",input:{...seoInput(),mode:"crawl",evidence:null}}),s,w)).status).toBe(403);expect(crawl).not.toHaveBeenCalled();
   expect((await seoRequest(req(review,"https://evil.example.com"),s,w)).status).toBe(403);
 });
});
