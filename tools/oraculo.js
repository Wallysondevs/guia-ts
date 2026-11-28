#!/usr/bin/env node
/* oraculo.js — a verdade vem do Next.js de verdade.

   Pega a árvore de arquivos de uma caixa (ou de uma página inteira), escreve num diretório
   temporário, roda `next build` real (o next instalado em ~/lab-next) e devolve:
     - a tabela de rotas impressa pelo build
     - o HTML gerado para cada rota
     - o erro real, quando o build falha

   Uso:
     node tools/oraculo.js --codigo tmp/caixa.txt [--rota /]     # uma árvore
     node tools/oraculo.js pagina.html                            # todas as caixas .tryts
     node tools/oraculo.js --comparar pagina.html                 # compara com o motor (assets/tssim.js)

   Sai com 1 quando divergir (modo --comparar).
*/
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const RAIZ = path.join(__dirname, "..");
const LAB = process.env.LAB_NEXT || path.join(os.homedir(), "lab-next");
const NEXT_BIN = path.join(LAB, "node_modules/.bin/next");

/* ---------- ler as caixas de uma página (ou um arquivo de árvore) ---------- */
function arvoresDoHtml(arquivo) {
  const html = fs.readFileSync(arquivo, "utf8");
  const caixas = [];
  const re = /<div[^>]*class="[^"]*tryts[^"]*"[^>]*>/g;
  let m;
  while ((m = re.exec(html))) {
    const ini = m.index;
    const fim = html.indexOf("</div>", ini);
    const bloco = html.slice(ini, fim);
    const meta = (m[0].match(/data-goal="([^"]*)"/) || [])[1] || "";
    const rota = (m[0].match(/data-rota="([^"]*)"/) || [])[1] || "/";
    const codigos = [...bloco.matchAll(/<pre[^>]*class="[^"]*jsx[^"]*"[^>]*>([\s\S]*?)<\/pre>/g)]
      .map((x) => x[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&quot;/g, '"'));
    if (codigos.length) caixas.push({ indice: caixas.length + 1, codigo: codigos[0], meta, rota });
  }
  return caixas;
}

/* ---------- montar o projeto e rodar o build real ---------- */
function montarProjeto(arvoreTexto, destino) {
  fs.rmSync(destino, { recursive: true, force: true });
  fs.mkdirSync(destino, { recursive: true });
  const marcador = /^\s*(?:\/\/|\/\*)\s*(app\/[A-Za-z0-9_\-\[\]\.\/\(\)]*\.(?:jsx|js|tsx|ts|css))\s*(?:\*\/)?\s*$/;
  const linhas = arvoreTexto.replace(/\r\n/g, "\n").split("\n");
  let atual = null;
  const buffers = {};
  for (const linha of linhas) {
    const m = linha.match(marcador);
    if (m) { atual = m[1]; buffers[atual] = []; continue; }
    if (atual) buffers[atual].push(linha);
  }
  const arquivos = Object.keys(buffers);
  if (!arquivos.length) throw new Error("a árvore não tem nenhum caminho app/… na primeira linha");
  for (const rel of arquivos) {
    const alvo = path.join(destino, rel);
    fs.mkdirSync(path.dirname(alvo), { recursive: true });
    fs.writeFileSync(alvo, buffers[rel].join("\n").replace(/^\n+/, ""));
  }
  fs.writeFileSync(path.join(destino, "next.config.mjs"), 'export default { eslint: { ignoreDuringBuilds: true } };\n');
  fs.writeFileSync(path.join(destino, "package.json"), JSON.stringify({ name: "caixa", private: true, type: "module" }, null, 1));
  /* o projeto precisa achar o next/react instalados no laboratório */
  const nm = path.join(destino, "node_modules");
  if (!fs.existsSync(nm)) fs.symlinkSync(path.join(LAB, "node_modules"), nm);
  return arquivos;
}

function rodarBuild(destino) {
  const env = Object.assign({}, process.env, { NEXT_TELEMETRY_DISABLED: "1", CI: "1" });
  try {
    const saida = execFileSync(NEXT_BIN, ["build"], {
      cwd: destino, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 240000
    });
    return { ok: true, saida };
  } catch (e) {
    return { ok: false, saida: (e.stdout || "") + (e.stderr || ""), codigo: e.status };
  }
}

/* a tabela de rotas: o trecho entre "Route (app)" e a última linha de legenda */
function tabela(saida) {
  const i = saida.indexOf("Route (app)");
  if (i === -1) return null;
  const linhas = saida.slice(i).split("\n");
  const fim = linhas.findIndex((l) => /^\s*$/.test(l) && linhas[linhas.indexOf(l) + 1] && /^[○ƒ●λ]/.test(linhas[linhas.indexOf(l) + 1]));
  return linhas.slice(0, fim === -1 ? 12 : fim).join("\n").replace(/\s+$/gm, "");
}

function htmlDaRota(destino, rota) {
  const rel = rota === "/" ? "index.html" : rota.replace(/^\//, "").replace(/\/$/, "") + ".html";
  const candidatos = [
    path.join(destino, ".next/server/app", rel),
    path.join(destino, "out", rel)
  ];
  /* rota dinâmica ([id]) não vira arquivo: procura o .html/.rsc que o build deixou */
  for (const c of candidatos) if (fs.existsSync(c)) return fs.readFileSync(c, "utf8");
  const base = path.join(destino, ".next/server/app");
  if (fs.existsSync(base)) {
    const pilha = [base];
    while (pilha.length) {
      const d = pilha.pop();
      for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const alvo = path.join(d, f.name);
        if (f.isDirectory()) pilha.push(alvo);
        else if (f.name.endsWith(".html") && alvo.includes(rota.replace(/^\//, ""))) return fs.readFileSync(alvo, "utf8");
      }
    }
  }
  return null;
}

function textoDoHtml(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<head[\s\S]*?<\/head>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ").trim();
}

/* ---------- comparar o motor com o build real ---------- */
async function comparar(arvore, rota) {
  const nb = require(path.join(RAIZ, "assets/tssim.js"));
  /* o projeto tem de nascer dentro do laboratório: o Turbopack não resolve next via symlink para fora da raiz */
  const destino = path.join(LAB, "_caixas", "proj-" + Math.abs(hash(arvore + rota)));
  montarProjeto(arvore, destino);
  const build = rodarBuild(destino);
  const motor = await nb.rodar(arvore, { rota });
  const real = {
    ok: build.ok,
    tabela: build.ok ? tabela(build.saida) : null,
    texto: build.ok ? textoDoHtml(htmlDaRota(destino, rota) || "") : null,
    erro: build.ok ? null : (function () {
      /* o Turbopack embrulha o erro real: pega a última linha "Error:" que não seja o embrulho */
      const linhas = build.saida.split("\n").filter((l) => /Error: /.test(l)).map((l) => l.replace(/^.*?Error: /, "").trim());
      const uteis = linhas.filter((l) => !/Turbopack build failed/.test(l));
      return (uteis[uteis.length - 1] || linhas[linhas.length - 1] || build.saida.split("\n").slice(-6).join(" ")).trim();
    })()
  };
  const meuTexto = textoDoHtml(motor.html || "");
  const problemas = [];
  if (real.ok !== motor.ok) problemas.push("ok divergiu: real=" + real.ok + " motor=" + motor.ok);
  if (real.ok && motor.ok) {
    if (real.texto === "" || real.texto === null) {
      /* rota dinâmica: o build real não pré-renderiza HTML, então só a tabela é comparável */
    } else if (real.texto !== meuTexto) problemas.push("texto divergiu\n   real: " + real.texto.slice(0, 200) + "\n   motor: " + meuTexto.slice(0, 200));
    const rotasReais = (real.tabela || "").split("\n").filter((l) => /[┌├└]/.test(l)).map((l) => l.replace(/^[┌├└]\s*[○ƒ●λ]\s*/, "").trim());
    const rotasMinhas = (motor.rotas || []).concat(["/_not-found"]).sort();
    const faltando = rotasReais.filter((r) => !rotasMinhas.some((x) => x.replace(/\/$/, "") === r.replace(/\/$/, "")));
    if (faltando.length) problemas.push("rotas que o real tem e o motor não: " + faltando.join(", "));
  }
  if (!real.ok && !motor.ok) {
    const semPonto = (t) => String(t || "").split(".")[0].trim().slice(0, 45);
    const parecido = real.erro && motor.motivo && (real.erro.includes(semPonto(motor.motivo)) || motor.motivo.includes(semPonto(real.erro)));
    problemas.push(parecido ? "ok" : "erros diferentes:\n   real: " + real.erro + "\n   motor: " + motor.motivo);
  }
  const limpos = problemas.filter((p) => p !== "ok");
  if (limpos.length === 0) fs.rmSync(destino, { recursive: true, force: true });
  return { ok: limpos.length === 0, problemas: limpos, real, motor: { ok: motor.ok, motivo: motor.motivo, texto: meuTexto }, destino };
}

function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

module.exports = { montarProjeto, rodarBuild, comparar, arvoresDoHtml, textoDoHtml, tabela };

/* ---------- CLI ---------- */
if (require.main === module) {
  (async () => {
    const args = process.argv.slice(2);
    const valor = (n, p) => { const i = args.indexOf(n); return i === -1 ? p : args[i + 1]; };
    const codigoArq = valor("--codigo", null);
    const pagina = args.find((a) => a.endsWith(".html"));
    const rota = valor("--rota", "/");
    const modoComparar = args.includes("--comparar");
    const caixas = codigoArq
      ? [{ indice: 1, codigo: fs.readFileSync(codigoArq, "utf8"), rota, meta: "" }]
      : pagina ? arvoresDoHtml(pagina) : [];
    if (!caixas.length) { console.error("uso: node tools/oraculo.js --codigo tmp/caixa.txt | pagina.html [--comparar] [--rota /]"); process.exit(2); }

    let falhas = 0;
    for (const c of caixas) {
      const r = await comparar(c.codigo, c.rota);
      const titulo = (pagina || codigoArq) + " #" + c.indice;
      if (modoComparar) {
        console.log("== " + titulo + ": " + (r.ok ? "motor igual ao Next real" : "DIVERGIU"));
        r.problemas.forEach((p) => console.log("   - " + p));
        if (!r.ok) falhas++;
      } else {
        console.log("== " + titulo);
        console.log(r.real.ok ? (r.real.tabela + "\n\n" + (r.real.texto || "").slice(0, 300)) : "⨯ " + r.real.erro);
      }
    }
    process.exit(falhas ? 1 : 0);
  })();
}
