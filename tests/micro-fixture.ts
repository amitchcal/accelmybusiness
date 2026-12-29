import type {Kind,Logic,ToolRecord} from "../lib/micro/model";
import {cases} from "../lib/micro/engine";
export function logic(kind:Kind):Logic{return {title:"Fictional "+kind+" tool",kind,low:kind==="package"?100000:kind==="quiz"?4:0,high:kind==="package"?500000:kind==="quiz"?8:0};}
export function record(kind:Kind,verified=true):ToolRecord{
 const l=logic(kind),c=cases(l);
 return {id:"60000000-0000-0000-0000-000000000009",created_at:"2026-12-30T00:00:00Z",created_by:"30000000-0000-0000-0000-000000000001",rule_version:1,logic_json:l,test_cases_json:c,payload_hash:"d".repeat(64),status:verified?"verified":"pending_review",reviewed_at:verified?"2026-12-30T00:01:00Z":null,reviewed_by:verified?"30000000-0000-0000-0000-000000000001":null,manual_results:verified?c.map(x=>x.expected):null};
}
