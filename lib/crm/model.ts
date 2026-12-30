import {uuid} from "../approvals/model";
export const SOURCES=["website","meta","whatsapp","razorpay"] as const;
export const STAGES=["new","contacted","qualified","proposal","won","lost"] as const;
export type Source=typeof SOURCES[number];
export type Lead={id:string;created_at:string;phone:string|null;email:string|null;score:string|null;stage:string;crm_assignee:string|null;crm_score_json:{rating:string;points:number;intent:string;humanRequired:boolean;escalation:string}|null;crm_last_source:Source|null;crm_updated_at:string|null;crm_needs_human:boolean;utm_source:string|null;utm_medium:string|null;utm_campaign:string|null;utm_content:string|null;utm_term:string|null;gclid:string|null};
export type Alert={id:string;created_at:string;lead_id:string|null;assigned_to:string|null;kind:string;acknowledged_at:string|null};
export type Event={id:string;created_at:string;source:Source;event_ref:string;lead_id:string|null;outcome:string;attribution:Record<string,string>;score_json:Lead["crm_score_json"]};
export type State={workspaceName:string;role:string;config:{enabled:boolean;sources:Source[];configuredAt?:string};leads:Lead[];alerts:Alert[];events:Event[];leadCount:number;pendingAlerts:number};
export type Mutation={outcome:string;secret?:string};
export type Command={operation:"configure";sources:Source[]}|{operation:"disable"}|{operation:"move";lead:string;expected:string;stage:string}|{operation:"ack";alert:string};
export function parseCommand(raw:unknown):Command{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid command.");
 const c=raw as Record<string,unknown>,n=Object.keys(c).length;
 if(c.operation==="configure"&&n===2&&Array.isArray(c.sources)&&c.sources.length>0&&c.sources.length<=4&&new Set(c.sources).size===c.sources.length&&c.sources.every(s=>SOURCES.includes(s as Source)))return c as Command;
 if(c.operation==="disable"&&n===1)return {operation:"disable"};
 if(c.operation==="move"&&n===4&&typeof c.lead==="string"&&uuid.test(c.lead)&&typeof c.expected==="string"&&c.expected.length<=80&&typeof c.stage==="string"&&STAGES.includes(c.stage as typeof STAGES[number]))return c as Command;
 if(c.operation==="ack"&&n===2&&typeof c.alert==="string"&&uuid.test(c.alert))return c as Command;
 throw Error("Invalid command.");
}
