import {uuid,hashPattern} from "../approvals/model";
export type Input={orderRef:string;netPaise:number;gstBps:number;supplierState:string;supplyState:string;description:string;sellerLabel:string;analyticsConsentRef:string;testAttested:boolean;checkoutKind:"checkout"|"payment_link"};
export type Artifact={id:string;invoice_draft:Record<string,unknown>;receipt_draft:Record<string,unknown>;capi_payload:Record<string,unknown>|null;capi_blocked_reason:string|null;payload_hash:string;rehearsal_state:string};
export type Order={id:string;lead_id:string;razorpay_order_id:string;razorpay_payment_id:string|null;amount_paise:number;gst_amount_paise:number;status:string;payment_mode:"test";order_input:Input;order_hash:string;captured_at:string|null;capi_event_id:string|null;capi_sent_at:null;artifact:Artifact|null};
export type State={workspaceName:string;role:string;orders:Order[];leads:{id:string;email:string|null;phone:string|null;stage:string}[]};
export type Mutation={outcome:string};
export type Command={operation:"register";lead:string;requestKey:string;input:unknown}|{operation:"rehearse";payment:string;hash:string;checked:true};
export function parseCommand(raw:unknown):Command{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid command.");
 const x=raw as Record<string,unknown>,n=Object.keys(x).length;
 if(x.operation==="register"&&n===4&&typeof x.lead==="string"&&uuid.test(x.lead)&&typeof x.requestKey==="string"&&uuid.test(x.requestKey)&&x.input&&typeof x.input==="object"&&!Array.isArray(x.input))return x as Command;
 if(x.operation==="rehearse"&&n===4&&typeof x.payment==="string"&&uuid.test(x.payment)&&typeof x.hash==="string"&&hashPattern.test(x.hash)&&x.checked===true)return x as Command;
 throw Error("Invalid command.");
}
export function taxPreview(net:number,bps:number){if(!Number.isSafeInteger(net)||net<1||net>999999999||![0,500,1200,1800,2800].includes(bps))return null;const gst=Number((BigInt(net)*BigInt(bps)+5000n)/10000n);return {net,gst,total:net+gst};}
export function rupeesToPaise(s:string){if(!/^\d{1,7}(\.\d{1,2})?$/.test(s))return null;const [whole,fraction=""]=s.split(".");const n=Number(whole)*100+Number(fraction.padEnd(2,"0"));return n>0&&n<=999999999?n:null;}
