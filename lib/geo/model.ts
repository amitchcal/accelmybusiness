export const TYPES=["Organization","LocalBusiness","Person","Product"] as const;
export type EntityType=typeof TYPES[number];
export type SourceSection={subject:string;question:string;text:string;sourceRef:string};
export type FaqAnswer={answer:string;sourceRef:string};
export type Comparison={mode:"unknown"|"not_applicable"|"provided";left:string;right:string;rows:{criterion:string;left:string;right:string;sourceRef:string}[]};
export type Entity={type:EntityType;name:string;sourceRef:string;description:string;url:string;sameAs:string[];image:string;jobTitle:string;sku:string;brand:string;address:{streetAddress:string;addressLocality:string;addressRegion:string;postalCode:string;addressCountry:string}};
export type Input={topic:string;sections:SourceSection[];faqs:FaqAnswer[];comparison:Comparison;entities:Entity[];includeFaqSchema:boolean;acknowledged:true};
export type Access={workspaceName:string;role:string};
export const FAQ_TEMPLATES=[
 "What is {topic}?","Who is {topic} for?","How does {topic} work?","What problem does {topic} address?",
 "What are the main benefits of {topic}?","What are the limitations of {topic}?","What is needed to get started with {topic}?",
 "How much does {topic} cost?","What affects the cost of {topic}?","How long does {topic} take?",
 "What is included with {topic}?","What is not included with {topic}?","How can readers compare options for {topic}?",
 "What factors should readers consider before choosing {topic}?","What evidence supports the claims about {topic}?",
 "What mistakes should readers avoid with {topic}?","How can readers measure results from {topic}?",
 "What support is available for {topic}?","How can readers verify information about {topic}?","What are the next steps for {topic}?"
] as const;
export const faqQuestions=(topic:string)=>FAQ_TEMPLATES.map(t=>t.replace("{topic}",()=>topic.trim()||"this topic"));
export const emptySection=():SourceSection=>({subject:"",question:"",text:"",sourceRef:""});
export const emptyFaq=():FaqAnswer=>({answer:"",sourceRef:""});
export const emptyComparison=():Comparison=>({mode:"unknown",left:"",right:"",rows:[]});
export const emptyEntity=(type:EntityType="Organization"):Entity=>({type,name:"",sourceRef:"",description:"",url:"",sameAs:[],image:"",jobTitle:"",sku:"",brand:"",address:{streetAddress:"",addressLocality:"",addressRegion:"",postalCode:"",addressCountry:""}});
export const normalize=(s:string)=>s.trim().replace(/\s+/g," ");
const object=(x:unknown):Record<string,unknown>=>{if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Expected an object.");return x as Record<string,unknown>;};
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
function text(v:unknown,max:number,required=false,line=false){
 if(typeof v!=="string"||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)||line&&/[\r\n\t]/.test(v)||required&&!v.trim())throw Error("Invalid, missing or oversized text.");
 return v.trim();
}
function publicLink(v:unknown){
 const s=text(v,500,false,true);if(!s)return "";
 if(/[\s\\]/.test(s))throw Error("Schema links must not contain whitespace or backslashes.");
 let u:URL;try{u=new URL(s);}catch{throw Error("Schema links must be public HTTPS URLs.");}
 if(u.protocol!=="https:"||u.username||u.password||u.port||u.search||u.hash||!/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(u.hostname)||/\.(localhost|local|internal|test|invalid|example|onion|lan|home|arpa)$/.test(u.hostname))throw Error("Schema links must be public HTTPS URLs without credentials, query or fragment.");
 return s; // Preserve supplied string; URL parsing is validation only.
}
const fields=["streetAddress","addressLocality","addressRegion","postalCode","addressCountry"] as const;
function entity(v:unknown):Entity{
 const x=object(v);if(!exact(x,["type","name","sourceRef","description","url","sameAs","image","jobTitle","sku","brand","address"])||typeof x.type!=="string"||!TYPES.includes(x.type as EntityType)||!Array.isArray(x.sameAs)||x.sameAs.length>10)throw Error("Invalid schema entity.");
 const t=x.type as EntityType,a=object(x.address);if(!exact(a,[...fields]))throw Error("Invalid address.");
 const address=Object.fromEntries(fields.map(k=>[k,text(a[k],180,false,true)])) as Entity["address"];
 const name=text(x.name,180,false,true),sourceRef=text(x.sourceRef,500,false,true),description=text(x.description,1600),url=publicLink(x.url),sameAs=x.sameAs.map(publicLink).filter(Boolean),image=publicLink(x.image),jobTitle=text(x.jobTitle,180,false,true),sku=text(x.sku,100,false,true),brand=text(x.brand,180,false,true);
 if(new Set(sameAs).size!==sameAs.length)throw Error("Duplicate sameAs links.");
 if(t!=="Person"&&jobTitle||t!=="Product"&&(sku||brand)||t!=="LocalBusiness"&&Object.values(address).some(Boolean)||t==="Product"&&sameAs.length)throw Error("An entity contains fields that do not apply to its selected type.");
 return {type:t,name,sourceRef,description,url,sameAs,image,jobTitle,sku,brand,address};
}
export function parseInput(v:unknown):Input{
 const x=object(v);if(!exact(x,["topic","sections","faqs","comparison","entities","includeFaqSchema","acknowledged"])||x.acknowledged!==true||typeof x.includeFaqSchema!=="boolean"||!Array.isArray(x.sections)||x.sections.length<1||x.sections.length>12||!Array.isArray(x.faqs)||x.faqs.length!==20||!Array.isArray(x.entities)||x.entities.length>5)throw Error("Invalid content brief or missing authorization.");
 const topic=text(x.topic,180,true,true);if(/\[(?:DATA NEEDED|TBD|PLACEHOLDER|CITATION NEEDED)\]/i.test(topic))throw Error("Enter an actual topic.");
 const sections=x.sections.map(v=>{const s=object(v);if(!exact(s,["subject","question","text","sourceRef"]))throw Error("Invalid source section.");return {subject:text(s.subject,180,false,true),question:text(s.question,240,false,true),text:text(s.text,24000),sourceRef:text(s.sourceRef,500,false,true)};});
 if(sections.reduce((n,s)=>n+s.text.length,0)>72000)throw Error("Source exceeds total text limit.");
 const faqs=x.faqs.map(v=>{const f=object(v);if(!exact(f,["answer","sourceRef"]))throw Error("Invalid FAQ answer.");return {answer:text(f.answer,1800),sourceRef:text(f.sourceRef,500,false,true)};});
 const c=object(x.comparison);if(!exact(c,["mode","left","right","rows"])||typeof c.mode!=="string"||!["unknown","not_applicable","provided"].includes(c.mode)||!Array.isArray(c.rows)||c.rows.length>20)throw Error("Invalid comparison.");
 const comparison:Comparison={mode:c.mode as Comparison["mode"],left:text(c.left,180,false,true),right:text(c.right,180,false,true),rows:c.rows.map(v=>{const r=object(v);if(!exact(r,["criterion","left","right","sourceRef"]))throw Error("Invalid comparison row.");return {criterion:text(r.criterion,180,false,true),left:text(r.left,500,false,true),right:text(r.right,500,false,true),sourceRef:text(r.sourceRef,500,false,true)};})};
 if(comparison.mode!=="provided"&&(comparison.left||comparison.right||comparison.rows.length))throw Error("Comparison values require provided mode.");
 return {topic,sections,faqs,comparison,entities:x.entities.map(entity),includeFaqSchema:x.includeFaqSchema,acknowledged:true};
}
