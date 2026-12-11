// Local preview: serves public/ and runs the Worker API in Node with an in-memory KV and a fake target site.
import http from "node:http"; import fs from "node:fs"; import path from "node:path";
import worker from "../src/worker.js";
const kv=new Map();const DB={async get(k,t){const v=kv.get(k);return v==null?null:t==="json"?JSON.parse(v):v},async put(k,v){kv.set(k,v)},async list({prefix}){return{keys:[...kv.keys()].filter(k=>k.startsWith(prefix)).map(name=>({name}))}}};
const realFetch=globalThis.fetch;
globalThis.fetch=async(u,o)=>String(u).includes("low-store.test")?new Response("<html>"+"<script></script>".repeat(45)+'<script src="https://cdn.shopify.com/a.js"></script>GTM-OK12345 G-OKOKOK1234 AW-123456789 view_item add_to_cart purchase cookiebot gtag("consent","default")</html>',{headers:{"content-type":"text/html"}}):String(u).includes("demo-store.test")?new Response('<html><script src="https://cdn.shopify.com/a.js"></script><script>UA-1234567-1</script><script src="https://www.googletagmanager.com/gtag/js?id=G-ABCDE12345"></script>GTM-ABC1234</html>',{headers:{"content-type":"text/html"}}):String(u).includes("googletagmanager.com/gtm.js")?new Response("x"):realFetch(u,o);
const env={DB,ASSETS:{fetch:async(req)=>{let p=new URL(req.url).pathname;if(p==="/")p="/index.html";const f=path.join("public",p);return fs.existsSync(f)?new Response(fs.readFileSync(f),{headers:{"content-type":p.endsWith(".html")?"text/html":"application/octet-stream"}}):new Response("nf",{status:404})}}};
http.createServer(async(q,s)=>{const chunks=[];for await(const c of q)chunks.push(c);const body=chunks.length?Buffer.concat(chunks):undefined;
 const r=await worker.fetch(new Request("http://localhost:8787"+q.url,{method:q.method,headers:q.headers,body:["GET","HEAD"].includes(q.method)?undefined:body}),env);
 s.writeHead(r.status,Object.fromEntries(r.headers));s.end(Buffer.from(await r.arrayBuffer()))}).listen(8787,()=>console.log("http://localhost:8787"));
