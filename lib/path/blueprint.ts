import {LABELS,TIERS,parsePathInput,type FunnelType,type OfferOption,type PathInput,type Aov} from "./model";
export const WORKSHOP_PRICE=9900;
export function basePrice(o:OfferOption,tier:PathInput["tier"]){return tier==="entry"?o.entryPricePaise:o.tiers[TIERS.indexOf(tier)-1].pricePaise;}
export function recommend(goal:PathInput["goal"],readiness:PathInput["readiness"],base:number):FunnelType{
 switch(goal){case "email_lead":return "lead_magnet";case "workshop":return "workshop";case "conversation":return "whatsapp";case "consultation":return "call_booking";case "cart":return "ecommerce";case "sale":return readiness==="cold"?(base>=1_000_000?"call_booking":"lead_magnet"):"direct";}
}
export function aov(base:number,bump:PathInput["bump"],upsell:PathInput["upsell"]):Aov{
 const n=BigInt(base)*10000n,b=BigInt(bump.pricePaise)*BigInt(bump.takeRateBps),u=BigInt(upsell.pricePaise)*BigInt(upsell.takeRateBps);
 const round=(v:bigint)=>Number((v+5000n)/10000n);
 return {basePaise:base,checkoutPaise:round(n+b),projectedPaise:round(n+b+u)};
}
type Stage="Problem Awareness"|"Attraction"|"Trust"|"Handoff";
export type PathStep={stage:Stage;page:string;action:string;trust:string;placement:"early"|"late"|"handoff"};
const patterns:Record<FunnelType,{attraction:string;trust:string;handoff:string;action:string;followup:string}> = {
 direct:{attraction:"Offer landing page",trust:"Sales detail and objection section",handoff:"Optional-add-on checkout",action:"Choose offer and proceed to checkout",followup:"Confirmation and delivery instructions"},
 lead_magnet:{attraction:"Lead magnet opt-in",trust:"Opt-in disclosure and resource scope section",handoff:"Consent-based opt-in",action:"Request resource with explicit consent",followup:"Resource fulfillment / optional nurture / later paid offer detail and checkout"},
 workshop:{attraction:"₹99 workshop registration",trust:"Agenda, instructor evidence and FAQ",handoff:"Ticket checkout",action:"Choose ticket and optional add-ons",followup:"Ticket confirmation and attendance instructions"},
 whatsapp:{attraction:"Click-to-WhatsApp landing",trust:"Service scope, response expectations and FAQ",handoff:"User-initiated WhatsApp conversation",action:"Open chat with explicit action; optional later checkout",followup:"Human qualification and opt-in follow-up"},
 call_booking:{attraction:"Consultation landing",trust:"Fit criteria, scope, evidence and objections",handoff:"Booking form and calendar",action:"Book consultation; optional later paid offer",followup:"Booking confirmation / consent-based reminder"},
 ecommerce:{attraction:"Product detail page",trust:"Product evidence, shipping, returns and FAQ",handoff:"Cart and checkout",action:"Choose product and optional add-ons",followup:"Order receipt and delivery tracking"}
};
export function buildBlueprint(raw:PathInput,offer:OfferOption){
 const x=parsePathInput(raw);
 if(x.offerId!==offer.id||x.offerHash!==offer.payload_hash)throw new Error("Select the exact approved offer version.");
 const base=basePrice(offer,x.tier),recommendation=recommend(x.goal,x.readiness,base),type=x.selection==="auto"?recommendation:x.selection,p=patterns[type];
 const workshopEligible=type!=="workshop"||(x.tier==="entry"&&base===WORKSHOP_PRICE);
 const quick=x.quickProof.trim()?"[VERIFY] "+x.quickProof:"[PROOF NEEDED] Quick relevant proof with source.";
 const objections=x.objections.trim()?"[VERIFY] "+x.objections:"[VERIFY] Address fit, scope, price, timing, refund/return terms and frequently raised objections.";
 const early=x.readiness==="cold"||type==="call_booking"||type==="whatsapp";
 const placement=early?"early":"late";
 const steps:PathStep[]=[
 {stage:"Problem Awareness",page:"Ad / referral entry",action:"Match exact headline: "+x.adHeadline,trust:"[VERIFY] No unsubstantiated outcome or urgency.",placement:"early"},
 {stage:"Attraction",page:p.attraction,action:"Repeat exact headline: "+x.adHeadline+". Identify audience and show the relevant next step.",trust:quick,placement:"early"},
 {stage:"Trust",page:p.trust,action:early?"Place detailed proof and key objections on the first landing page before CTA; repeat full terms immediately before handoff.":"Expand proof and full objections after quick proof, before handoff.",trust:objections+"\n[VERIFY] Show accurate full pricing, terms, delivery scope and consent before commitment.",placement},
 {stage:"Handoff",page:p.handoff,action:p.action,trust:"Explicit consent and transparent terms; paid extras are optional, unticked and separately accepted.",placement:"handoff"},
 {stage:"Handoff",page:p.followup,action:"Confirm the requested action; do not auto-send without authorized integration or consent.",trust:"Repeat relevant proof, full objections and terms before any later paid checkout. If offered, present upsell separately after payment with affirmative consent and clear price.",placement:"handoff"}
 ];
 return {version:1 as const,type,recommendation,recommendationLabel:LABELS[recommendation],recommendedBand:base,workshopEligible,placement,steps,aov:aov(base,x.bump,x.upsell),externalInference:false as const,
 explanation:x.goal==="sale"?(x.readiness==="warm"?"Warm audience: direct offer planning.":base>=1_000_000?"Cold audience, price at least ₹10,000: consultation-first heuristic.":"Cold audience, price below ₹10,000: lead-magnet heuristic."):"Matches the declared conversion goal. This is a rule-based suggestion, not evidence of conversion performance."};
}
