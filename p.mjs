import fs from "fs";const a=process.argv.slice(2);const t=fs.readFileSync(a[0],"utf8").split(String.fromCharCode(10));const s=+a[1]-1,e=+a[2];t.slice(s,e).forEach((l,i)=>console.log((s+i+1)+": "+l));
