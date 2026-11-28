#!/usr/bin/env node
/* checar-urls.js — confere o site publicado de ponta a ponta.

   Lê o NIVEIS de assets/site.js, monta a URL de cada página no GitHub Pages e pede uma por uma.
   Também confere o MIME do .wasm e do bundle do motor, que já quebraram build antes.

   Uso: node tmp/checar-urls.js [--base https://wallysondevs.github.io/guia-nextjs]
*/
"use strict";

const fs = require("fs");
const path = require("path");
const https = require("https");

const RAIZ = path.join(__dirname, "..");
const base = (() => {
  const i = process.argv.indexOf("--base");
  return (i === -1 ? "https://wallysondevs.github.io/guia-nextjs" : process.argv[i + 1]).replace(/\/$/, "");
})();

function paginas() {
  const src = fs.readFileSync(path.join(RAIZ, "assets/site.js"), "utf8");
  const ini = src.indexOf("var NIVEIS = [");
  const fim = src.indexOf("];", ini) + 2;
  const NIVEIS = new Function(src.slice(ini, fim) + "\nreturn NIVEIS;")();
  const lista = [];
  NIVEIS.forEach((n) => n.grupos.forEach((g) => g.itens.forEach((i) => lista.push(i[0]))));
  return [...new Set(lista)];
}

function pedir(url) {
  return new Promise((ok) => {
    const req = https.get(url, { headers: { "user-agent": "checar-urls" } }, (res) => {
      res.resume();
      ok({ status: res.statusCode, tipo: res.headers["content-type"] || "" });
    });
    req.on("error", () => ok({ status: 0, tipo: "" }));
    req.setTimeout(20000, () => { req.destroy(); ok({ status: 0, tipo: "" }); });
  });
}

(async () => {
  const lista = paginas();
  console.log("base:", base);
  console.log("páginas no NIVEIS:", lista.length);
  let ruins = 0;
  const fila = lista.slice();
  const trabalhadores = Array.from({ length: 6 }, async () => {
    while (fila.length) {
      const p = fila.shift();
      const r = await pedir(base + "/" + p);
      if (r.status !== 200) { ruins++; console.log("  ✗ " + p + " → " + (r.status || "sem resposta")); }
    }
  });
  await Promise.all(trabalhadores);
  console.log("páginas em 200: " + (lista.length - ruins) + "/" + lista.length);

  const ativos = [
    ["assets/style.css", "text/css"],
    ["assets/site.js", "javascript"],
    ["assets/nextbox.js", "javascript"],
    ["assets/vendor/nextbox.bundle.js", "javascript"],
    ["assets/vendor/esbuild.wasm", "application/wasm"]
  ];
  for (const [caminho, esperado] of ativos) {
    const r = await pedir(base + "/" + caminho);
    const bom = r.status === 200 && r.tipo.indexOf(esperado) !== -1;
    if (!bom) ruins++;
    console.log("  " + (bom ? "✓" : "✗") + " " + caminho + " → " + r.status + " " + r.tipo);
  }
  process.exit(ruins ? 1 : 0);
})();
