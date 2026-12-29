import type {StackInput,Checklist} from "../lib/stack/model";
export const stackInput:StackInput={
 offerDoc:"Fictional offer document: a guided launch planning workshop.",audienceProfile:"Fictional audience evidence: team owners want a clearer launch plan.",
 specificOutcome:"A usable launch plan",deliveryScope:"Three fictional planning sessions and a written action plan",deliveryDays:14,guarantee:"revision",assuranceTerms:"One revision of the agreed plan within seven days; customer must provide feedback.",bonuses:"A fictional planning workbook",
 tiers:[{scope:"Group session",pricePaise:100000,costPaise:50000},{scope:"Group and individual session",pricePaise:200000,costPaise:80000},{scope:"Additional coaching",pricePaise:400000,costPaise:160000}],
 entryPricePaise:20000,entryCostPaise:10000,targetMarginBps:3000,outcomeScore:8,likelihoodScore:6,delayScore:3,effortScore:4,
 magnet:"Focused",avatar:"Team owners",goal:"Launch plan",interval:"14-day",container:"Workshop",freeResource:"Checklist",entryOffer:"Introductory session"
};
export const stackChecks:Checklist={sourceEvidence:true,controlledPromise:true,clearTerms:true,costsAndMargins:true,honestPricing:true};
