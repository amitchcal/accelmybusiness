import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
export function sealVault(workspace:string,url:string,key:string,master:string){
 if(!/^[a-f0-9]{64}$/i.test(master)||key.length<16||key.length>512||!/^[\x21-\x7e]+$/.test(key))throw Error("Invalid vault configuration");
 const u=new URL(url);if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||!u.hostname.includes(".")||u.hostname.endsWith(".local")||u.hostname.endsWith(".localhost")||/^[\d.]+$/.test(u.hostname)||u.hostname.includes(":")||u.port)throw Error("Use a public HTTPS hostname");
 const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",Buffer.from(master,"hex"),iv);cipher.setAAD(Buffer.from(workspace.toLowerCase()));
 const encrypted=Buffer.concat([cipher.update(JSON.stringify({url:u.toString(),key}),"utf8"),cipher.final()]);
 return ["v1",iv.toString("hex"),cipher.getAuthTag().toString("hex"),encrypted.toString("hex")].join(".");
}
export function openVault(workspace:string,envelope:string,master:string){
 const [v,iv,tag,body]=envelope.split(".");if(v!=="v1"||!iv||!tag||!body||!/^[a-f0-9]{64}$/i.test(master))throw Error("Invalid envelope");
 const cipher=createDecipheriv("aes-256-gcm",Buffer.from(master,"hex"),Buffer.from(iv,"hex"));cipher.setAAD(Buffer.from(workspace.toLowerCase()));cipher.setAuthTag(Buffer.from(tag,"hex"));
 return JSON.parse(Buffer.concat([cipher.update(Buffer.from(body,"hex")),cipher.final()]).toString("utf8")) as {url:string;key:string};
}
