#!/usr/bin/env node
/* contagem rápida (sem motor) para o rascunho do lote de projetos */
"use strict";
const fs = require("fs");
const path = require("path");
const N = require("../tools/nucleo");

const RAIZ = N.RAIZ;
for (const nome of process.argv.slice(2)) {
  const html = fs.readFileSync(path.join(RAIZ, nome), "utf8");
  const src = N.prepararHtml(html);
  const tags = N.varrer(src);
  const n = (sel, f) => N.listar(tags, sel, f).length;
  const h2s = N.listar(tags, "h2");
  const h2t = h2s.map((h) => N.normalizar(N.textoVisivel(src.slice(h.fimTag, h.fimEl ?? src.length))));
  const conteudo = h2t.filter((t) => !/^(\d+\.\s*)?(Exercícios?|Resumo|Complete o código)/i.test(t));
  const desc = N.listar(tags, "meta", (at) => String(at.name || "").toLowerCase() === "description")[0];
  const titulo = N.listar(tags, "title")[0];
  const palavras = N.contarPalavras(N.textoVisivel(src));
  const caixas = N.listar(tags, "div", (at) => N.temClasse(at, "trynext"));
  console.log(
    nome +
    "\n  palavras: " + palavras +
    " | h2 conteudo: " + conteudo.length + " (numerados: " + conteudo.filter((t) => /^\d+\.\s/.test(t)).length + ")" +
    " | resumo: " + (h2t.some((t) => /^(\d+\.\s*)?Resumo$/i.test(t)) ? "sim" : "NÃO") +
    "\n  anatomy: " + n("dl", (at) => N.temClasse(at, "anatomy")) +
    " | pre.term: " + n("pre", (at) => N.temClasse(at, "term")) +
    " | cenario: " + n("div", (at) => N.temClasse(at, "cenario")) +
    " | table.ref: " + n("table", (at) => N.temClasse(at, "ref")) +
    " | mc: " + n("div", (at) => N.temClasse(at, "mc")) +
    " | exercise: " + n("div", (at) => N.temClasse(at, "exercise")) +
    " | pager: " + n("div", (at) => N.temClasse(at, "pager")) +
    " | caixas: " + caixas.length +
    "\n  title: " + (titulo ? N.normalizar(N.decodificarEntidades(src.slice(titulo.fimTag, titulo.fimEl))) : "(falta)") +
    "\n  description: " + (desc ? (desc.at.content || "").length + " chars" : "(falta)")
  );
  caixas.forEach((c, i) => {
    const jsx = N.listar(tags, "pre", (at) => N.temClasse(at, "jsx")).filter((e) => N.dentroDe(c, e.ini)).length;
    const out = N.listar(tags, "pre", (at) => N.temClasse(at, "out")).filter((e) => N.dentroDe(c, e.ini)).length;
    const sol = N.listar(tags, "pre", (at) => N.temClasse(at, "solucao")).filter((e) => N.dentroDe(c, e.ini)).length;
    const probs = c.at["data-goal"] ? N.validarMeta(c.at["data-goal"]) : ["sem data-goal"];
    console.log("    caixa " + (i + 1) + " rota=" + (c.at["data-rota"] || "/") + " jsx=" + jsx + " out=" + out + " sol=" + sol +
      " meta=" + (c.at["data-goal"] || "") + (probs.length ? "  << " + probs.join("; ") : ""));
  });
}
