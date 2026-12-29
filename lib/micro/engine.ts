import {parseLogic,parseValues,type Logic,type Values,type Case,type Kind,type ToolRecord} from "./model";
const round=(n:bigint,d:bigint)=>{const sign=n<0n?-1n:1n,abs=n<0n?-n:n;return Number(sign*((2n*abs+d)/(2n*d)));};
export function compute(raw:Logic,v:Values):number{
 const l=parseLogic(raw),x=parseValues(l,v),b=BigInt;
 if(l.kind==="emi"){const p=b(x.principal),n=b(x.months),r=b(x.annualRate),d=120000n;if(r===0n)return round(p,n);const a=(d+r)**n,z=d**n;return round(p*r*a,d*(a-z));}
 if(l.kind==="roi")return round(b(x.revenue-x.cost)*10000n,b(x.cost));
 if(l.kind==="fee")return round(b(x.amount)*b(x.rate)+b(x.fixed)*10000n,10000n);
 const score=l.kind==="package"?x.budget:x.need+x.readiness+x.scope;return score<l.low?1:score<l.high?2:3;
}
export function arithmetic(l:Logic,x:Values){
 const result=compute(l,x);
 if(l.kind==="emi")return x.annualRate===0?`round(${x.principal} paise ÷ ${x.months}) = ${result} paise`:`round(${x.principal} × ${x.annualRate} × (120000 + ${x.annualRate})^${x.months} ÷ (120000 × ((120000 + ${x.annualRate})^${x.months} − 120000^${x.months}))) = ${result} paise`;
 if(l.kind==="roi")return `round((${x.revenue} − ${x.cost}) × 10000 ÷ ${x.cost}) = ${result} basis points`;
 if(l.kind==="fee")return `round((${x.amount} × ${x.rate} + ${x.fixed} × 10000) ÷ 10000) = ${result} paise`;
 const score=l.kind==="package"?x.budget:x.need+x.readiness+x.scope;
 return `${l.kind==="quiz"?x.need+" + "+x.readiness+" + "+x.scope+" = ":"Budget = "}${score}; compare with ${l.low} and ${l.high} → band ${result}`;
}
const quizInputs=(n:number):Values=>({need:Math.min(n,4),readiness:Math.min(Math.max(n-4,0),4),scope:Math.max(n-8,0)});
export function cases(raw:Logic):Case[]{
 const l=parseLogic(raw);
 const inputs:Values[]=l.kind==="emi"?[{principal:120000,annualRate:0,months:12},{principal:10000000,annualRate:1200,months:12},{principal:100000,annualRate:1200,months:1}]
 :l.kind==="roi"?[{cost:100000,revenue:100000},{cost:100000,revenue:150000},{cost:100000,revenue:50000}]
 :l.kind==="fee"?[{amount:0,rate:500,fixed:0},{amount:100000,rate:250,fixed:1000},{amount:1,rate:5000,fixed:0}]
 :l.kind==="package"?[{budget:l.low-1},{budget:l.low},{budget:l.high}]
 :[quizInputs(l.low-1),quizInputs(l.low),quizInputs(l.high)];
 return inputs.map((x,i)=>({id:"case-"+(i+1),inputs:x,expected:compute(l,x)}));
}
export function casesMatch(tool:ToolRecord){
 try{const expected=cases(tool.logic_json);return tool.rule_version===1&&tool.test_cases_json.length===3&&expected.every((e,i)=>{const a=tool.test_cases_json[i];return a.id===e.id&&a.expected===e.expected&&Object.keys(a.inputs).length===Object.keys(e.inputs).length&&Object.entries(e.inputs).every(([k,v])=>a.inputs[k]===v);});}catch{return false;}
}
export function formatResult(kind:Kind,value:number){
 if(kind==="emi"||kind==="fee")return new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",minimumFractionDigits:2,maximumFractionDigits:2}).format(value/100);
 if(kind==="roi")return (value/100).toFixed(2)+"%";
 return (kind==="package"?["Entry","Standard","Premium"]:["Explore","Evaluate","Ready to discuss"])[value-1]??"Invalid band";
}
