import "server-only";
import { runModel, type ModelAdapter, type Provider, type Tier, type ReviewedPrompt } from "./router";
export async function generateReviewedDraft(tier:Tier,prompt:ReviewedPrompt,adapters:Partial<Record<Provider,ModelAdapter>>={}){
 return runModel({tier,prompt,env:process.env,adapters});
}
