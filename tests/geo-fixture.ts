import {emptyEntity,emptyFaq,emptyComparison,type Input} from "../lib/geo/model";
export const topic="Appointment software";
const sentence="Appointment software in this fictional example lets a customer pick an available time and gives the operator a single booking view.";
export const sampleText=Array.from({length:10},(_,i)=>i===0?"Appointment software displays 12 sample booking slots in this fictional example and lets the operator review the schedule before confirming.":sentence).join(" ");
export const sourceRef="Fictional demo source, page 1";
export function geoInput(complete=false):Input{
 const o=emptyEntity("Organization");
 const input:Input={topic,sections:[{subject:topic,question:"What does appointment software do?",text:sampleText,sourceRef}],faqs:Array.from({length:20},(_,i)=>complete?{answer:"Appointment software answer for fictional test "+(i+1)+".",sourceRef}:emptyFaq()),comparison:complete?{mode:"provided",left:"Demo A",right:"Demo B",rows:[{criterion:"Sample slots",left:"12",right:"14",sourceRef}]}:emptyComparison(),entities:complete?[{...o,name:"Demo Organization",sourceRef,url:"https://client.example.com/",sameAs:["https://profiles.example.com/demo"]}]:[],includeFaqSchema:true,acknowledged:true};
 return input;
}
