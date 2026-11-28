#!/usr/bin/env node
/* confere as caixas do lote: o inicial tem de FALHAR a meta e a solução tem de CUMPRIR */
"use strict";
const fs = require("fs");
const path = require("path");
const { abrir } = require("../tools/compilar");

const DIR = path.join(__dirname, "jp-caixas");
const manifesto = JSON.parse(fs.readFileSync(path.join(__dirname, "jp-manifesto.json"), "utf8"));
const so = process.argv.slice(2).filter((a) => a[0] !== "-");
const silencioso = process.argv.includes("--curto");

(async () => {
  const nav = await abrir();
  let problemas = 0;
  for (const c of manifesto) {
    if (so.length && !so.some((s) => c.id.startsWith(s))) continue;
    const ler = (sufixo) => fs.readFileSync(path.join(DIR, c.id + "-" + sufixo + ".txt"), "utf8");
    const ini = await nav.avaliar(ler("ini"), c.meta, 0, "sql", { rota: c.rota || "/" });
    const sol = await nav.avaliar(ler("sol"), c.meta, 0, "sql", { rota: c.rota || "/" });
    const ok = !ini.ok && sol.ok;
    if (!ok) problemas++;
    console.log((ok ? "✓ " : "✗ ") + c.id + "  rota=" + (c.rota || "/") + "  meta=" + c.meta);
    if (!ok) {
      if (ini.ok) console.log("    FALHA: o inicial já cumpre a meta");
      if (!sol.ok) console.log("    FALHA: solução não cumpre — " + sol.motivo);
    }
    if (!silencioso) {
      if (ini.ok) console.log("    ini: (cumpre)");
      console.log("    --- saída do INICIAL ---\n" + ini.saida.split("\n").map((l) => "    " + l).join("\n"));
    }
  }
  console.log("\n" + problemas + " problema(s) em " + manifesto.length + " caixa(s).");
  await nav.fechar();
})();
