#!/usr/bin/env node
/* ao-vivo.js — abre a página publicada no Chromium e prova que a caixa roda lá de verdade.

   node tmp/ao-vivo.js primeira-pagina.html
*/
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");

const RAIZ = path.join(__dirname, "..");
const pagina = process.argv[2] || "index.html";
const base = process.argv[3] || "https://wallysondevs.github.io/guia-nextjs";

function acharChrome() {
  const b = path.join(os.homedir(), ".cache/puppeteer/chrome");
  const d = fs.readdirSync(b).filter((x) => x.startsWith("linux-")).sort().reverse()[0];
  return path.join(b, d, "chrome-linux64/chrome");
}
function carregarPuppeteer() {
  const tentativas = ["puppeteer-core", path.join(os.homedir(), "guia-react/node_modules/puppeteer-core")];
  for (const t of tentativas) { try { return require(t); } catch (e) {} }
  throw new Error("não achei puppeteer-core");
}

(async () => {
  const pup = carregarPuppeteer();
  const navegador = await pup.launch({ executablePath: acharChrome(), args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  const pg = await navegador.newPage();
  const erros = [];
  pg.on("pageerror", (e) => erros.push(String(e.message || e).slice(0, 120)));
  pg.on("console", (m) => { if (m.type() === "error") erros.push(m.text().slice(0, 120)); });
  await pg.setViewport({ width: 1280, height: 900 });
  await pg.goto(base + "/" + pagina, { waitUntil: "networkidle2", timeout: 90000 });
  await pg.waitForFunction("window.__pgPronto === true", { timeout: 90000 });
  const total = await pg.evaluate(() => document.querySelectorAll(".trynext").length);
  await pg.evaluate(() => document.querySelector(".trynext .try-rodar").click());
  let saida = "";
  for (let t = 0; t < 120; t++) {
    saida = await pg.evaluate(() => { const o = document.querySelector(".trynext pre.out"); return o ? o.innerText.trim() : ""; });
    if (saida && saida.length > 20) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  const verificacao = await pg.evaluate(async () => {
    document.querySelector(".trynext .try-solucao").click();
    await new Promise((r) => setTimeout(r, 300));
    document.querySelector(".trynext .try-verificar").click();
    for (let t = 0; t < 80; t++) {
      const st = document.querySelector(".trynext .try-status");
      if (st && /^(isso|ainda)/.test(st.innerText.trim())) return st.innerText.trim();
      await new Promise((r) => setTimeout(r, 250));
    }
    return "(sem status)";
  });
  const menu = await pg.evaluate(() => document.querySelectorAll(".sidebar a").length);
  const largura = await pg.evaluate(() => document.documentElement.scrollWidth);
  await pg.setViewport({ width: 375, height: 812 });
  await new Promise((r) => setTimeout(r, 300));
  const larguraMovel = await pg.evaluate(() => document.documentElement.scrollWidth);

  await navegador.close();
  const ok = total > 0 && saida.length > 20 && /^isso/.test(verificacao) && menu === 144 && larguraMovel <= 375 && erros.length === 0;
  console.log((ok ? "✓ " : "✗ ") + pagina + " · caixas=" + total + " · menu=" + menu +
    " · 375px=" + larguraMovel + " · verificar=\"" + verificacao + "\" · erros=" + erros.length);
  if (!ok) { console.log("  saída: " + JSON.stringify(saida.slice(0, 200))); erros.slice(0, 3).forEach((e) => console.log("  erro: " + e)); }
  process.exit(ok ? 0 : 1);
})();
