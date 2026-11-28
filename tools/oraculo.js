#!/usr/bin/env node
/* oraculo.js — a verdade vem do compilador de verdade, fora do motor.
 *
 * Para cada caixa da página, este conferidor:
 *   1. escreve o main.ts num diretório temporário, com um tsconfig equivalente ao da caixa;
 *   2. roda o CLI oficial do TypeScript (`node_modules/typescript/bin/tsc --noEmit`);
 *   3. compara código, linha e coluna de cada diagnóstico com o que o motor devolveu;
 *   4. confere que o JavaScript emitido pelo motor é JavaScript válido.
 *
 * É a prova independente: o motor (assets/tssim.js) usa a API do compilador; este usa o CLI.
 *
 *   node tools/oraculo.js pagina.html [outra…]
 *   node tools/oraculo.js --todas
 *   node tools/oraculo.js --so-erros pagina.html     (só mostra divergências)
 *
 * Sai com 1 quando algum diagnóstico divergir.
 */
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const N = require("./nucleo");
const { MOTOR } = require("./compilar");

const RAIZ = N.RAIZ;
const LAB = process.env.TSLAB || path.join(os.homedir(), "lab-ts");
const TSC = path.join(LAB, "node_modules/typescript/bin/tsc");

const args = process.argv.slice(2);
const soErros = args.includes("--so-erros");
const todas = args.includes("--todas");
const paginas = args.filter((a) => a[0] !== "-");
if (todas) fs.readdirSync(RAIZ).filter((f) => /\.html$/i.test(f)).sort().forEach((f) => paginas.push(f));
if (!paginas.length) {
  console.error("uso: node tools/oraculo.js [--todas] [--so-erros] pagina.html [outra…]");
  process.exit(2);
}
if (!fs.existsSync(TSC)) {
  console.error("não achei o CLI do tsc em " + TSC + " (rode: cd " + LAB + " && npm i typescript@5)");
  process.exit(2);
}

function caixasDaPagina(nome) {
  const src = N.prepararHtml(fs.readFileSync(path.join(RAIZ, nome), "utf8"));
  const tags = N.varrer(src);
  const caixas = N.listar(tags, "div", (at) => N.temClasse(at, "tryts"));
  const doTexto = (el) => N.decodificarEntidades(src.slice(el.fimTag, el.fimEl ?? src.length)).replace(/^\n/, "").replace(/\s+$/, "");
  return N.listar(tags, "pre", (at) => N.temClasse(at, "ts")).map((pre, i) => {
    const cx = caixas.find((c) => N.dentroDe(c, pre.ini));
    const at = Object.assign({}, (cx && cx.at) || {}, pre.at || {});
    return {
      nome: nome + " #" + (i + 1),
      codigo: doTexto(pre),
      strict: at["data-strict"] || "true",
      target: at["data-target"] || "ES2022",
      modulo: at["data-modulo"] || "ESNext"
    };
  });
}

function tscNaCaixa(caixa, pasta) {
  fs.writeFileSync(path.join(pasta, "main.ts"), caixa.codigo + "\n");
  fs.writeFileSync(path.join(pasta, "tsconfig.json"), JSON.stringify({
    compilerOptions: {
      strict: String(caixa.strict) !== "false",
      target: caixa.target,
      module: caixa.modulo === "ESNext" ? "ESNext" : caixa.modulo,
      moduleResolution: "bundler",
      lib: ["ES2022", "DOM", "DOM.Iterable"],
      noEmit: true,
      skipLibCheck: true,
      esModuleInterop: true
    },
    files: ["main.ts"]
  }));
  let saida = "";
  try {
    execFileSync(process.execPath, [TSC, "-p", ".", "--pretty", "false"], { cwd: pasta, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    saida = String(e.stdout || "") + String(e.stderr || "");
  }
  const diags = [];
  for (const linha of saida.split("\n")) {
    const m = linha.match(/(?:^|[\\/])main\.ts\((\d+),(\d+)\): error (TS\d+): (.*)$/);
    if (m) diags.push({ codigo: m[3], linha: parseInt(m[1], 10), coluna: parseInt(m[2], 10), mensagem: m[4].trim() });
  }
  diags.sort((a, b) => a.linha - b.linha || a.coluna - b.coluna);
  return diags;
}

const chave = (d) => d.codigo + "@" + d.linha + ":" + d.coluna;

(async () => {
  await MOTOR.pronto();
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), "oraculo-ts-"));
  let total = 0, iguais = 0, divergentes = 0, jsInvalido = 0;

  for (const nome of paginas) {
    if (!fs.existsSync(path.join(RAIZ, nome))) {
      console.error("não achei " + nome);
      process.exit(2);
    }
    const lista = caixasDaPagina(nome);
    if (!soErros) console.log("== " + nome + " (" + lista.length + " caixa(s))");
    for (const c of lista) {
      total++;
      const doCli = tscNaCaixa(c, pasta);
      const doMotor = (await MOTOR.rodar(c.codigo, { strict: c.strict, target: c.target, modulo: c.modulo }));
      const motor = doMotor.diagnosticos || [];
      const a = doCli.map(chave).join(" | ");
      const b = motor.map(chave).join(" | ");
      /* import.meta e top-level await só valem em módulo ESM: não dá para conferir com new Function */
      const soModulo = /\bimport\.meta\b|\bawait\b/.test(doMotor.js || "");
      let jsOk = true;
      try {
        if (doMotor.js && !soModulo) new Function(doMotor.js);
      } catch (e) {
        jsOk = false;
        jsInvalido++;
      }
      if (a === b && jsOk) {
        iguais++;
        if (!soErros) console.log("  igual ao tsc: " + c.nome + (motor.length ? " (" + motor.map((d) => d.codigo).join(", ") + ")" : " (sem diagnóstico)"));
      } else {
        divergentes++;
        console.log("  DIVERGIU: " + c.nome);
        console.log("    tsc:   " + (a || "(nada)"));
        console.log("    motor: " + (b || "(nada)"));
        if (!jsOk) console.log("    o JavaScript emitido não compila como JavaScript");
        const soUm = motor.filter((d) => !doCli.some((x) => chave(x) === chave(d)));
        const soOutro = doCli.filter((d) => !motor.some((x) => chave(x) === chave(d)));
        soUm.forEach((d) => console.log("    só no motor: " + chave(d) + " " + N.curto(d.mensagem, 90)));
        soOutro.forEach((d) => console.log("    só no tsc:   " + chave(d) + " " + N.curto(d.mensagem, 90)));
      }
    }
  }

  fs.rmSync(pasta, { recursive: true, force: true });
  console.log("\noráculo: " + iguais + "/" + total + " caixa(s) idênticas ao tsc" + (divergentes ? " · " + divergentes + " divergência(s)" : "") + (jsInvalido ? " · " + jsInvalido + " JS inválido" : ""));
  process.exit(divergentes ? 1 : 0);
})();
