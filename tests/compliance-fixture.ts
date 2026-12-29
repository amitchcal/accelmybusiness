import {RULES,type Input} from "../lib/compliance/model";
export const cleanInput=():Input=>({kind:"ad",copy:"A practical workshop for small teams. View the agenda and decide if it fits.",observations:Object.fromEntries(RULES.map(r=>[r.id,"clear"])),landingId:null,landingHash:null,privacyReviewed:true});
