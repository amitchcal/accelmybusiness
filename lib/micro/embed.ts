import {FIELDS,RULES,RESULT_LABELS,parseLogic,type ToolRecord} from "./model";
import {casesMatch} from "./engine";
import {escapeHtml} from "../landing/render";
// Fixed, versioned browser rule implementation. No arbitrary expression or user-provided script.
export const RUNTIME_CORE=String.raw`
function computeRule(l,x){
 function round(n,d){const sign=n<0n?-1n:1n,a=n<0n?-n:n;return Number(sign*((2n*a+d)/(2n*d)));}
 const b=BigInt;
 if(l.kind==="emi"){const p=b(x.principal),n=b(x.months),r=b(x.annualRate),d=120000n;if(r===0n)return round(p,n);const a=(d+r)**n,z=d**n;return round(p*r*a,d*(a-z));}
 if(l.kind==="roi")return round(b(x.revenue-x.cost)*10000n,b(x.cost));
 if(l.kind==="fee")return round(b(x.amount)*b(x.rate)+b(x.fixed)*10000n,10000n);
 if(l.kind!=="package"&&l.kind!=="quiz")throw Error("Unknown rule");
 const s=l.kind==="package"?x.budget:x.need+x.readiness+x.scope;return s<l.low?1:s<l.high?2:3;
}
function readNumber(raw,f){
 const whole=f.unit==="whole";
 if(!(whole?/^\d+$/:/^\d+(?:\.\d{1,2})?$/).test(raw))throw Error("Enter a number with the stated precision.");
 const parts=raw.split("."),v=whole?Number(parts[0]):Number(parts[0])*100+Number((parts[1]||"").padEnd(2,"0"));
 if(!Number.isSafeInteger(v)||v<f.min||v>f.max)throw Error("Input outside declared range.");return v;
}
function formatResult(kind,v){
 if(kind==="emi"||kind==="fee")return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:2,maximumFractionDigits:2}).format(v/100);
 if(kind==="roi")return (v/100).toFixed(2)+"%";
 return (kind==="package"?["Entry","Standard","Premium"]:["Explore","Evaluate","Ready to discuss"])[v-1];
}
`;
const json=(v:unknown)=>JSON.stringify(v).replace(/</g,"\\u003c").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029");
export function exportMicro(tool:ToolRecord){
 if(tool.status!=="verified"||!casesMatch(tool)||!tool.reviewed_by||!tool.reviewed_at||!tool.manual_results||tool.manual_results.length!==3||!tool.test_cases_json.every((c,i)=>tool.manual_results![i]===c.expected))throw new Error("Exact tool version not verified.");
 const logic=parseLogic(tool.logic_json),fields=FIELDS[logic.kind],label=RESULT_LABELS[logic.kind];
 const config={logic,fields};
 const script=`${RUNTIME_CORE}
const config=${json(config)};
const output=document.getElementById("result");
const inputs=document.getElementById("inputs");
for(const f of config.fields){const label=document.createElement("label");label.textContent=f.label;const input=document.createElement("input");input.id=f.key;input.type="text";input.inputMode=f.unit==="whole"?"numeric":"decimal";input.value=String(f.unit==="whole"?f.initial:f.initial/100);label.htmlFor=f.key;inputs.append(label,input);}
function run(){try{const x={};for(const f of config.fields)x[f.key]=readNumber(document.getElementById(f.key).value,f);output.textContent=formatResult(config.logic.kind,computeRule(config.logic,x));}catch(e){output.textContent="Invalid input: "+e.message;}}
document.getElementById("compute").addEventListener("click",run);run();
`;
 const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'"><title>${escapeHtml(logic.title)}</title><style>*{box-sizing:border-box}body{margin:0;background:#f5f7f4;font:16px/1.5 system-ui,sans-serif;color:#17231e}main{max-width:580px;margin:auto;padding:24px}h1{font-size:clamp(1.5rem,5vw,2rem);line-height:1.2}label{display:block;font-weight:600;margin-top:15px}input,button{width:100%;min-height:48px;font:inherit;border-radius:8px;padding:10px}input{border:1px solid #758277;background:white}button{margin-top:20px;background:#164631;border:0;color:white;font-weight:600}input:focus-visible,button:focus-visible{outline:3px solid #a05818}output{display:block;font-size:1.7rem;font-weight:700;overflow-wrap:anywhere;color:#164631}small{display:block;color:#415349}.result{margin-top:18px;background:white;border-radius:12px;padding:14px}</style></head><body><main><h1>${escapeHtml(logic.title)}</h1><p>${escapeHtml(RULES[logic.kind])}</p><div id="inputs"></div><button type="button" id="compute">Calculate</button><div class="result"><small>${escapeHtml(label)}</small><output id="result" aria-live="polite"></output></div><p><small>Illustrative estimate or self-assessment only. No data is stored or sent. Verify inputs and assumptions before relying on results.</small></p></main><script>${script}</script></body></html>`;
 const iframe=`<iframe title="${escapeHtml(logic.title)}" sandbox="allow-scripts" referrerpolicy="no-referrer" style="width:100%;min-height:640px;border:0" srcdoc="${escapeHtml(html)}"></iframe>`;
 return {html,iframe,launchAllowed:false as const,ruleVersion:tool.rule_version,payloadHash:tool.payload_hash};
}
