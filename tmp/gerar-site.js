#!/usr/bin/env node
/* gerar-site.js — escreve assets/site.js a partir de tmp/plano.json.
 * O site.js do PostgreSQL é a base (mesma navegação, mesmos componentes);
 * só o bloco `var NIVEIS = [...]` é trocado pelo plano do guia Next.js.
 */
"use strict";
const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..");
const plano = JSON.parse(fs.readFileSync(path.join(__dirname, "plano.json"), "utf8"));

const q = (s) => "'" + String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";

let saida = "var NIVEIS = [\n";
let total = 0;
const ordem = [];
for (const id of Object.keys(plano)) {
  const n = plano[id];
  saida += `  { id: ${q(id)}, nome: ${q(n.nome)}, curto: ${q(n.curto)}, desc: ${q(n.desc)}, grupos: [\n`;
  n.grupos.forEach((g, gi) => {
    saida += `    { grupo: ${q(g.grupo)}, itens: [\n`;
    g.itens.forEach((it) => {
      saida += `      [${q(it[0])}, ${q(it[1])}],\n`;
      total++;
      ordem.push({ nivel: id, grupo: g.grupo, arquivo: it[0], titulo: it[1] });
    });
    saida += `    ] }${gi === n.grupos.length - 1 ? "" : ","}\n`;
  });
  saida += `  ] }${id === Object.keys(plano).slice(-1)[0] ? "" : ","}\n`;
}
saida += "];\n";

const base = path.join(RAIZ, "assets/site.js");
const antigo = fs.readFileSync(base, "utf8");
const ini = antigo.indexOf("var NIVEIS = [");
const fim = antigo.indexOf("];", ini) + 3;
if (ini === -1) { console.error("não achei var NIVEIS no site.js base"); process.exit(1); }
const novo = antigo.slice(0, ini) + saida + antigo.slice(fim);
fs.writeFileSync(base, novo);

fs.writeFileSync(path.join(__dirname, "ordem.json"), JSON.stringify(ordem, null, 1));
console.log("páginas no plano:", total);
console.log("por nível:", Object.keys(plano).map((k) => k + "=" + ordem.filter((o) => o.nivel === k).length).join(" · "));
