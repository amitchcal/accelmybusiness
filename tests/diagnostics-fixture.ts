import {initialChecks,type Input,type Source} from "../lib/diagnostics/model";
import {calculateSheet} from "../lib/economics/sheet";
import {sample} from "./economics-fixture";
export const diagSource:Source={sheet:{id:"60000000-0000-0000-0000-000000000001",created_at:"2026-12-28T00:00:00Z",input_json:sample,result_json:calculateSheet(sample)},economicsHash:"a".repeat(64)};
export function performance(ad="A1",audience="cold",change=true){
 const head="date,ad_alias,audience,spend_inr,impressions,link_clicks,video_3s,video_15s,landing_page_views,leads,customers";
 return [head,...Array.from({length:7},(_,i)=>{const late=change&&i>3;return ["2026-12-"+(21+i),ad,audience,late?200:100,1000,late?50:100,late?100:300,late?25:150,late?20:80,late?1:10,late?0:1].join(",");})].join("\n");
}
export const diagInput=():Input=>({economicsId:diagSource.sheet.id,metaCsv:performance(),googleCsv:"",frequencyCsv:"platform,ad_alias,window_start,window_end,frequency\nmeta,A1,2026-12-21,2026-12-27,3.001",eventCsv:"event_name,event_alias,source\nLead,E1,browser\nLead,E1,server",checks:initialChecks(),businessRevenuePaise:500000,businessMediaPaise:100000,acknowledged:true});
