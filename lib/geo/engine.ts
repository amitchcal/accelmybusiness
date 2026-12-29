import {createHash} from "node:crypto";
import {faqQuestions,normalize,type Input,type Entity} from "./model";
export const DATA_NEEDED="[DATA NEEDED]";
const segmenter=new Intl.Segmenter("en",{granularity:"sentence"});
export const wordCount=(s:string)=>s.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length??0;
const sentenceList=(s:string)=>[...segmenter.segment(normalize(s))].map(v=>v.segment.trim()).filter(Boolean);
const missing=(s:string)=>!s.trim()||/\[(?:DATA NEEDED|TBD|PLACEHOLDER|CITATION NEEDED)\]/i.test(s);
const declarative=(s:string)=>/[.!](?:["'”’)]*)$/.test(s);
const tokens=(s:string)=>normalize(s.toLocaleLowerCase("en").replace(/[^\p{L}\p{N}]+/gu," "));
const containsSubject=(s:string,subject:string)=>{const needle=tokens(subject);return !!needle&&(" "+tokens(s)+" ").includes(" "+needle+" ");};
const dependent=(s:string)=>/^(?:this|these|those|it|they|their|its|therefore|however|as mentioned|as discussed|see above|see below|the former|the latter|in conclusion|in addition|also|next|furthermore|similarly)\b/i.test(s)||/\b(?:as (?:mentioned|discussed|shown) (?:above|earlier|below)|(?:see|refer to) (?:above|below)|the (?:previous|following) section)\b/i.test(s);
// Partition sentences without rewriting. Prefer complete 150-400 word groups with ~240 words.
// If no complete partition exists, preserve every sentence in a best-effort draft and fail the chunk gate.
export function partition(text:string):string[][]{
 const ss=sentenceList(text);if(!ss.length)return [[]];
 if(ss.length>800)throw Error("Too many sentence fragments in one source section; split into smaller sections.");
 const n=ss.length,counts=ss.map(wordCount),dp=Array<number>(n+1).fill(Infinity),next=Array<number>(n).fill(-1);dp[n]=0;
 for(let i=n-1;i>=0;i--){
   let size=0;for(let j=i;j<n;j++){size+=counts[j];if(size>400)break;if(size<150||j===i||!Number.isFinite(dp[j+1]))continue;
     const cost=Math.abs(size-240)+dp[j+1];if(cost<dp[i]){dp[i]=cost;next[i]=j+1;}
   }
 }
 if(next[0]!==-1){const out:string[][]=[];for(let i=0;i<n;){const end=next[i];out.push(ss.slice(i,end));i=end;}return out;}
 const out:string[][]=[];let current:string[]=[],size=0;
 for(let i=0;i<n;i++){if(current.length&&size+counts[i]>400){out.push(current);current=[];size=0;}current.push(ss[i]);size+=counts[i];}
 if(current.length)out.push(current);return out;
}
type Issue={code:string;message:string};
export function chunkTest(question:string,subject:string,sentences:string[],sourceRef:string){
 const body=sentences.join(" "),words=wordCount(body);let opening=sentences.slice(0,2);
 if(opening.length===2&&!containsSubject(opening.join(" "),subject)&&sentences.length>=3)opening=sentences.slice(0,3);
 const intro=opening.join(" "),support=sentences.slice(opening.length).join(" "),issues:Issue[]=[];
 const add=(code:string,message:string)=>issues.push({code,message});
 if(!question.endsWith("?")||!/^(?:what|why|how|when|where|who|which|can|does|do|is|are|should|will|has|have|could|would)\b/i.test(question))add("question","Use an explicit question-phrased heading.");
 if(words<150||words>400)add("length","A standalone body requires 150–400 words of supplied text.");
 if(opening.length<2||opening.length>3||opening.some(s=>!declarative(s)))add("opening","Supply two or three complete declarative answer sentences.");
 if(!containsSubject(intro,subject))add("subject","Name the specific subject in the opening answer.");
 if(dependent(opening[0]??"")||dependent(body))add("context","Remove vague opening or explicit references to other sections.");
 if(!sourceRef||missing(sourceRef))add("source","Supply the factual source reference.");
 if(missing(body)||missing(subject)||missing(question))add("missing","Resolve source gaps before final export.");
 return {words,opening:intro||DATA_NEEDED,support,body:body||DATA_NEEDED,pass:issues.length===0,issues};
}
type JsonNode=Record<string,unknown>;
function schemaEntity(e:Entity,index:number){
 const errors:string[]=[];
 if(missing(e.name))errors.push("Name is required.");
 if(missing(e.sourceRef))errors.push("A source reference is required.");
 if(e.type==="LocalBusiness"&&[e.address.streetAddress,e.address.addressLocality,e.address.addressCountry].some(missing))errors.push("LocalBusiness requires supplied street, locality and country.");
 const values=[e.description,e.url,e.image,e.jobTitle,e.sku,e.brand,...e.sameAs,...Object.values(e.address)];
 if(values.some(v=>v.trim()&&missing(v)))errors.push("Resolve placeholder values.");
 const node:JsonNode={"@type":e.type,name:e.name};
 for(const k of ["description","url","image","jobTitle","sku"] as const)if(e[k])node[k]=e[k];
 if(e.sameAs.length)node.sameAs=e.sameAs;
 if(e.brand)node.brand={"@type":"Brand",name:e.brand};
 if(e.type==="LocalBusiness")node.address={"@type":"PostalAddress",...Object.fromEntries(Object.entries(e.address).filter(([,v])=>!!v))};
 return {index,type:e.type,sourceRef:e.sourceRef,issues:errors,node:errors.length?null:node};
}
export function buildReport(input:Input){
 const sections=input.sections.flatMap((s,i)=>{
   const subject=s.subject||input.topic;
   return partition(s.text).map((sentences,j)=>{
     const question=j===0&&s.question?s.question:j===0?"What should readers know about "+subject+"?":"What specific details are available about "+subject+" (part "+(j+1)+")?";
     return {id:"section-"+(i+1)+"-"+(j+1),subject,question,sourceRef:s.sourceRef,...chunkTest(question,subject,sentences,s.sourceRef)};
   });
 });
 // Identical headings are ambiguous even when their own structure passes.
 const counts=new Map<string,number>();for(const s of sections){const k=normalize(s.question).toLowerCase();counts.set(k,(counts.get(k)??0)+1);}
 for(const s of sections)if(counts.get(normalize(s.question).toLowerCase())!>1){s.issues.push({code:"duplicate",message:"Use a unique question for each section."});s.pass=false;}
 const faqs=faqQuestions(input.topic).map((question,i)=>{
   const a=input.faqs[i];const complete=!missing(a.answer)&&!missing(a.sourceRef);
   return {id:i+1,question,answer:complete?normalize(a.answer):DATA_NEEDED,sourceRef:a.sourceRef,complete};
 });
 const comparison=input.comparison;
 const comparisonIssues:string[]=[];
 if(comparison.mode==="unknown")comparisonIssues.push("Confirm comparison applicability or supply real comparison rows.");
 if(comparison.mode==="provided"){
   if(missing(comparison.left)||missing(comparison.right)||normalize(comparison.left).toLowerCase()===normalize(comparison.right).toLowerCase()||!comparison.rows.length)comparisonIssues.push("Provide two distinct options and at least one real comparison row.");
   comparison.rows.forEach((r,i)=>{if(Object.values(r).some(missing))comparisonIssues.push("Comparison row "+(i+1)+" is incomplete.");});
   if(new Set(comparison.rows.map(r=>normalize(r.criterion).toLowerCase())).size!==comparison.rows.length)comparisonIssues.push("Comparison criteria must be unique.");
 }
 const entities=input.entities.map(schemaEntity);
 const nodes:JsonNode[]=entities.flatMap(e=>e.node?[e.node]:[]);
 if(input.includeFaqSchema&&faqs.some(f=>f.complete))nodes.push({"@type":"FAQPage",mainEntity:faqs.filter(f=>f.complete).map(f=>({"@type":"Question",name:f.question,acceptedAnswer:{"@type":"Answer",text:f.answer}}))});
 const schema={"@context":"https://schema.org","@graph":nodes};
 const schemaIssues=entities.flatMap(e=>e.issues.map(m=>e.type+" "+(e.index+1)+": "+m));
 if(!nodes.length)schemaIssues.push("Supply at least one complete entity or enable FAQ schema with real answers.");
 const gapCount=sections.filter(s=>!s.pass).length+faqs.filter(f=>!f.complete).length+comparisonIssues.length+schemaIssues.length;
 return {version:1,topic:input.topic,sections,faqs,comparison,comparisonIssues,entities,schema,schemaIssues,gapCount,readyForReview:gapCount===0,
   sourceHash:createHash("sha256").update(JSON.stringify(input)).digest("hex"),externalInference:false,
   limitations:["Extractive restructuring only. Sentences and data values are taken from supplied material; factual accuracy, evidence independence and answer relevance require human review.","Standalone Chunk Test checks structural heuristics, not semantic independence or search ranking. Suggested question headings are templates; edit the source question and rerun if mismatched.","JSON-LD checks selected fields and structure only. Verify page visibility, full vocabulary and search-engine eligibility independently. Never infer ratings, offers, statistics or missing facts.","No publication, external inference, actual ranking/citation verification, or raw-source persistence."]};
}
export type Report=ReturnType<typeof buildReport>;
// Inert Markdown: supplied text is escaped, generated headings/table markup is separate.
const md=(s:string)=>s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/[\\`*_\[\]{}()#+!|~]/g,c=>"\\"+c);
export function markdownPage(r:Report){
 const lines=["# "+md(r.topic),"",...r.sections.flatMap(s=>["## "+md(s.question),"",md(s.opening),"",md(s.support),""])];
 if(r.comparison.mode==="provided")lines.push("## Comparison","","| "+["Criterion",md(r.comparison.left),md(r.comparison.right)].join(" | ")+" |","| --- | --- | --- |",...r.comparison.rows.map(row=>"| "+[row.criterion,row.left,row.right].map(md).join(" | ")+" |"),"");
 lines.push("## Frequently asked questions","",...r.faqs.flatMap(f=>["### "+md(f.question),"",md(f.answer),""]));
 return lines.join("\n");
}
// JSON stays semantically identical while avoiding raw closing script tags if embedded later.
export function serializeSchema(r:Report){
 return JSON.stringify(r.schema,null,2).replace(/[<>&\u2028\u2029]/g,c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
}
export function evidenceManifest(r:Report){
 return {topic:r.topic,sourceHash:r.sourceHash,sections:r.sections.map(s=>({id:s.id,question:s.question,sourceRef:s.sourceRef,wordCount:s.words})),faqs:r.faqs.map(f=>({id:f.id,question:f.question,sourceRef:f.sourceRef})),comparison:r.comparison.mode==="provided"?r.comparison.rows.map(row=>({criterion:row.criterion,sourceRef:row.sourceRef})):r.comparison.mode,entities:r.entities.map(e=>({type:e.type,sourceRef:e.sourceRef})),limitations:r.limitations};
}
