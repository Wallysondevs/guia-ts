const fs=require("fs"),os=require("os"),path=require("path");
const b=path.join(os.homedir(),".cache/puppeteer/chrome");const d=fs.readdirSync(b).filter(x=>x.startsWith("linux-")).sort().reverse()[0];
const pup=require(path.join(os.homedir(),"guia-react/node_modules/puppeteer-core"));
(async()=>{
  const nav=await pup.launch({executablePath:path.join(b,d,"chrome-linux64/chrome"),args:["--no-sandbox","--disable-dev-shm-usage"]});
  const pg=await nav.newPage(); await pg.setViewport({width:900,height:1000});
  await pg.goto("https://wallysondevs.github.io/guia-nginx/a-pasta-do-site.html",{waitUntil:"networkidle2",timeout:90000});
  await new Promise(r=>setTimeout(r,1500));
  const el=await pg.$(".trynginx");
  if (el) { await el.screenshot({path:"/home/wallyson/guia-nextjs-novo/tmp/caixa-nginx.png"});
    const est=await pg.evaluate(()=>{const c=document.querySelector(".trynginx");const bt=c.querySelector(".try-bar button");const bar=c.querySelector(".try-bar");
      return {temBarra:!!bar, botao: bt?getComputedStyle(bt).backgroundColor:"sem botão", displayBarra: bar?getComputedStyle(bar).display:"-"};});
    console.log(JSON.stringify(est)); }
  else console.log("sem caixa .trynginx nessa página");
  await nav.close();
})();
