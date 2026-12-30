import {uuid,hashPattern} from "../approvals/model";
export const CHANNELS=["whatsapp","email","sms"] as const;
export const EXIT_KINDS=["reply","stop","payment","anger","refund"] as const;
export type Step={channel:typeof CHANNELS[number];offsetHours:number;category:"utility"|"marketing";body:string;templateRef:string;evidenceRef:string;entityId:string;header:string;contentId:string};
export type Input={name:string;steps:Step[];emailAuthRef:string;authorized:boolean};
export type Template={id:string;input_json:Input;payload_hash:string;status:string};
export type Sequence={id:string;lead_id:string;template_id:string;status:string;touch_count:number;next_due_at:string|null;exit_reason:string|null};
export type Lead={id:string;phone:string|null;email:string|null;stage:string;drip_status:string;crm_needs_human:boolean;unsubscribed_at:string|null;service_window_open:boolean};
export type Exit={id:string;lead_id:string;kind:string;channel:string;source:string;event_ref:string;assigned_to:string|null;handoff_ack_at:string|null};
export type Message={id:string;drip_id:string;touch_number:number;channel:string;status:string;created_at:string};
export type State={workspaceName:string;role:string;actor:string;templates:Template[];sequences:Sequence[];leads:Lead[];exits:Exit[];messages:Message[]};
export type Mutation={outcome:string};
export type Command={operation:"create";requestKey:string;input:unknown}|{operation:"review";template:string;hash:string;decision:"approve"|"reject";checked:true}|{operation:"enroll";lead:string;template:string;hash:string;consent:Record<string,string>}|{operation:"exit";lead:string;ref:string;kind:string;channel:string}|{operation:"simulate";sequence:string;expected:number}|{operation:"ack";event:string};
const isId=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v),isHash=(v:unknown):v is string=>typeof v==="string"&&hashPattern.test(v);
export function parseCommand(raw:unknown):Command{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid command.");
 const x=raw as Record<string,unknown>,n=Object.keys(x).length;
 if(x.operation==="create"&&n===3&&isId(x.requestKey)&&x.input&&typeof x.input==="object"&&!Array.isArray(x.input))return x as Command;
 if(x.operation==="review"&&n===5&&isId(x.template)&&isHash(x.hash)&&["approve","reject"].includes(String(x.decision))&&x.checked===true)return x as Command;
 if(x.operation==="enroll"&&n===5&&isId(x.lead)&&isId(x.template)&&isHash(x.hash)&&x.consent&&typeof x.consent==="object"&&!Array.isArray(x.consent))return x as Command;
 if(x.operation==="exit"&&n===5&&isId(x.lead)&&typeof x.ref==="string"&&/^[A-Za-z0-9_:-]{1,128}$/.test(x.ref)&&EXIT_KINDS.includes(x.kind as typeof EXIT_KINDS[number])&&["whatsapp","email","sms","payment"].includes(String(x.channel)))return x as Command;
 if(x.operation==="simulate"&&n===3&&isId(x.sequence)&&typeof x.expected==="number"&&Number.isInteger(x.expected)&&x.expected>=0&&x.expected<=6)return x as Command;
 if(x.operation==="ack"&&n===2&&isId(x.event))return x as Command;
 throw Error("Invalid command.");
}
export const emptyInput:Input={name:"",emailAuthRef:"",authorized:false,steps:[0,24,48,72,120,168,240].map((offsetHours,i)=>({offsetHours,channel:CHANNELS[i%3],category:"marketing",body:"",templateRef:"",evidenceRef:"",entityId:"",header:"",contentId:""}))};
