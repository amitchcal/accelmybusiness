import {reply,sameOrigin} from "../workspaces/http";
import {parseSkillCommand,parseValues,uuid,type SkillCommand,type SkillList,type SaveResult,type PrepareResult,type Template} from "./model";
import {buildSkillRun} from "./run";
export type SkillSession={kind:"ready";list(w:string):Promise<SkillList|null>;save(w:string,id:string|null,revision:number|null,t:Template):Promise<SaveResult|null>;prepare(w:string,id:string):Promise<PrepareResult|null>}|{kind:"unauthenticated"|"unconfigured"};
export async function skillRequest(req:Request,s:SkillSession,w:string,env:Record<string,string|undefined>={}){
 if(s.kind==="unconfigured")return reply({error:"Workspace service is not configured."},503);
 if(s.kind!=="ready")return reply({error:"Sign in required."},401);
 if(!uuid.test(w))return reply({error:"Skill not found."},404);
 try{
   if(req.method==="GET"){const data=await s.list(w);return data?reply(data):reply({error:"Skill not found."},404);}
   if(req.method!=="POST")return reply({error:"Method not allowed."},405);
   if(!sameOrigin(req))return reply({error:"Invalid request origin."},403);
   if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"Expected JSON."},415);
   let c:SkillCommand;
   try{const body=await req.text();if(body.length>250000)return reply({error:"Skill request too large."},413);c=parseSkillCommand(JSON.parse(body));}
   catch(e){return reply({error:e instanceof SyntaxError?"Invalid JSON.":e instanceof Error?e.message:"Invalid request."},400);}
   if(c.operation==="run"){
     const r=await s.prepare(w,c.skillId);
     if(!r)return reply({error:"Skill not found."},404);
     if(r.outcome==="no_active_brain")return reply({error:"Publish the client's Business Brain before running a skill."},409);
     if(r.prepared.skill.revision!==c.revision)return reply({error:"Skill revision changed. Reload before running."},409);
     let values:Record<string,string>;try{values=parseValues(c.values,r.prepared.skill.variables_json);}catch(e){return reply({error:e instanceof Error?e.message:"Invalid values."},400);}
     return reply({run:buildSkillRun(r.prepared,values,env)});
   }
   const r=await s.save(w,c.operation==="create"?null:c.skillId,c.operation==="create"?null:c.revision,c.template);
   if(!r)return reply({error:"Skill not found."},404);
   if(r.outcome==="conflict")return reply({error:"Skill changed. Reload before editing."},409);
   return reply({skill:r.skill},c.operation==="create"?201:200);
 }catch{return reply({error:"Skill service unavailable."},503);}
}
