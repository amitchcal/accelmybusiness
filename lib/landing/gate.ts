import {escapeHtml,renderLanding} from "./render";
import {MANUAL_IDS,type LandingDraft} from "./model";
type State="pass"|"blocked"|"manual"|"attested";
export type Point={id:number;label:string;group:string;status:State;detail:string};
const groups=[
 ["Message & strategy",["Exact ad headline match","Single main headline","No top navigation","Linked PATH and Brain versions","Audience and offer relevance","Creative-to-page intent match"]],
 ["Mobile layout",["Responsive viewport","Fluid grid and typography","Sticky mobile CTA","CTA minimum 48px height","Real-device layout test","Tap and scroll behavior test"]],
 ["Forms & contact",["Visible field labels","Phone prefilled +91","Draft submission disabled","Consent not preselected","No external submission or tracking","Authorized form integration"]],
 ["Proof & media",["No generated or fake testimonials","Verified proof source supplied","Real testimonial and permission","Approved visual asset","Evidence and FAQ review","No urgency timer"]],
 ["Price & terms",["Price sourced from linked plan","Final tax and total payable","Refund, terms and privacy links","No preselected purchase add-ons","Check fee and cost disclosures","Commercial approval of proposed extras"]],
 ["Readable copy",["Grade 5–7 estimate","English sample sufficient for estimate","Plain-language human review","Brand voice match","No misleading headline","Check spelling and grammar"]],
 ["Privacy & consent",["Data minimization","Purpose and notice review","Channel-specific consent","Withdrawal process","Retention and deletion policy","Security and access review"]],
 ["Performance & tracking",["Asset compression check","Page load and Core Web Vitals","UTM attribution test","Consent-aware tag configuration","Event deduplication","No unnecessary third-party scripts"]],
 ["Accessibility & QA",["Keyboard navigation test","Screen reader test","Contrast in target renderer","Focus and zoom test","Cross-browser check","Link and responsive form QA"]],
 ["Launch & compliance",["Human advertising policy review","Human dark-pattern review","Ownership and legal terms review","Final human launch checklist review","Deployment authorization","Hosted end-to-end production test"]]
] as const;
export function launchGate(d:LandingDraft,confirmedIds:readonly number[]=[]){
 const r=renderLanding(d),h=r.html,c=d.context_json,paid=["direct","ecommerce","workshop"].includes(c.funnelType);
 const auto:Record<number,[boolean,string]>={
 1:[h.includes("<h1>"+escapeHtml(c.headline)+"</h1>"),"Headline copied exactly from PATH."],
 2:[(h.match(/<h1>/g)??[]).length===1,"One generated H1."],
 3:[!/<nav[\s>]/i.test(h),"No navigation element."],
 4:[!!d.path_hash&&!!d.brain_hash,"Source fingerprints stored in snapshot."],
 7:[h.includes('name="viewport"'),"Responsive viewport."],
 8:[h.includes("@media(min-width:760px)")&&h.includes("clamp("),"Fluid CSS and responsive grid."],
 9:[h.includes('class="sticky"')&&h.includes("position:fixed"),"Fixed bottom CTA on mobile."],
 10:[h.includes(".cta{display:inline-flex;min-height:48px"),"Minimum 48px in generated CSS."],
 13:[["name","email","phone"].every(k=>h.includes('for="lp-'+k+'"')),"Explicit form labels."],
 14:[h.includes('type="tel" value="+91"'),"Phone prefix present in draft."],
 15:[h.includes("<fieldset disabled>")&&h.includes('type="button" disabled'),"Controls disabled, no live submit."],
 16:[h.includes('<input type="checkbox">')&&!/<input[^>]+\bchecked\b/.test(h),"No preselected consent."],
 17:[!/<script[\s>]|<form[\s>]|<iframe[\s>]|\bsrc\s*=/i.test(h),"No scripts, forms, iframes or external asset sources."],
 19:[h.includes("[TESTIMONIAL NEEDED]")&&h.includes("[PROOF]"),"Placeholders rather than fabricated social proof."],
 24:[!/<script[\s>]/i.test(h),"No countdown or dynamic urgency."],
 25:[paid?h.includes("before GST"):!h.includes('class="price"'),"Paid price rendered from PATH; no paid price on lead/service gate."],
 28:[!/<input[^>]+\bchecked\b/.test(h),"No preselected extras."],
 31:[r.reading.pass,r.reading.grade===null?"Insufficient English copy.":`Approximate Flesch-Kincaid grade ${r.reading.grade}; target 5–7.`],
 32:[r.reading.words>=20&&!r.reading.nonEnglish,"At least 20 English words; approximate language screen."]
 };
 const blockers:Record<number,string>={18:"No authorized form or contact integration.",20:"Proof is a placeholder only.",21:"Testimonial is a placeholder only.",22:"Image or video is a placeholder only.",26:"Final total tax-inclusive amount not verified.",27:"Link placeholders require actual approved policy pages.",59:"Publishing intentionally disabled.",60:"Hosted browser and live-flow acceptance not verified."};
 const points:Point[]=groups.flatMap(([group,labels],i)=>labels.map((label,j)=>{
   const id=i*6+j+1;
   if(auto[id])return {id,label,group,status:auto[id][0]?"pass":"blocked",detail:auto[id][1]};
   if(blockers[id])return {id,label,group,status:"blocked",detail:blockers[id]};
   if(!MANUAL_IDS.includes(id as typeof MANUAL_IDS[number]))throw new Error("Unclassified review point");
   return {id,label,group,status:confirmedIds.includes(id)?"attested":"manual",detail:"Human inspection only; the application does not independently verify this."};
 }));
 return {points,total:60,passed:points.filter(p=>p.status==="pass").length,attested:points.filter(p=>p.status==="attested").length,blocked:points.filter(p=>p.status==="blocked").length,launchAllowed:false as const};
}
