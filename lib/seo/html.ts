// Bounded static HTML inspection; not a browser or complete HTML/CSS parser.
type Tag={name:string;attrs:Record<string,string>;closing:boolean};
function attrs(s:string){
 const out:Record<string,string>=Object.create(null);
 const re=/([^\s=/'"<>\x00-\x1f]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>\x60]+)))?/g;
 for(const m of s.matchAll(re)){const key=m[1].toLowerCase();if(!Object.hasOwn(out,key))out[key]=m[2]??m[3]??m[4]??"";}
 return out;
}
function decode(s:string){return s.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[0-9a-f]{1,6});/gi,v=>{
 const k=v.slice(1,-1).toLowerCase(),map:Record<string,string>={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "};
 if(k[0]==="#"){const n=k[1]==="x"?parseInt(k.slice(2),16):Number(k.slice(1));return n>0&&n<=0x10ffff?String.fromCodePoint(n):" ";}return map[k]??" ";
 });}
const words=(s:string)=>decode(s).match(/[\p{L}\p{N}]+/gu)?.length??0;
export function analyzeHtml(html:string,url:string){
 const tags:Tag[]=[];let bodyText="",title="",h1=0,h2=0,hasBody=false,body=false,hiddenDepth=0,heading=false;
 const schema:{valid:number;invalid:number;unsupported:number;incomplete:number;types:string[]}={valid:0,invalid:0,unsupported:0,incomplete:0,types:[]};
 const stack:{name:string;hidden:boolean}[]=[];
 const voids=new Set(["area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"]);
 const lower=html.replace(/[A-Z]/g,c=>c.toLowerCase());let pos=0,tagCount=0;
 const pushText=(t:string)=>{if(heading)title+=t;if(body&&!hiddenDepth)bodyText+=" "+t;};
 while(pos<html.length){
   const start=html.indexOf("<",pos);if(start<0){pushText(html.slice(pos));break;}
   pushText(html.slice(pos,start));
   if(html.startsWith("<!--",start)){const end=html.indexOf("-->",start+4);if(end<0)break;pos=end+3;continue;}
   if(!/^<(?:\/?[a-zA-Z]|!)/.test(html.slice(start,start+3))){pushText("<");pos=start+1;continue;}
   let end=start+1,quote="";
   for(;end<html.length;end++){const c=html[end];if(quote){if(c===quote)quote="";}else if(c==="'"||c==='"')quote=c;else if(c===">")break;}
   if(end===html.length)break;
   const raw=html.slice(start,end+1);pos=end+1;if(raw.startsWith("<!"))continue;
   if(++tagCount>20000)throw Error("HTML exceeds the static inspection tag limit.");
   const p=/^<(\/?)([\w:-]+)([\s\S]*?)>$/.exec(raw);if(!p)continue;
   const closing=!!p[1],name=p[2].toLowerCase(),a=attrs(p[3]);
   if(!closing&&["script","style","template","textarea"].includes(name)){
     let end=lower.indexOf("</"+name,pos);while(end>=0&&!/[\s>\/]/.test(lower[end+name.length+2]??""))end=lower.indexOf("</"+name,end+2);const content=html.slice(pos,end<0?html.length:end);
     if(name==="script"&&a.type?.toLowerCase().trim()==="application/ld+json"){
       try{
         const root:unknown=JSON.parse(content);const nodes=Array.isArray(root)?root:root&&typeof root==="object"&&Array.isArray((root as Record<string,unknown>)["@graph"])?(root as {"@graph":unknown[]})["@graph"]:[root];
         const context=root&&typeof root==="object"&&!Array.isArray(root)?(root as Record<string,unknown>)["@context"]:undefined;
         const schemaCtx=(x:unknown)=>typeof x==="string"&&/^https?:\/\/schema\.org\/?$/i.test(x);
         if(!nodes.length||nodes.length>100)throw Error("Invalid graph");
         for(const n of nodes){
           if(!n||typeof n!=="object"||Array.isArray(n))throw Error("Invalid node");
           const node=n as Record<string,unknown>,t=node["@type"],types=Array.isArray(t)?t:[t];
           if(!types.length||types.some(t=>typeof t!=="string"||!/^([A-Za-z][A-Za-z0-9]{0,59}|https?:\/\/schema\.org\/[A-Za-z][A-Za-z0-9]{0,59})$/.test(t)))throw Error("Invalid type");
           if(!schemaCtx(node["@context"]??context)){schema.unsupported++;continue;}
           schema.valid++;
           const text=(value:unknown)=>typeof value==="string"&&value.trim().length>0;
           const required:Record<string,string[]>={Organization:["name"],LocalBusiness:["name","address"],Person:["name"],Product:["name"],Article:["headline"],BlogPosting:["headline"],WebPage:["name"]};
           let incomplete=false;
           for(const type of types as string[]){
             if(!schema.types.includes(type)&&schema.types.length<50)schema.types.push(type);
             const local=type.split("/").pop()!;
             if(Object.hasOwn(required,local)&&required[local].some(field=>field==="address"?!(text(node[field])||node[field]&&typeof node[field]==="object"):!text(node[field])))incomplete=true;
             if(local==="FAQPage"){
               const q=node.mainEntity;
               if(!Array.isArray(q)||!q.length||q.some(q=>!q||typeof q!=="object"||q["@type"]!=="Question"||!text(q.name)||!q.acceptedAnswer||q.acceptedAnswer["@type"]!=="Answer"||!text(q.acceptedAnswer.text)))incomplete=true;
             }
           }
           if(incomplete)schema.incomplete++;
         }
       }catch{schema.invalid++;}
     }
     if(end<0)break;const close=lower.indexOf(">",end);if(close<0)break;pos=close+1;continue;
   }
   if(closing){
     if(name==="title")heading=false;if(name==="body")body=false;
     let i=stack.length-1;while(i>=0&&stack[i].name!==name)i--;
     if(i>=0){for(const t of stack.splice(i))if(t.hidden)hiddenDepth--;}
     continue;
   }
   if(name==="body"){body=true;hasBody=true;}if(name==="title")heading=true;
   const hidden=Object.hasOwn(a,"hidden")||/display\s*:\s*none|visibility\s*:\s*hidden/i.test(a.style??"")||name==="head"||name==="svg";
   if(!voids.has(name)&&!raw.endsWith("/>")){if(stack.length>200)throw Error("HTML exceeds the static inspection nesting limit.");stack.push({name,hidden});if(hidden)hiddenDepth++;}
   if(body&&!hiddenDepth){if(name==="h1")h1++;if(name==="h2")h2++;}
   if(!body&&["meta","link","title","html"].includes(name))tags.push({name,attrs:a,closing:false});
 }
 const meta=(name:string)=>tags.filter(t=>t.name==="meta"&&t.attrs.name?.toLowerCase()===name).map(t=>decode(t.attrs.content??""));
 const canonicals=tags.filter(t=>t.name==="link"&&(t.attrs.rel??"").toLowerCase().split(/\s+/).includes("canonical")).map(t=>decode(t.attrs.href??""));
 const canonState=canonicals.length===0?"missing":canonicals.length!==1?"multiple":(()=>{try{const u=new URL(canonicals[0],url);return !canonicals[0].trim()||u.protocol!=="https:"||u.username||u.password||u.hash?"invalid":u.href===url?"self":"different";}catch{return "invalid";}})();
 return {hasBody,words:words(bodyText),titleWords:words(title),h1,h2,description:meta("description").filter(x=>x.trim()).length,canonical:canonState,robotsMeta:[...meta("robots"),...meta("googlebot")],schema};
}
