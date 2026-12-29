import {describe,it,expect} from "vitest";
import {ingest,parseCsv} from "../lib/privacy/ingest";
import {parsePrivacyCommand,MAX_BYTES} from "../lib/privacy/model";
import {textHash,keyFromEnv,previewSignature,reviewSignature} from "../lib/privacy/sign";
import {scrubPii} from "../lib/security/pii-scrubber";
import {rawCsv,sensitive,testPrivacyKey} from "./privacy-fixture";
describe("US-2.3 privacy ingestion and exact review integrity",()=>{
 it("masks structured CSV identifiers and stable name aliases while preserving quoted CSV structure",()=>{
   const r=ingest({source:"csv",raw:rawCsv,knownNames:[]});for(const x of sensitive)expect(r.text).not.toContain(x);
   const rows=parseCsv(r.text);expect(rows).toHaveLength(3);expect(rows[0]).toEqual(["Customer Name","Mobile","Email","Account Number","UPI","PAN","Notes"]);expect(rows[1][0]).toBe("C001");expect(rows[2][0]).toBe("C001");expect(rows[1][6]).toContain("C001 asked about price, ₹100");expect(rows[2][6]).toBe('line one\nline "two"');expect(r.total).toBe(13);expect(scrubPii(r.text).counts).toEqual({});
 });
 it("masks short and nonstandard values in explicitly sensitive CSV columns",()=>{const r=ingest({source:"csv",raw:"Name,Phone,Government ID,Address\nFictional Name,123,ID-X,Fictional address",knownNames:[]});for(const v of ["Fictional Name","123","ID-X","Fictional address"])expect(r.text).not.toContain(v);const hdr=ingest({source:"csv",raw:"Account number: 123456789012,Notes\n123,example",knownNames:[]});expect(hdr.text).not.toContain("123456789012");});
 it("rejects inconsistent, malformed or unclassified CSV inputs",()=>{for(const raw of ['one\nrow','a,b\n"bad,b','a,b\n1,2,3','a,b\n"a"x,b'])expect(()=>ingest({source:"csv",raw,knownNames:[]})).toThrow();expect(()=>parsePrivacyCommand({operation:"preview",source:"xlsx",raw:"fake",knownNames:[]})).toThrow();});
 it("detects WhatsApp speaker names and masks phone numbers",()=>{
   const r=ingest({source:"whatsapp",raw:"12/1/26, 10:00 - Fictional Mira: Call +91 98765 43210\n12/1/26, 10:01 - Fictional Mira: email mira@example.test",knownNames:[]});
   for(const v of ["Fictional Mira","98765","43210","mira@example.test"])expect(r.text).not.toContain(v);expect(r.text.match(/C001/g)).toHaveLength(2);
 });
 it("masks named transcript speakers and known names consistently",()=>{
   const r=ingest({source:"transcript",raw:"00:05 Speaker Fictional Mira: spoke with Fictional Jo\n00:06 Speaker Fictional Jo: respond to Fictional Mira",knownNames:["Fictional Jo","Fictional Mira"]});
   expect(r.text).not.toContain("Fictional Mira");expect(r.text).not.toContain("Fictional Jo");expect(r.text.match(/C001/g)).toHaveLength(2);expect(r.text.match(/C002/g)).toHaveLength(2);
 });
 it("masks labeled banking details, card, government ID and credentials",()=>{
   const raw="Bank account: 123456789012; Card number: 4111 1111 1111 1111; PAN: ABCDE1234F; Passport number: X1234567; IFSC: ABCD0123456; UPI: fictional@bank; Password: fictional_secret";
   const r=ingest({source:"text",raw,knownNames:[]});for(const x of ["123456789012","4111 1111 1111 1111","ABCDE1234F","X1234567","ABCD0123456","fictional@bank","fictional_secret"])expect(r.text).not.toContain(x);
 });
 it("bounds byte length rejects binary/invalid text and requires explicit review acknowledgement",()=>{
   for(const raw of ["a\u0000b","é".repeat(MAX_BYTES)," "])expect(()=>ingest({source:"text",raw,knownNames:[]})).toThrow();
   expect(()=>parsePrivacyCommand({operation:"review",previewId:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",expectedHash:"a".repeat(64),maskedText:"text",decision:"approve",acknowledged:false})).toThrow();
 });
 it("leaves unknown unmarked names for human review and warns against anonymity claims",()=>{const r=ingest({source:"text",raw:"Unknown Person attended.",knownNames:[]});expect(r.text).toBe("Unknown Person attended.");expect(r.warnings[0]).toContain("not guaranteed anonymization");});
 it("uses exact UTF-8 hashes and distinct scope-bound signatures",()=>{
   const w="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",actor="bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",id="cccccccc-cccc-cccc-cccc-cccccccccccc",hash=textHash("₹100");
   expect(hash).not.toBe(textHash("₹100 "));
   expect(previewSignature(testPrivacyKey,w,actor,id,"text",hash,1)).not.toBe(previewSignature(testPrivacyKey,w,actor,id,"csv",hash,1));
   expect(reviewSignature(testPrivacyKey,w,actor,id,hash,"approve")).not.toBe(reviewSignature(testPrivacyKey,w,actor,id,hash,"simulate"));
   expect(keyFromEnv({})).toBeNull();expect(keyFromEnv({PII_REVIEW_SIGNING_KEY:"42".repeat(32)})).toEqual(testPrivacyKey);
 });
});
