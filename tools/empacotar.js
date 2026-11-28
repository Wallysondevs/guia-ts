#!/usr/bin/env node
/* empacotar.js — monta o que o navegador carrega para compilar TypeScript de verdade.

   Gera:
     assets/vendor/typescript.js    o compilador (lib/typescript.js do pacote, ~9 MB)
     assets/vendor/tslibs.json      os arquivos lib.*.d.ts (es5…es2022, dom, decorators)

   É o mesmo compilador que o Node usa nos testadores: o que a caixa mostra no
   navegador é exatamente o que `node tools/ts.js` mostra no terminal.

   Uso:
     node tools/empacotar.js            # gera
     node tools/empacotar.js --checar   # confere versão e tamanhos (antes de publicar)
*/
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const RAIZ = path.join(__dirname, "..");
const LAB = process.env.TSLAB || path.join(os.homedir(), "lab-ts");
const VENDOR = path.join(RAIZ, "assets/vendor");
const PACOTE = path.join(LAB, "node_modules/typescript");

function versao() {
  try { return JSON.parse(fs.readFileSync(path.join(PACOTE, "package.json"), "utf8")).version; }
  catch (e) { return null; }
}

function checar() {
  const v = versao();
  const compilador = path.join(VENDOR, "typescript.js");
  const libs = path.join(VENDOR, "tslibs.json");
  const kb = (p) => (fs.existsSync(p) ? (fs.statSync(p).size / 1024).toFixed(0) + " KB" : "ausente");
  console.log("laboratório:", LAB);
  console.log("  typescript:", v || "AUSENTE (rode: cd " + LAB + " && npm i typescript@5)");
  console.log("vendor: compilador " + kb(compilador) + " · libs " + kb(libs));
  if (!v) process.exit(1);
  if (!fs.existsSync(compilador) || !fs.existsSync(libs)) {
    console.error("rode: node tools/empacotar.js");
    process.exit(1);
  }
  /* o navegador precisa do global `ts`; o arquivo tem de ser o do mesmo pacote */
  const cabeca = fs.readFileSync(compilador, "utf8").slice(0, 200);
  if (cabeca.indexOf("Copyright (c) Microsoft") === -1) {
    console.error("assets/vendor/typescript.js não parece o compilador do pacote");
    process.exit(1);
  }
  return v;
}

function gerar() {
  const v = versao();
  if (!v) {
    console.error("não achei o pacote typescript em " + PACOTE);
    process.exit(1);
  }
  fs.mkdirSync(VENDOR, { recursive: true });

  const origem = path.join(PACOTE, "lib/typescript.js");
  fs.copyFileSync(origem, path.join(VENDOR, "typescript.js"));

  const libDir = path.join(PACOTE, "lib");
  const mapa = {};
  let bytes = 0;
  fs.readdirSync(libDir).forEach((f) => {
    if (!/^lib\..*\.d\.ts$/.test(f)) return;
    const txt = fs.readFileSync(path.join(libDir, f), "utf8");
    mapa[f] = txt;
    bytes += txt.length;
  });
  fs.writeFileSync(path.join(VENDOR, "tslibs.json"), JSON.stringify(mapa));
  console.log("typescript.js: " + (fs.statSync(path.join(VENDOR, "typescript.js")).size / 1048576).toFixed(1) + " MB (versão " + v + ")");
  console.log("tslibs.json:   " + Object.keys(mapa).length + " arquivos, " + (bytes / 1048576).toFixed(1) + " MB");
}

if (require.main === module) {
  if (process.argv.includes("--checar")) checar();
  else { gerar(); checar(); }
}

module.exports = { checar, gerar };
