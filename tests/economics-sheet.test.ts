import {describe,it,expect} from "vitest";
import {calculateSheet,parseSheet,parseDecimal,MAX_PAISE} from "../lib/economics/sheet";
import {sample} from "./economics-fixture";
describe("US-1.2 exact economics calculations",()=>{
 it("matches the independently calculated baseline",()=>{expect(calculateSheet(sample)).toEqual({gstInclusiveSpend:1180000,mac:60000,maxNetMediaCpa:50847,maxLeadCost:5085,breakEvenRoas:2,realCpa:59000,mer:3.389831,ltvCac:3.050847,cpaExceedsMac:false,offerUnprofitable:false});});
 it("marks a campaign red only when displayed real CPA exceeds allowable cost",()=>{expect(calculateSheet({...sample,acquiredCustomers:10}).cpaExceedsMac).toBe(true);expect(calculateSheet({...sample,mediaSpend:0}).cpaExceedsMac).toBe(false);});
 it("zero denominators produce null, not Infinity or invented values",()=>{expect(calculateSheet({...sample,mediaSpend:0,acquiredCustomers:0,grossMargin:0})).toMatchObject({breakEvenRoas:null,realCpa:null,mer:null,ltvCac:null,cpaExceedsMac:null,offerUnprofitable:true});});
 it("no lifetime profit leaves LTV:CAC unavailable",()=>expect(calculateSheet({...sample,lifetimeProfit:null}).ltvCac).toBeNull());
 it("rounds paise exactly half up",()=>{expect(calculateSheet({...sample,mediaSpend:25,acquiredCustomers:2}).realCpa).toBe(15);expect(calculateSheet({...sample,mediaSpend:25}).gstInclusiveSpend).toBe(30);});
 it("rejects spoofed fields, out of range percentages and noninteger money",()=>{for(const x of [{...sample,agency_id:"fake"},{...sample,grossMargin:10001},{...sample,aov:1.5},{...sample,mediaSpend:MAX_PAISE+1},{...sample,lifetimeProfit:undefined},{...sample,campaignName:" "}])expect(()=>parseSheet(x)).toThrow();});
 it("validates decimal conversion without binary currency rounding",()=>{expect(parseDecimal("1.01",MAX_PAISE)).toBe(101);expect(parseDecimal("0.29",MAX_PAISE)).toBe(29);expect(parseDecimal("100",10000)).toBe(10000);expect(()=>parseDecimal("1.001",MAX_PAISE)).toThrow();expect(()=>parseDecimal("1e3",MAX_PAISE)).toThrow();expect(()=>parseDecimal("1.1",100,0)).toThrow();});
});
