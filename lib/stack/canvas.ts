import {parseStackInput,type StackInput} from "./model";
export const TIER_LABELS=["Good","Better","Best"] as const;
export const GUARANTEE_LABELS={none:"No guarantee proposed",delivery:"Delivery commitment within the agreed scope and window",revision:"Revision remedy limited to agreed scope",refund:"Refund remedy under documented eligibility terms"} as const;
export function economics(pricePaise:number,costPaise:number,targetMarginBps:number){
 const contributionPaise=pricePaise-costPaise;
 const n=BigInt(contributionPaise)*10000n,d=BigInt(pricePaise);
 // Conservatively floor to a basis point, including losses.
 const marginBps=Number(n>=0n?n/d:-((-n+d-1n)/d));
 const meetsTarget=n>=BigInt(targetMarginBps)*d;
 return {pricePaise,costPaise,contributionPaise,marginBps,meetsTarget};
}
export function buildCanvas(raw:StackInput){
 const x=parseStackInput(raw);
 const pricing=x.tiers.map((t,i)=>({...economics(t.pricePaise,t.costPaise,x.targetMarginBps),label:TIER_LABELS[i],scope:t.scope,recommended:i===1}));
 const entry=economics(x.entryPricePaise,x.entryCostPaise,x.targetMarginBps);
 const ratio=Math.round(x.outcomeScore*x.likelihoodScore/(x.delayScore*x.effortScore)*100)/100;
 return {nameIdeas:[`${x.magnet} ${x.avatar} ${x.goal} ${x.interval} ${x.container}`,`${x.avatar} ${x.goal} ${x.container}`,`${x.magnet} ${x.interval} ${x.goal} ${x.container}`],
 canvas:{audience:x.avatar,outcome:x.specificOutcome,deliveryScope:x.deliveryScope,deliveryDays:x.deliveryDays,guarantee:GUARANTEE_LABELS[x.guarantee],assuranceTerms:x.assuranceTerms,bonuses:x.bonuses},
 pricing,entry,valueScore:ratio,marginPass:[entry,...pricing].every(p=>p.meetsTarget),
 ladder:[{level:"Free resource",scope:x.freeResource,pricePaise:0},{level:"Entry offer",scope:x.entryOffer,pricePaise:x.entryPricePaise},...pricing.map(p=>({level:p.label,scope:p.scope,pricePaise:p.pricePaise}))],
 externalInference:false as const};
}
