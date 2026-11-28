const fs=require("fs"),os=require("os"),path=require("path");
const b=path.join(os.homedir(),".cache/puppeteer/chrome");
const d=fs.readdirSync(b).filter(x=>x.startsWith("linux-")).sort().reverse()[0];
const pup=require(path.join(os.homedir(),"guia-react/node_modules/puppeteer-core"));
(async()=>{
  const nav=await pup.launch({executablePath:path.join(b,d,"chrome-linux64/chrome"),args:["--no-sandbox","--disable-dev-shm-usage"]});
  const pg=await nav.newPage();
  await pg.setViewport({width:1280,height:900});
  await pg.goto("https://wallysondevs.github.io/guia-nextjs/",{waitUntil:"networkidle2",timeout:90000});
  const info=await pg.evaluate(()=>{
    const sb=document.getElementById("sidebar");
    const niveis=[...sb.querySelectorAll(".nav-nivel, .nivel, .sidebar-nivel, [class*=nivel]")].map(e=>e.innerText.trim().slice(0,60));
    return {
      links: sb.querySelectorAll("a").length,
      classes: [...new Set([...sb.querySelectorAll("*")].map(e=>e.className).filter(Boolean))].slice(0,12),
      niveis: niveis.slice(0,10),
      texto: sb.innerText.slice(0,400)
    };
  });
  console.log(JSON.stringify(info,null,1));
  await nav.close();
})();
