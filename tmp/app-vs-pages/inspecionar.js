const puppeteer = require(require("path").join(process.env.HOME, "guia-react/node_modules/puppeteer-core"));
const http = require("http"), fs = require("fs"), path = require("path");
const RAIZ = process.cwd();
const tipos = {".html":"text/html; charset=utf-8",".css":"text/css",".js":"text/javascript",".wasm":"application/wasm"};
const s = http.createServer((req,res)=>{let p=decodeURIComponent(req.url.split("?")[0]); if(p.endsWith("/"))p+="index.html";
  fs.readFile(path.join(RAIZ,p),(e,d)=>{ if(e){res.writeHead(404).end("404");return;} res.writeHead(200,{"content-type":tipos[path.extname(p)]||"application/octet-stream"}); res.end(d); });});
s.listen(0,"127.0.0.1",async()=>{
  const b = await puppeteer.launch({executablePath: "/home/wallyson/.cache/puppeteer/chrome/"+fs.readdirSync("/home/wallyson/.cache/puppeteer/chrome").filter(d=>d.startsWith("linux-")).sort().reverse()[0]+"/chrome-linux64/chrome", args:["--no-sandbox"]});
  const pg = await b.newPage();
  await pg.setViewport({width:1280,height:900});
  await pg.goto("http://127.0.0.1:"+s.address().port+"/app-vs-pages.html",{waitUntil:"networkidle2"});
  const r = await pg.evaluate(()=>{
    const outs=[...document.querySelectorAll("pre.out")].map((p,i)=>({i:i+1, altura:Math.round(p.getBoundingClientRect().height), texto:p.innerText.trim().split("\n")[0], linhas:p.innerText.trim().split("\n").length}));
    const terms=[...document.querySelectorAll("pre.term")].map((p,i)=>({i:i+1, primeiras:p.innerText.trim().split("\n")[0], temEntidade:/&lt;|&gt;|&amp;/.test(p.innerText)}));
    const ex=[...document.querySelectorAll(".exercise input")].map(i=>({largura:getComputedStyle(i).width}));
    const ps=[...document.querySelectorAll(".content p")].map(p=>p.getBoundingClientRect().height);
    return {outs, terms, ex, palavras: document.querySelector(".content").innerText.split(/\s+/).filter(Boolean).length, alturas: ps.slice(0,5)};
  });
  console.log(JSON.stringify(r,null,1));
  await b.close(); s.close();
});
