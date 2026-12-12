import fs from "fs";console.log(fs.readFileSync("src/components/layout/Sidebar.tsx","utf8").split(String.fromCharCode(10)).slice(0,60).join(String.fromCharCode(10)));
