import fs from "fs";console.log(fs.readFileSync("src/components/layout/Sidebar.tsx","utf8").split(String.fromCharCode(10)).slice(58,100).join(String.fromCharCode(10)));
