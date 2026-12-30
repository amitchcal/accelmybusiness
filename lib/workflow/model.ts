export const workflows={lead_to_whatsapp:"Lead to WhatsApp",qualified_lead_to_capi:"Qualified lead to CAPI",morning_report:"Daily morning report",error_monitor:"Global error monitor"} as const;
export type Workflow=keyof typeof workflows;
export const platforms=["chatgpt","gemini","perplexity","copilot"] as const;
export type Source={url:string;kind:"listicle"|"reddit"|"review"|"other"};
export type Observation={promptIndex:number;brands:string[];cited:boolean;sources:Source[]};
export type PromptSet={brand:string;competitors:string[];prompts:string[]};
export type Run={id:string;workflow:Workflow;outcome:"simulated"|"failed";node_name:string|null;alert_draft:{timestampIST:string;status:string;workflow:string}|null;created_at:string};
export type CitationRun={id:string;month:string;platform:string;results:Observation[]};
export type Inputs={gstPaise:number|null;ga4AiSessions:number|null;learning:string[];actions:string[];clientNeeds:string[]};
export type Metrics={newLeads:number;hotLeadsNow:number;followUpsDueNow:number;testRevenuePaise:number;testCaptures:number;pendingTestPaiseNow:number;failedWorkflows:number;adRows:number;adSpendPaise:number|null;adClicks:number|null;adLeads:number|null;seoAudits:number;asOf:string;mode:"sandbox"};
export type Report={id:string;kind:"daily"|"monthly";period:string;inputs:Inputs;metrics:Metrics};
export type Dashboard={workspaceName:string;role:string;vaultConfigured:boolean;runs:Run[];promptSet:PromptSet|null;observations:CitationRun[];reports:Report[]};
export const istDay=(date=new Date())=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
export function citationStats(brand:string,runs:CitationRun[]){
 const months=new Map<string,{total:number;mentions:number;citations:number;brandHits:number;platforms:Set<string>}>();
 const sources=new Map<string,{url:string;kind:Source["kind"];count:number}>();
 for(const run of runs){const m=months.get(run.month)??{total:0,mentions:0,citations:0,brandHits:0,platforms:new Set<string>()};m.platforms.add(run.platform);
  for(const obs of run.results){m.total++;m.mentions+=Number(obs.brands.includes(brand));m.citations+=Number(obs.cited);m.brandHits+=obs.brands.length;for(const source of obs.sources){const old=sources.get(source.url)??{...source,count:0};old.count++;sources.set(source.url,old);}}
  months.set(run.month,m);
 }
 return {trend:[...months.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([month,m])=>({month,total:m.total,platforms:m.platforms.size,mention:m.total?100*m.mentions/m.total:null,citation:m.total?100*m.citations/m.total:null,share:m.brandHits?100*m.mentions/m.brandHits:null})),sources:[...sources.values()].sort((a,b)=>b.count-a.count||a.url.localeCompare(b.url))};
}
export function observationTemplate(set:PromptSet):Observation[]{return set.prompts.map((_,i)=>({promptIndex:i+1,brands:[],cited:false,sources:[]}));}
export function workflowTemplate(workflow:Workflow,workspaceId:string){
 const trigger=workflow==="error_monitor"?"n8n-nodes-base.errorTrigger":workflow==="morning_report"?"n8n-nodes-base.scheduleTrigger":"n8n-nodes-base.manualTrigger";
 const triggerParameters=workflow==="morning_report"?{rule:{interval:[{field:"cronExpression",expression:"0 9 * * *"}]}}:{};
 const metadata={workspaceId,workflow,mode:"sandbox",externalDelivery:false};
 const jsCode=workflow==="error_monitor"?
 `const input=$input.first().json; return [{json:{...${JSON.stringify(metadata)}, node:String(input.execution?.lastNodeExecuted??input.trigger?.error?.node?.name??'unknown').replace(/[^A-Za-z0-9 _.-]/g,'').slice(0,80), ref:String(input.execution?.id??input.trigger?.error?.timestamp??Date.now()).slice(0,128), workflowName:String(input.workflow?.name??'unknown').replace(/[^A-Za-z0-9 _.-]/g,'').slice(0,80), timestampIST:new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'medium'}).format(new Date()), status:'draft_only'}}];`:
 `return [{json:{...${JSON.stringify(metadata)},status:'manual_review_required'}}];`;
 const errorCallback=workflow==="error_monitor"?[{id:"callback",name:"Record sandbox error (configure first)",type:"n8n-nodes-base.httpRequest",typeVersion:4.2,position:[520,0],disabled:true,parameters:{method:"POST",url:"https://YOUR-STAGING-HOST.example/api/webhooks/"+workspaceId+"/n8n",authentication:"genericCredentialType",genericAuthType:"httpHeaderAuth",sendBody:true,specifyBody:"json",jsonBody:"={{ JSON.stringify({ref:$json.ref,workflow:$json.workflowName,node:$json.node}) }}",options:{}}}]:[];
 return {name:"AccelMyBusiness | "+workflows[workflow],active:false,nodes:[{id:"trigger",name:"Trigger",type:trigger,typeVersion:1,position:[0,0],parameters:triggerParameters},{id:"preview",name:"Prepare safe draft",type:"n8n-nodes-base.code",typeVersion:2,position:[260,0],parameters:{jsCode}},...errorCallback],connections:{Trigger:{main:[[{node:"Prepare safe draft",type:"main",index:0}]]},...(errorCallback.length?{"Prepare safe draft":{main:[[{node:errorCallback[0].name,type:"main",index:0}]]}}:{})},settings:{timezone:"Asia/Kolkata",executionOrder:"v1"},pinData:{}};
}
export function grossSpend(m:Metrics,i:Inputs){return m.adSpendPaise===null||i.gstPaise===null?null:m.adSpendPaise+i.gstPaise;}
