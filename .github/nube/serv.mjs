// servidor de medida: node serv.mjs <public> <puerto> <salida>
import http from "node:http";import fs from "node:fs";import path from "node:path";const [,,dir,port,out]=process.argv;const A=import.meta.dirname||path.dirname(new URL(import.meta.url).pathname);
const ty={".html":"text/html; charset=utf-8",".js":"text/javascript",".json":"application/json",".css":"text/css",".webp":"image/webp",".png":"image/png",".svg":"image/svg+xml",".woff2":"font/woff2"};
const con=process.env.CON_SONDA==="1";const ch=(await import(A+"/ch.mjs")).default;const sonda="<script>window.__CH="+JSON.stringify(ch).replace(/</g,"\\u003c")+";"+fs.readFileSync(A+"/sonda-nav.mjs","utf8")+"</script>";
let idx=fs.readFileSync(process.env.RUNNER_TEMP+"/legible/index.html","utf8");if(con)idx=idx.replace("</head>",()=>sonda+"</head>");
http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split("?")[0]);if(u==="/__sonda"){let b="";q.on("data",d=>b+=d);q.on("end",()=>{fs.appendFileSync(out,b+"\n");r.writeHead(204);r.end();});return;}
if(u==="/"||u==="/index.html"){r.writeHead(200,{"content-type":ty[".html"]});return r.end(idx);}const f=path.join(dir,u);if(!f.startsWith(path.resolve(dir))){r.writeHead(403);return r.end();}fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end();}r.writeHead(200,{"content-type":ty[path.extname(f)]||"application/octet-stream"});r.end(d);});}).listen(+port,"127.0.0.1");
