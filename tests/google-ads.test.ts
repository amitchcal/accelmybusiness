import {describe,it,expect} from "vitest";
import {parseInput,parseCommand,parseLines,validRSA,NEGATIVES} from "../lib/google-ads/model";
import {csv,offlineTemplate} from "../lib/google-ads/export";
import {googleInput} from "./google-ads-fixture";
describe("US-5.2 source validation and CSV safety",()=>{
 it("validates source fields and rejects sensitive or unsafe landing URLs, extra keys and malformed keywords",()=>{
  expect(parseInput(googleInput)).toEqual(googleInput);
  for(const landingUrl of ["http://example.test","https://a.test?email=x","https://a.test/#fragment","https://user:password@a.test","https://127.0.0.1","javascript:alert(1)"])expect(()=>parseInput({...googleInput,landingUrl})).toThrow();
  for(const seeds of [["=cmd"],["contact 9876543210"],["customer@example.test"],[],["a"],["a b c d e f g h i j k"]])expect(()=>parseInput({...googleInput,seeds})).toThrow();
  expect(()=>parseInput({...googleInput,privacyReviewed:false})).toThrow();
  expect(()=>parseInput({...googleInput,negativeCategories:["jobs","jobs"]})).toThrow();
  expect(()=>parseInput({...googleInput,approved:true})).toThrow();
 });
 it("parses nonblank lines and has India-specific editable candidate categories",()=>{expect(parseLines(" a \r\n\n b ")).toEqual(["a","b"]);expect(NEGATIVES.jobs).toContain("naukri");expect(NEGATIVES.free).toContain("muft");});
 it("enforces unique exactly 15/4 ASCII English copy and limits",()=>{
 const r={headlines:Array.from({length:15},(_,i)=>"Headline "+i),descriptions:Array.from({length:4},(_,i)=>"Description "+i),callouts:[],sitelinkSuggestions:[],assetStatus:"verification_required" as const};
 expect(validRSA(r)).toBe(true);expect(validRSA({...r,headlines:["a".repeat(31),...r.headlines.slice(1)]})).toBe(false);expect(validRSA({...r,descriptions:["a".repeat(91),...r.descriptions.slice(1)]})).toBe(false);expect(validRSA({...r,headlines:Array(15).fill("test")})).toBe(false);
 });
 it("escapes commas, quotes and formula prefixes in CSV, empty offline templates have IST metadata and no fake data",()=>{
 expect(csv([["a,b",'a"b',"=1+1","+cmd","-cmd","@x"," ordinary"]])).toBe('"a,b","a""b","\'=1+1","\'+cmd","\'-cmd","\'@x"," ordinary"\r\n');
 for(const c of ["Qualified lead","Converted lead"] as const){const t=offlineTemplate(c);expect(t).toContain("Parameters:TimeZone=+0530");expect(t).toContain("Google Click ID,Conversion Name,Conversion Time");expect(t.trim().split("\r\n")).toHaveLength(2);}
 });
 it("requires exact audit hash and does not accept a client-provided approval indication",()=>{const c={operation:"export",id:"60000000-0000-0000-0000-000000000001",expectedHash:"a".repeat(64)};expect(parseCommand(c)).toEqual(c);expect(()=>parseCommand({...c,approved:true})).toThrow();expect(()=>parseCommand({...c,expectedHash:"x"})).toThrow();});
});
