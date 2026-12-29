import {describe,it,expect} from "vitest";
import {renderLanding,readability} from "../lib/landing/render";
import {launchGate} from "../lib/landing/gate";
import {MANUAL_IDS,parseCommand,parseLandingInput,COMPATIBLE,type LandingDraft} from "../lib/landing/model";
import {landingDraft as d,landingInput} from "./landing-fixture";
describe("US-4.1 draft landing pages and non-overridable launch gate",()=>{
 it("renders locked exact headline, responsive mobile CTA, no nav and inert prefilled phone",()=>{
   const r=renderLanding(d);
   expect(r.html).toContain("<h1>Build a better shop plan</h1>");expect(r.html).not.toContain("<nav");expect(r.html).toContain('class="sticky"');expect(r.html).toContain("min-height:48px");expect(r.html).toContain('type="tel" value="+91"');expect(r.html).toContain("<fieldset disabled>");expect(r.html).not.toContain("<form");expect(r.html).not.toContain("<script");
   expect(r.html).toContain("[TESTIMONIAL NEEDED]");expect(r.html).toContain("[PROOF]");expect(r.html).toContain("[IMAGE NEEDED]");expect(r.html).toContain("before GST");expect(r.launchAllowed).toBe(false);
 });
 it("escapes hostile text across HTML, JSX data string and Elementor widget",()=>{
   const draft={...d,context_json:{...d.context_json,headline:'A & B <script>alert(1)</script>',copy:{...d.context_json.copy,offer:'<img src=x onerror=alert(1)>'}}};
   const r=renderLanding(draft);expect(r.html).toContain("&lt;script&gt;");expect(r.html).not.toContain("<script>");expect(r.html).not.toContain("<img src=x");expect(r.elementor.content[0].elements[0].settings.html).toBe(r.fragment);expect(r.nextPage).toContain(JSON.stringify(r.fragment));
 });
 it("supports five formats with compatibility rules and no made-up video asset",()=>{
   const pairs=Object.entries(COMPATIBLE).flatMap(([f,formats])=>formats.map(format=>[f,format] as const));const seen=new Set<string>();
   for(const [f,format] of pairs){const r=renderLanding({...d,format,context_json:{...d.context_json,funnelType:f as LandingDraft["context_json"]["funnelType"]}});seen.add(format);if(format==="vsl")expect(r.html).toContain("[VIDEO NEEDED]");if(f==="lead_magnet")expect(r.html).not.toContain('class="price"');}
   expect(seen.size).toBe(5);expect(()=>renderLanding({...d,format:"workshop"})).toThrow();
 });
 it("produces a real readability estimate and refuses to label short or non-English samples as pass",()=>{
   const r=renderLanding(d);expect(r.reading.words).toBeGreaterThan(20);expect(r.reading.grade).toBeGreaterThanOrEqual(5);expect(r.reading.grade).toBeLessThanOrEqual(7);expect(r.reading.pass).toBe(true);
   expect(readability("Easy.").pass).toBe(false);expect(readability("বাংলা ভাষা।").pass).toBe(false);
 });
 it("creates exactly 60 distinct launch points and manual confirmations cannot remove blocked items",()=>{
   const g=launchGate(d),all=launchGate(d,Array.from({length:60},(_,i)=>i+1));
   expect(g.points).toHaveLength(60);expect(new Set(g.points.map(p=>p.id)).size).toBe(60);
   expect(g.points.filter(p=>p.status==="manual").map(p=>p.id)).toEqual([...MANUAL_IDS]);
   expect(all.attested).toBe(MANUAL_IDS.length);expect(all.blocked).toBe(g.blocked);expect(all.launchAllowed).toBe(false);expect(g.points.find(p=>p.id===31)?.status).toBe("pass");
 });
 it("never exports source notes or real integrations and uses Elementor document/container/widget data",()=>{
   const r=renderLanding(d);expect(r.elementor).toMatchObject({type:"page",version:"0.4",content:[{elType:"container",elements:[{elType:"widget",widgetType:"html"}]}]});expect(r.html).not.toContain(landingInput.brainHash);expect(r.html).toContain('noindex,nofollow');expect(r.externalInference).toBe(false);
 });
 it("rejects extra input fields, detectable PII and attempted override of automatic review points",()=>{
   expect(()=>parseLandingInput({...landingInput,headline:"Altered"})).toThrow();
   expect(()=>parseLandingInput({...landingInput,copy:{...landingInput.copy,faq:"fake@example.test"}})).toThrow();
   expect(()=>parseCommand({operation:"generate",input:landingInput,privacyReviewed:false})).toThrow();
   const review={operation:"review",draftId:d.id,expectedHash:d.payload_hash,confirmedIds:[5,20],acknowledged:true};expect(()=>parseCommand(review)).toThrow();expect(()=>parseCommand({...review,confirmedIds:[5,5]})).toThrow();
   expect(parseCommand({...review,confirmedIds:[6,5]})).toMatchObject({confirmedIds:[5,6]});
 });
});
