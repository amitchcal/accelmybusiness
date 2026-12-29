import type {LandingDraft,LandingInput} from "../lib/landing/model";
export const landingInput:LandingInput={pathId:"60000000-0000-0000-0000-000000000001",pathHash:"a".repeat(64),brainId:"60000000-0000-0000-0000-000000000002",brainHash:"b".repeat(64),format:"long_form",copy:{
 audience:"Small business owners can plan a better shop with a clear guide.",
 offer:"The package includes a simple plan and professional recommendations for your team.",
 faq:"The team will share a draft and review your feedback before delivery."
}};
export const landingDraft:LandingDraft={id:"60000000-0000-0000-0000-000000000003",created_at:"2026-12-30T00:00:00Z",created_by:"30000000-0000-0000-0000-000000000001",path_id:landingInput.pathId,path_hash:landingInput.pathHash,brain_id:landingInput.brainId,brain_hash:landingInput.brainHash,format:landingInput.format,context_json:{headline:"Build a better shop plan",funnelType:"direct",basePaise:200000,tier:"better",brainVersion:1,copy:landingInput.copy},payload_hash:"c".repeat(64),template_version:1};
