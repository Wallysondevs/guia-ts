const fs=require("fs"),os=require("os"),path=require("path");
const b=path.join(os.homedir(),".cache/puppeteer/chrome");const d=fs.readdirSync(b).filter(x=>x.startsWith("linux-")).sort().reverse()[0];
const pup=require(path.join(os.homedir(),"guia-react/node_modules/puppeteer-core"));
(async()=>{
  const nav=await pup.launch({executablePath:path.join(b,d,"chrome-linux64/chrome"),args:["--no-sandbox","--disable-dev-shm-usage"]});
  const pg=await nav.newPage(); await pg.setViewport({width:900,height:1000});
  for (const [nome,url] of [["next","http://127.0.0.1:8899/primeira-pagina.html"],["pg","https://wallysondevs.github.io/guia-postgresql/primeiro-psql.html"]]) {
    await pg.goto(url,{waitUntil:"networkidle2",timeout:90000});
    await pg.waitForFunction("window.__pgPronto === true",{timeout:90000}).catch(()=>{});
    const box = nome==="next" ? ".trynext" : ".trypg";
    const el = await pg.$(box);
    if (el) await el.screenshot({path:"/home/wallyson/guia-nextjs-novo/tmp/caixa-"+nome+".png"});
    const est = await pg.evaluate((sel)=>{
      const c=document.querySelector(sel); if(!c) return null;
      const b=c.querySelector(".try-bar button"); const s=c.querySelector(".try-status");
      const cs=b?getComputedStyle(b):null, ss=s?getComputedStyle(s):null;
      return { botao: cs && {bg:cs.backgroundColor, cor:cs.color, raio:cs.borderRadius, padding:cs.padding, fonte:cs.fontSize},
               status: ss && {margem:ss.marginTop, tamanho:ss.fontSize},
               temNome: !!c.querySelector(".try-nome"), temLargura: !!c.querySelector(".try-largura") };
    }, box);
    console.log(nome, JSON.stringify(est));
  }
  await nav.close();
})();
