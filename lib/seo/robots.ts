type Rule={allow:boolean;path:string};
type Group={agents:string[];rules:Rule[]};
export type RobotDecision="allowed"|"blocked"|"unknown";
// Bounded, conservative interpretation for simple public URLs. Unknown on unsupported encoding.
export function robotDecision(status:number|null,body:string|null,agent:string,path:string):RobotDecision{
 if(status===404||status===410)return "allowed";
 if(status!==200||body===null||body.length>100000||/<html\b|<!doctype\s+html/i.test(body))return "unknown";
 const groups:Group[]=[];let g:Group|null=null;let started=false;
 for(const line of body.replace(/^\uFEFF/,"").split(/\r?\n/)){
   const clean=line.split("#")[0].trim();if(!clean)continue;
   const match=/^([^:]+):\s*(.*)$/.exec(clean);if(!match)continue;
   const k=match[1].trim().toLowerCase(),v=match[2].trim();
   if(k==="user-agent"){
     if(!g||started){g={agents:[],rules:[]};groups.push(g);started=false;}
     if(v)g.agents.push(v.toLowerCase());
   }else if(g&&(k==="allow"||k==="disallow")){started=true;if(v)g.rules.push({allow:k==="allow",path:v});}
 }
 const exact=groups.filter(g=>g.agents.includes(agent.toLowerCase())),selected=exact.length?exact:groups.filter(g=>g.agents.includes("*"));
 // Percent-encoded/non-ASCII paths require full RFC 9309 octet normalization. Fail closed.
 if(/[%\u0080-\uffff]/.test(path)||selected.some(g=>g.rules.some(r=>/[%\u0080-\uffff]/.test(r.path))))return "unknown";
 let best=-1,allowed=true;
 for(const r of selected.flatMap(g=>g.rules)){
   if(!r.path.startsWith("/"))continue;
   const terminal=r.path.endsWith("$"),raw=terminal?r.path.slice(0,-1):r.path;
   // Wildcard matching with bounded backtracking (no untrusted regular expressions).
   const parts=raw.split("*"),first=parts.shift()!;
   if(!path.startsWith(first))continue;
   let pos=first.length,matched=true;
   for(let i=0;i<parts.length;i++){const p=parts[i];if(i===parts.length-1&&terminal){const end=path.length-p.length;if(end<pos||!path.endsWith(p)){matched=false;break;}pos=path.length;}else{const j=path.indexOf(p,pos);if(j<0){matched=false;break;}pos=j+p.length;}}
   if(!matched||terminal&&pos!==path.length)continue;
   const specificity=r.path.replace(/[*$]/g,"").length;
   if(specificity>best||specificity===best&&r.allow){best=specificity;allowed=r.allow;}
 }
 return allowed?"allowed":"blocked";
}
