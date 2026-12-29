import {describe,it,expect} from "vitest";
import {QUESTIONS,ORGANS,parseAnswers,parseBrainCommand,EMPTY_ANSWERS,versionLabel} from "../lib/brain/model";
const sample=Object.fromEntries(QUESTIONS.map(q=>[q.key,"Verified fictional answer"]));
describe("Business Brain interview contract",()=>{
 it("covers all four organs with nine unique facts",()=>{expect(new Set(QUESTIONS.map(q=>q.organ))).toEqual(new Set(Object.keys(ORGANS)));expect(new Set(QUESTIONS.map(q=>q.key)).size).toBe(9);expect(QUESTIONS.some(q=>q.key==="offer_price")).toBe(true);});
 it("rejects missing, blank, extra or overlength answers",()=>{for(const x of [EMPTY_ANSWERS,{...sample,other:"extra"},{...sample,offer_price:" "},{...sample,offer_price:"x".repeat(2501)}])expect(()=>parseAnswers(x)).toThrow();});
 it("preserves exact price text except outer whitespace",()=>expect(parseAnswers({...sample,offer_price:"  ₹1,299 incl. GST  "}).offer_price).toBe("₹1,299 incl. GST"));
 it("requires expected hash for owner review; blocks forged workspace and actor",()=>{const x={operation:"publish",releaseId:"50000000-0000-0000-0000-000000000001",expectedHash:"c".repeat(64)};expect(parseBrainCommand(x)).toEqual(x);expect(()=>parseBrainCommand({...x,actor:"fake"})).toThrow();expect(()=>parseBrainCommand({...x,expectedHash:"bad"})).toThrow();});
 it("validates search and release labels",()=>{expect(parseBrainCommand({operation:"search",query:" exact price "})).toEqual({operation:"search",query:"exact price"});expect(()=>parseBrainCommand({operation:"search",query:" "})).toThrow();expect(versionLabel(1)).toBe("v1");expect(versionLabel(2)).toBe("v1.1");});
});
