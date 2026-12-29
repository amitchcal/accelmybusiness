import {distinctSources,type ResearchInput,type Evidence} from "./model";
const themes=[
 ["Price & value",/\b(price|pricing|cost|expensive|affordable|budget|value|fee|refund|overpriced|cheap)\b/i],
 ["Speed & convenience",/\b(slow|fast|quick|wait|delay|time|easy|convenient|difficult|hassle|simple)\b/i],
 ["Trust & proof",/\b(trust|proof|guarantee|honest|reliable|scam|credible|testimonial|transparent|risk)\b/i],
 ["Support & guidance",/\b(support|help|service|response|respond|guidance|training|onboarding|communication)\b/i],
 ["Quality & outcomes",/\b(quality|result|results|outcome|performance|effective|works|broken|failure|improve|success)\b/i],
 ["Customization & fit",/\b(custom|customized|personalized|flexible|specific|fit|generic|tailored|needs|adapt)\b/i],
] as const;
const pain=/\b(not|never|no|can't|cannot|couldn't|didn't|problem|pain|frustrat\w*|struggl\w*|difficult|slow|expensive|overpriced|broken|poor|bad|disappoint\w*|lack|wish|hate|fail\w*|delay\w*|wait\w*|unreliable|confus\w*|hard|missing)\b/i;
const desire=/\b(want\w*|wish\w*|need\w*|hope\w*|looking for|would like|prefer\w*|expect\w*|love|great|easy|helpful|better|ideal|improve\w*)\b/i;
const expressedNeed=/\b(want\w*|wish\w*|need\w*|hope\w*|looking for|would like|prefer\w*|expect\w*)\b/i;
const group=(s:string)=>s.trim().toLowerCase().replace(/\s+/g," ");
export type Gap={id:string;theme:string;category:"Table Stakes"|"Competitor Moat"|"Open Gaps";ads:string[];reviews:string[];competitors:number;claim:string;flag:"[VERIFY]"};
export type Score={gapId:string;theme:string;reviewCoverage:number;adAbsence:number;sourceBreadth:number;desireCoverage:number;total:number};
export type Claim={id:string;statement:string;refs:string[];flag:"[VERIFY]"};
export type SourceCheck={claimId:string;sourceA:string;sourceB:string;note:string;status:"human_source_check_only"};
export type ResearchReport={version:1;evidence:Evidence[];audience:{pain:string[];desire:string[];unclassified:string[]};gaps:Gap[];claims:Claim[];scorecard:Score[];decision:{recommendation:string;preMortem:{risk:string;mitigation:string}[]};externalInference:false};
export const WEIGHTS={reviewCoverage:40,adAbsence:25,sourceBreadth:20,desireCoverage:15} as const;
const round=(v:number)=>Math.round(v*10)/10;
export function buildResearch(input:ResearchInput):ResearchReport{
 const {ads,reviews,sources}=input,evidence=[...ads,...reviews,...sources],gaps:Gap[]=[],scorecard:Score[]=[];
 const painRefs=reviews.filter(r=>pain.test(r.quote)).map(r=>r.id),desireRefs=reviews.filter(r=>desire.test(r.quote)).map(r=>r.id),desireSet=new Set(desireRefs);
 const claims:Claim[]=ads.map(a=>({id:"claim-"+a.id,statement:"Advertised statement (not established fact): "+a.quote,refs:[a.id],flag:"[VERIFY]"}));
 for(const [index,[theme,pattern]] of themes.entries()){
   const aa=ads.filter(a=>pattern.test(a.quote)),matches=reviews.filter(r=>pattern.test(r.quote));
   const rr=aa.length?matches:matches.filter(r=>pain.test(r.quote)||expressedNeed.test(r.quote));
   const competitors=new Set(aa.map(a=>group(a.publisher))).size;
   let category:Gap["category"],claim:string;
   if(competitors>=2){category="Table Stakes";claim=theme+": candidate common messaging theme; actual buyer expectations unverified.";}
   else if(competitors===1){category="Competitor Moat";claim=theme+": candidate differentiator in supplied ads; uniqueness and defensibility unverified.";}
   else if(rr.length>=2){category="Open Gaps";claim=theme+": candidate unmet need from supplied reviews with no matching ad theme; actual market gap unverified.";}
   else continue;
   const id="G"+(index+1),refs=[...aa,...rr].map(e=>e.id);
   gaps.push({id,theme,category,ads:aa.map(a=>a.id),reviews:rr.map(r=>r.id),competitors,claim,flag:"[VERIFY]"});
   claims.push({id,statement:claim,refs,flag:"[VERIFY]"});
   if(category==="Open Gaps"){
     const coverage=round(100*rr.length/reviews.length),absence=round(100*(1-aa.length/ads.length)),breadth=rr.some((a,i)=>rr.slice(i+1).some(b=>distinctSources(a,b)))?100:0,desireCoverage=round(100*rr.filter(r=>desireSet.has(r.id)).length/rr.length);
     scorecard.push({gapId:id,theme,reviewCoverage:coverage,adAbsence:absence,sourceBreadth:breadth,desireCoverage,total:round((coverage*40+absence*25+breadth*20+desireCoverage*15)/100)});
   }
 }
 scorecard.sort((a,b)=>b.total-a.total||a.gapId.localeCompare(b.gapId));
 return {version:1,evidence,audience:{pain:painRefs,desire:desireRefs,unclassified:reviews.filter(r=>!painRefs.includes(r.id)&&!desireSet.has(r.id)).map(r=>r.id)},gaps,claims,scorecard,
 decision:{recommendation:scorecard.length?"[VERIFY] Investigate "+scorecard[0].theme+" first as a research hypothesis. Do not launch from this score alone.":"No candidate gap met the local rules. Gather more varied evidence before deciding.",
 preMortem:[{risk:"The sample is biased or duplicated across publishers.",mitigation:"Collect direct customer interviews and a fresh independent review sample."},{risk:"An apparent gap already has competing offers.",mitigation:"Check competitor landing pages, recent ads and competing positioning."},{risk:"Customer language reflects a symptom rather than willingness to pay.",mitigation:"Test buying triggers, pricing and actual customer commitments."},{risk:"Advertised promises are inaccurate or legally risky.",mitigation:"Require two independent supporting sources and a human claim review before using claims."}]},externalInference:false};
}
export function checkSources(report:ResearchReport,claimId:string,aId:string,bId:string,note:string,ack:boolean):SourceCheck{
 const claim=report.claims.find(c=>c.id===claimId),a=report.evidence.find(e=>e.id===aId),b=report.evidence.find(e=>e.id===bId);
 if(!claim||!a||!b||!ack||!note.trim()||note.length>1000)throw new Error("Select two sources and document the human review.");
 if(!distinctSources(a,b))throw new Error("Choose different publisher groups and different source domains with distinct quotes.");
 if(!claim.refs.includes(aId)&&a.kind!=="source"||!claim.refs.includes(bId)&&b.kind!=="source")throw new Error("Choose linked evidence or supplementary verification sources.");
 // Human assertion only: different domains cannot prove ownership independence or claim entailment.
 return {claimId,sourceA:aId,sourceB:bId,note:note.trim(),status:"human_source_check_only"};
}
