#!/usr/bin/env node
/* ts.js — o CLI dos autores: compila o código de cada caixa com o compilador de verdade e
 * mostra os diagnósticos, o JavaScript emitido e o que ele imprime.
 *
 *   node tools/ts.js pagina.html                      # todas as caixas pre.ts da página
 *   node tools/ts.js pagina.html --meta "erro:TS2322"
 *   node tools/ts.js --codigo "const a: number = 'x'" --meta "erro:TS2322"
 *   node tools/ts.js --codigo "let n = 1" --strict false --target ES5
 *   --json
 *
 * Sai com 1 quando a meta não é cumprida.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { abrir } = require("./compilar");
const N = require("./nucleo");

const args = process.argv.slice(2);
const valor = (nome, padrao) => {
  const i = args.indexOf(nome);
  return i === -1 ? padrao : args[i + 1];
};
const comValor = ["--meta", "--codigo", "--strict", "--target", "--modulo"];
const opcoes = {
  meta: valor("--meta", ""),
  codigo: valor("--codigo", null),
  strict: valor("--strict", "true"),
  target: valor("--target", "ES2022"),
  modulo: valor("--modulo", "ESNext"),
  json: args.includes("--json")
};
const arquivos = args.filter((a) => !a.startsWith("--") && !comValor.includes(args[args.indexOf(a) - 1]));

function lerTrechos(arquivo) {
  const html = fs.readFileSync(arquivo, "utf8");
  const src = N.prepararHtml(html);
  const tags = N.varrer(src);
  const caixas = N.listar(tags, "div", (at) => N.temClasse(at, "tryts"));
  const caixaDe = (el) => caixas.find((c) => N.dentroDe(c, el.ini)) || null;
  return N.listar(tags, "pre", (at) => N.temClasse(at, "ts")).map((b, i) => {
    const cx = caixaDe(b);
    const at = Object.assign({}, (cx && cx.at) || {}, b.at || {});
    return {
      nome: path.basename(arquivo) + " #" + (i + 1),
      codigo: N.decodificarEntidades(src.slice(b.fimTag, b.fimEl ?? src.length)).replace(/^\n/, "").replace(/\s+$/, ""),
      extras: {
        strict: at["data-strict"] || opcoes.strict,
        target: at["data-target"] || opcoes.target,
        modulo: at["data-modulo"] || opcoes.modulo
      },
      meta: at["data-goal"] || ""
    };
  });
}

(async () => {
  const trechos = opcoes.codigo
    ? [{ nome: "trecho", codigo: opcoes.codigo, extras: { strict: opcoes.strict, target: opcoes.target, modulo: opcoes.modulo }, meta: "" }]
    : arquivos.flatMap(lerTrechos);
  if (!trechos.length) {
    console.error('uso: node tools/ts.js pagina.html [--meta "erro:TS2322"]');
    console.error('      node tools/ts.js --codigo "const a: number = 1" [--strict false] [--target ES5]');
    process.exit(2);
  }
  const nav = await abrir();
  let falhas = 0;
  for (const t of trechos) {
    const meta = opcoes.meta || t.meta;
    const extras = Object.assign({}, t.extras, meta ? { meta: meta } : {});
    const r = await nav.motor.rodar(t.codigo, extras);
    if (opcoes.json) console.log(JSON.stringify({ trecho: t.nome, ok: r.ok, motivo: r.motivo, diagnosticos: r.diagnosticos, js: r.js, rodou: r.rodou }, null, 1));
    else {
      if (meta) console.log("== " + t.nome + ": " + (r.ok ? "meta cumprida" : "meta NÃO cumprida — " + r.motivo));
      else console.log("== " + t.nome);
      console.log(r.saida.split("\n").filter((l) => !/^⨯ meta/.test(l)).join("\n"));
    }
    if (meta && !r.ok) falhas++;
  }
  await nav.fechar();
  process.exit(falhas ? 1 : 0);
})();
