import {validRSA,type Plan,type Export} from "./model";
type Cell=string|number;
type Row=Cell[];
// RFC-style CSV escaping plus spreadsheet formula guard. Actual values are already restricted by the validated planner.
export function csv(rows:Row[]):string{
 return rows.map(row=>row.map(v=>{let t=String(v);if(/^[\s\uFEFF]*[=+@-]/.test(t)||/^[\t\r\n]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"';}).join(",")).join("\r\n")+"\r\n";
}
export function offlineTemplate(conversionName:"Qualified lead"|"Converted lead"){
 // A zero-record template. Fixed '+' in timezone parameter is template metadata, not an executable formula.
 return 'Parameters:TimeZone=+0530\r\nGoogle Click ID,Conversion Name,Conversion Time,Conversion Value,Conversion Currency\r\n';
}
export function exportSearch(approved:Extract<Export,{outcome:"ok"}>){
 const p=approved.plan,r=p.result_json;
 if(approved.humanApprovalRecorded!==true||approved.launchAllowed!==false||p.template_version!==1||r.launchAllowed!==false||r.groups.length===0||!r.groups.every(g=>validRSA(g.rsa)))throw Error("Exact reviewed plan is not exportable.");
 // Separate files for single entities; campaign creation needs live account-specific budget, bid, geo and conversion settings.
 const groups:Row[]=[["Campaign","Ad group","Ad group status"]];
 const keywords:Row[]=[["Campaign","Ad group","Keyword","Criterion Type","Status"]];
 const ads:Row[]=[["Campaign","Ad group","Ad type","Ad status","Final URL","Final URL suffix",...Array.from({length:15},(_,i)=>"Headline "+(i+1)),...Array.from({length:4},(_,i)=>"Description "+(i+1))]];
 const negatives:Row[]=[["Campaign","Keyword","Criterion Type"]];
 for(const g of r.groups){
 groups.push([r.campaign,g.name,"Paused"]);
 for(const k of g.keywords)for(const match of k.matchTypes)keywords.push([r.campaign,g.name,k.term,match.toLowerCase(),"Paused"]);
 ads.push([r.campaign,g.name,"Responsive search ad","Paused",r.landingUrl,r.suffix,...g.rsa.headlines,...g.rsa.descriptions]);
 }
 for(const n of r.negativeKeywords)negatives.push([r.campaign,n.term,"negative phrase"]);
 return {payloadHash:p.payload_hash,approvalId:approved.approvalId,launchAllowed:false,complianceVerified:false,files:[
 {name:"google-search-ad-groups.csv",content:csv(groups)},{name:"google-search-keywords.csv",content:csv(keywords)},{name:"google-search-rsa.csv",content:csv(ads)},{name:"google-search-negative-keywords.csv",content:csv(negatives)},
 {name:"weekly-qualified-lead-template.csv",content:offlineTemplate("Qualified lead")},{name:"weekly-converted-lead-template.csv",content:offlineTemplate("Converted lead")}
 ]};
}
