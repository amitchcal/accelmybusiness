import {uuid,hashPattern} from "../approvals/model";
export type Nap={name:string;address:string;phone:string};
export type Profile=Nap&{mode:"storefront"|"service_area";description:string;services:string[];qa:{question:string;answer:string}[];directories:(Nap&{directory:string})[];photos:string[];reviewLink:string;publicOnly:boolean};
export type EventInput={kind:"job"|"review";ref:string;rating:number|null;topic:string;optIn:boolean;consentRef:string};
export type Score={checks:Record<string,boolean>;completed:number;total:number;month:string;directories:{directory:string;status:"match"|"mismatch"|"unknown"}[]};
export type SavedProfile={id:string;version:number;payload_hash:string;input_json:Profile;score:Score};
export type EventRecord={id:string;event_kind:string;event_ref:string;draft:string|null;blocked_reason:string|null;approval_id:string|null;approvalStatus:string|null};
export type State={workspaceName:string;role:string;profile:SavedProfile|null;events:EventRecord[]};
export type Mutation={outcome:"ok"|"invalid"|"conflict"};
export type Command={operation:"profile"|"event";requestKey:string;expectedHash:string|null;input:unknown};
export function parseCommand(raw:unknown):Command{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid command.");
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).length!==4||!["profile","event"].includes(String(x.operation))||typeof x.requestKey!=="string"||!uuid.test(x.requestKey)||!(x.expectedHash===null||typeof x.expectedHash==="string"&&hashPattern.test(x.expectedHash))||!x.input||typeof x.input!=="object"||Array.isArray(x.input))throw Error("Invalid command or profile reference.");
 return x as Command;
}
export const emptyProfile:Profile={mode:"storefront",name:"",address:"",phone:"",description:"",services:[],qa:[],directories:[],photos:[],reviewLink:"",publicOnly:false};
export const CHECKS:Record<string,string>={nap:"Public NAP",description:"Business description",services:"Services",qa:"Questions & answers",monthlyPhoto:"Current month photo log",reviewLink:"Google review link",directoryConsistency:"Observed directory consistency"};
