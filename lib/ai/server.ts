import "server-only";
import {createHash} from "node:crypto";
import {runModel,resolveRoute,type Route,type Tier,type ReviewedPrompt} from "./router";
import {configuredAdapters} from "./adapters";
import {scrubPii} from "../security/pii-scrubber";

/** Internal integration seam only. A future endpoint must obtain review from the tenant-scoped,
 * audited database record, not from request-supplied booleans or hashes. No endpoint uses this yet. */
export async function generateReviewedDraft(tier:Tier,prompt:ReviewedPrompt,review:{promptHash:string;route:Route}){
 if(process.env.AI_EXTERNAL_INFERENCE_ENABLED!=="true")throw new Error("External inference disabled.");
 if(!prompt.reviewedForExternalInference||createHash("sha256").update(prompt.text,"utf8").digest("hex")!==review.promptHash)throw new Error("Exact prompt requires review.");
 const route=resolveRoute(tier,process.env);
 if(route.provider!==review.route.provider||route.model!==review.route.model)throw new Error("Model route changed; re-review required.");
 if(Object.keys(scrubPii(prompt.text).counts).length)throw new Error("Potential PII; scrub and re-review before external inference.");
 return runModel({tier,prompt,env:process.env,adapters:configuredAdapters(process.env)});
}
