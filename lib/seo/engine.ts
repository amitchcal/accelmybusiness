import {createHash} from "node:crypto";
import {BOTS,PILLARS,type Input,type Evidence,type Finding,type Pillar} from "./model";
import {robotDecision} from "./robots";
import {analyzeHtml} from "./html";
const rank={"Critical":0,"Important":1,"Nice-to-have":2};
export function buildReport(x:Input,e:Evidence){
 const findings:Finding[]=[];
 const add=(id:string,pillar:Pillar,severity:Finding["severity"],state:Finding["state"],title:string,evidence:string,action:string)=>findings.push({id,pillar,severity,state,title,evidence,action});
 const path=new URL(x.url).pathname;
 const bots=BOTS.map(bot=>({bot,decision:robotDecision(e.robotsStatus,e.robots,bot,path)}));
 for(const b of bots){
   // Google-Extended is a distinct use control, not Google Search indexing.
   const ext=b.bot==="Google-Extended";const state=ext||b.decision==="unknown"?"unknown":b.decision==="blocked"?"issue":"pass";
   add("bot-"+b.bot,"Accessibility",b.bot==="Googlebot"?"Critical":ext?"Nice-to-have":"Important",state,b.bot+" robots directive",(b.decision==="unknown"?"No reliable robots directive evidence.":b.decision==="blocked"?"Matching robots rule blocks this URL.":"No matching blocking rule for this URL.")+(ext?" Owner preference not assessed.":""),ext?"Confirm the owner's preference for Gemini training/grounding; this is not a Google Search index control.":"Verify the intended crawler policy with the site owner; change only if access is desired.");
 }
 const ok=e.status===200,html=ok&&e.html!==null?analyzeHtml(e.html,x.url):null;
 add("http","Accessibility","Critical",e.status===null?"unknown":ok?"pass":"issue","HTTP response",e.status===null?"Page response unavailable or crawler not allowed.":"HTTP "+e.status+" recorded.", "Verify the exact public URL, redirects, access restrictions and server health.");
 const noindex=html?.robotsMeta.some(v=>/\b(?:noindex|none)\b/i.test(v))||e.xRobots!==null&&/\b(?:noindex|none)\b/i.test(e.xRobots);
 add("indexing","Accessibility","Critical",noindex?"issue":html&&e.xRobots!==null?"pass":"unknown","Indexing directives",noindex?"A noindex or none directive was found; check its crawler scope.":html&&e.xRobots!==null?"No noindex/none found in inspected meta or supplied response header.":"HTML or X-Robots-Tag evidence unavailable.","Verify intended indexability and crawler-specific directives in Search Console. Robots permission does not prove indexing.");
 add("canonical","Accessibility","Important",!html?"unknown":html.canonical==="self"?"pass":"issue","Canonical URL",!html?"No HTML evidence.":"Observed canonical: "+html.canonical+".","Confirm the preferred indexable URL; resolve absent, multiple, invalid or unexpected canonical links.");
 add("title","Extractability","Important",!html?"unknown":html.titleWords>0?"pass":"issue","Page title",html?html.titleWords+" title words recorded.":"No HTML evidence.","Add a unique descriptive title that accurately represents the page.");
 add("description","Extractability","Nice-to-have",!html?"unknown":html.description===1?"pass":"issue","Meta description",html?html.description+" non-empty descriptions recorded.":"No HTML evidence.","Provide one accurate meta description.");
 add("headings","Extractability","Important",!html?"unknown":html.h1===1?"pass":"issue","Heading structure",html?html.h1+" H1 and "+html.h2+" H2 elements recorded in static body.":"No HTML evidence.","Review one clear main heading and logical question-oriented sections.");
 add("static","Extractability","Critical",!html||!html.hasBody?"unknown":html.words>=50?"pass":"issue","Static HTML text",html?html.words+" approximate visible-body words (not a rendered browser measurement).":"No HTML evidence.","Check core content in a JS-disabled browser; serve essential text in initial HTML. Fifty words is an internal screening threshold, not a search engine requirement.");
 const obs=(id:string,pillar:Pillar,severity:Finding["severity"],v:string,title:string,action:string)=>add(id,pillar,severity,v==="yes"?"pass":v==="no"?"issue":"unknown",title,v==="unknown"?"Not independently checked.":v==="yes"?"Reviewer reported positive evidence.":"Reviewer reported a gap.",action);
 obs("nojs","Extractability","Critical",x.observations.noJs,"No-JavaScript rendering","Open the page with JavaScript disabled and confirm that essential user-facing content is readable.");
 const schema=html?.schema;
 add("schema","Extractability","Important",!schema?"unknown":schema.invalid||schema.unsupported||schema.incomplete||!schema.valid?"issue":"pass","JSON-LD structure",schema?schema.valid+" recognized context/type nodes, "+schema.invalid+" malformed script(s), "+schema.unsupported+" unsupported context node(s), "+schema.incomplete+" node(s) missing basic properties.":"No HTML evidence.","Validate required properties and page-content match with Schema.org and applicable rich-result tools; structure checks alone are not rich-result eligibility.");
 obs("authority","Authority","Important",x.observations.authority,"Credible supporting evidence","Verify ownership, author/organization identity, original evidence, citations and trust signals relevant to the page.");
 obs("indexed","Presence","Important",x.observations.indexed,"Search index presence","Verify actual URL indexing with an authorized Search Console URL Inspection report.");
 obs("citations","Presence","Nice-to-have",x.observations.citations,"AI answer presence","Check documented live query examples and citations; crawler permission alone is not AI visibility.");
 const vitals=([["lcpMs","LCP",2500,4000,"ms"],["inpMs","INP",200,500,"ms"],["cls","CLS",0.1,0.25,""]] as const).map(([key,label,good,poor,unit])=>{
   const v=x.vitals?.[key]??null;const status=v===null?"unknown":v<=good?"good":v<=poor?"needs improvement":"poor";
   add("cwv-"+key,"Accessibility",status==="poor"?"Critical":"Important",status==="unknown"?"unknown":status==="good"?"pass":"issue",label+" field metric",v===null?"No supplied p75 field measurement.":v+" "+unit+" ("+status+", "+x.vitals!.source+", "+x.vitals!.scope+", "+x.vitals!.device+", "+x.vitals!.date+").","Obtain or validate p75 real-user field data; investigate "+label+" before optimizing.");
   return {metric:label,value:v,unit,status};
 });
 const pillars=PILLARS.map(p=>{const f=findings.filter(v=>v.pillar===p),known=f.filter(v=>v.state!=="unknown"),passed=known.filter(v=>v.state==="pass").length;return {pillar:p,score:known.length?Math.round(passed*100/known.length):null,known:known.length,total:f.length};});
 // Five prioritized unresolved findings. Actual issues of same severity precede unknowns.
 const priorities=findings.filter(f=>f.state!=="pass").sort((a,b)=>rank[a.severity]-rank[b.severity]||Number(a.state==="unknown")-Number(b.state==="unknown")).slice(0,5);
 const body={version:1,url:x.url,mode:x.mode,bots,findings,pillars,priorities,vitals,vitalsSource:x.vitals?{source:x.vitals.source,date:x.vitals.date,scope:x.vitals.scope,device:x.vitals.device}:null,htmlSummary:html?{words:html.words,h1:html.h1,h2:html.h2,canonical:html.canonical,schema:html.schema}:null,limitations:["One URL only; no site-wide traversal or bot impersonation.","Static HTML inspection is not a JS-disabled browser render. Observations and p75 field data are user-supplied, not independently verified.","Scores are percentages of known checks, not ranking probabilities; coverage is shown separately. Unknown means not assessed.","Google-Extended governs specific Google AI uses, not Google Search indexing. All crawler policies require owner review.","Schema checks cover basic JSON-LD structure and selected minimum properties only, not rich-result or full vocabulary validation."],externalInference:false,rawEvidencePersisted:false};
 return {...body,evidenceHash:createHash("sha256").update(JSON.stringify({x,e})).digest("hex")};
}
export type Report=ReturnType<typeof buildReport>;
export function clientReport(r:Report,reviewedAt:string){
 const lines=["SEO & AI-crawler audit",r.url,"Reviewed: "+reviewedAt,"Evidence fingerprint: "+r.evidenceHash,"Evidence mode: "+r.mode,"","DO THESE FIRST",...r.priorities.map((f,i)=>(i+1)+". ["+f.severity+" / "+f.state+"] "+f.title+": "+f.action+" Evidence: "+f.evidence),"","GEO CHECK SCORES (known checks only)",...r.pillars.map(p=>p.pillar+": "+(p.score===null?"Unknown":p.score+"%")+" (coverage "+p.known+"/"+p.total+")"),"","FULL FINDINGS",...r.findings.map(f=>"["+f.severity+" / "+f.state+"] "+f.title+" | "+f.evidence+" | "+f.action),"","LIMITATIONS",...r.limitations];
 return lines.join("\n");
}
