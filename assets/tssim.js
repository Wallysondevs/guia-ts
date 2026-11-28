/* =====================================================================
   tssim.js — o motor do Guia TypeScript.

   Não é um modelo nem uma imitação: é o compilador do TypeScript de
   verdade (a mesma versão no Node e no navegador), rodando em memória.

   Para cada caixa:
     1. monta um programa com o arquivo `main.ts` da caixa;
     2. lê os diagnósticos reais (TS2322, TS2345, …) com linha e coluna;
     3. emite o JavaScript;
     4. roda o JavaScript emitido num sandbox com tempo limite,
        capturando o que o console.log imprimir.

   API (Node e navegador):
     TSSIM.rodar(codigo, extras) -> { ok, motivo, saida, diagnosticos, js }
     TSSIM.avaliarMeta(meta, saida, js, rodou)
     TSSIM.montarCaixa(el)      (só no navegador)

   extras: { meta, strict, target, modulo, lib }
     strict: "false" desliga o modo estrito (padrão: ligado)
     target: "ES2022" | "ES2015" | "ES5" …   (padrão: ES2022)
     modulo: "ESNext" | "CommonJS" | "None"  (padrão: ESNext)
   ===================================================================== */
(function (raiz, fabrica) {
  var api = fabrica(raiz);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (raiz) raiz.TSSIM = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (raiz) {
  "use strict";

  var VERSAO = "1.0.0";
  var ehNode = typeof process !== "undefined" && !!(process.versions && process.versions.node);
  var TS = null;       /* o módulo do compilador */
  var LIBS = null;     /* { "lib.es2022.d.ts": "conteúdo", … } */
  var carregando = null;
  var ARQUIVO = "main.ts";

  /* ------------------------------------------------------------ carregar o compilador */

  function carregarNo() {
    var fs = require("fs");
    var os = require("os");
    var path = require("path");
    var cands = [];
    if (process.env.TSLAB) cands.push(path.join(process.env.TSLAB, "node_modules/typescript"));
    cands.push(path.join(os.homedir(), "lab-ts/node_modules/typescript"));
    cands.push(path.join(__dirname, "..", "node_modules/typescript"));
    cands.push("typescript");
    var dir = null;
    for (var i = 0; i < cands.length; i++) {
      try { dir = require.resolve(cands[i] + (cands[i].endsWith("typescript") ? "" : "")); break; } catch (e) { /* tenta o próximo */ }
    }
    if (!dir) throw new Error("não achei o pacote typescript. Rode: cd ~/lab-ts && npm i typescript@5");
    TS = require(dir);
    /* sobe até a pasta do pacote (onde está o package.json) */
    var pasta = path.dirname(dir);
    for (var k = 0; k < 4 && !fs.existsSync(path.join(pasta, "package.json")); k++) pasta = path.dirname(pasta);
    var lib = path.join(pasta, "lib");
    LIBS = {};
    fs.readdirSync(lib).forEach(function (f) {
      if (/^lib\..*\.d\.ts$/.test(f)) LIBS[f] = fs.readFileSync(path.join(lib, f), "utf8");
    });
    return TS;
  }

  function baixar(url) {
    return new Promise(function (ok, falha) {
      var s = document.createElement("script");
      s.src = url;
      s.onload = function () { ok(); };
      s.onerror = function () { falha(new Error("não consegui baixar " + url)); };
      document.head.appendChild(s);
    });
  }

  function carregarNavegador() {
    return baixar("assets/vendor/typescript.js")
      .then(function () {
        if (!raiz.ts) throw new Error("typescript.js não definiu window.ts");
        TS = raiz.ts;
        return fetch("assets/vendor/tslibs.json").then(function (r) {
          if (!r.ok) throw new Error("não achei assets/vendor/tslibs.json");
          return r.json();
        });
      })
      .then(function (mapa) { LIBS = mapa; return TS; });
  }

  function pronto() {
    if (!carregando) carregando = ehNode ? Promise.resolve(carregarNo()) : carregarNavegador();
    return carregando;
  }

  /* ------------------------------------------------------------ compilar */

  function alvo(nome) {
    var t = TS.ScriptTarget[nome] !== undefined ? TS.ScriptTarget[nome] : undefined;
    if (typeof nome === "string" && /^es\d+$/i.test(nome)) {
      var m = { es5: "ES5", es2015: "ES2015", es2016: "ES2016", es2017: "ES2017", es2018: "ES2018", es2019: "ES2019", es2020: "ES2020", es2022: "ES2022", es2024: "ES2024", esnext: "ESNext" };
      t = TS.ScriptTarget[m[nome.toLowerCase()] || "ES2022"];
    }
    return t === undefined ? TS.ScriptTarget.ES2022 : t;
  }

  function tipoModulo(nome) {
    var m = { esnext: "ESNext", commonjs: "CommonJS", cjs: "CommonJS", none: "None", amd: "AMD" };
    return TS.ModuleKind[m[String(nome || "ESNext").toLowerCase()] || "ESNext"];
  }

  function opcoesDe(extras) {
    var e = extras || {};
    return {
      target: alvo(e.target),
      module: tipoModulo(e.modulo),
      strict: String(e.strict || "true") !== "false",
      noEmitOnError: false,
      skipLibCheck: true,
      esModuleInterop: true,
      allowJs: false,
      declaration: false,
      sourceMap: false,
      removeComments: false,
      newLine: TS.NewLineKind.LineFeed,
      lib: ["lib.es2022.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
      moduleResolution: TS.ModuleResolutionKind.Bundler
    };
  }

  function hospedar(arquivos, emitidos) {
    var cache = {};
    return {
      getSourceFile: function (nome, versao) {
        var texto = arquivos[nome];
        if (texto === undefined) return undefined;
        var chave = nome + "@" + versao;
        if (!cache[chave]) cache[chave] = TS.createSourceFile(nome, texto, versao, true);
        return cache[chave];
      },
      getDefaultLibFileName: function () { return "lib.es2022.d.ts"; },
      writeFile: function (nome, texto) { emitidos[nome] = texto; },
      getCurrentDirectory: function () { return "/"; },
      getDirectories: function () { return []; },
      getCanonicalFileName: function (f) { return f; },
      useCaseSensitiveFileNames: function () { return true; },
      getNewLine: function () { return "\n"; },
      fileExists: function (f) { return arquivos[f] !== undefined; },
      readFile: function (f) { return arquivos[f]; },
      directoryExists: function () { return true; },
      resolveModuleNames: function (nomes) {
        return nomes.map(function (n) {
          var f = n.replace(/\.js$/, "") + ".ts";
          return arquivos[f] !== undefined ? { resolvedFileName: f, extension: ".ts", isExternalLibraryImport: false } : undefined;
        });
      }
    };
  }

  function linhaColuna(ts, arquivo, pos) {
    var lc = arquivo.getLineAndCharacterOfPosition(pos);
    return { linha: lc.line + 1, coluna: lc.character + 1 };
  }

  function achatar(ts, msg) {
    var t = ts.flattenDiagnosticMessageText(msg, " ");
    return String(t).replace(/\s+/g, " ").trim();
  }

  /* compila em memória: devolve { diagnosticos, js, avisos } */
  function compilar(codigo, extras) {
    var ts = TS;
    var arquivos = { "main.ts": codigo };
    Object.keys(LIBS).forEach(function (k) { arquivos[k] = LIBS[k]; });
    var emitidos = {};
    var programa = ts.createProgram([ARQUIVO], opcoesDe(extras), hospedar(arquivos, emitidos));

    var diagnosticos = [];
    var vistos = {};
    ts.getPreEmitDiagnostics(programa).forEach(function (d) {
      if (!d.file) return;
      if (d.file.fileName !== ARQUIVO) return; /* erro de lib não é do leitor */
      var lc = linhaColuna(ts, d.file, d.start || 0);
      var item = {
        codigo: "TS" + d.code,
        linha: lc.linha,
        coluna: lc.coluna,
        mensagem: achatar(ts, d.messageText)
      };
      var chave = item.codigo + ":" + item.linha + ":" + item.coluna;
      if (vistos[chave]) return;
      vistos[chave] = 1;
      diagnosticos.push(item);
    });
    diagnosticos.sort(function (a, b) { return a.linha - b.linha || a.coluna - b.coluna; });

    programa.emit();
    var js = emitidos["main.js"];
    if (js === undefined) js = "";
    js = js.replace(/^\/\/# sourceMappingURL=.*$/m, "").replace(/\s+$/, "");
    return { diagnosticos: diagnosticos, js: js };
  }

  /* ------------------------------------------------------------ rodar o JS emitido */

  function formatar(v) {
    if (typeof v === "string") return v;
    try { return JSON.stringify(v); } catch (e) { return String(v); }
  }

  function executarNo(js) {
    var vm = require("vm");
    var linhas = [];
    var registro = function () {
      linhas.push(Array.prototype.map.call(arguments, formatar).join(" "));
    };
    var ctx = {
      console: { log: registro, info: registro, warn: registro, error: registro },
      Math: Math, JSON: JSON, Date: Date, Number: Number, String: String, Boolean: Boolean,
      Array: Array, Object: Object, Map: Map, Set: Set, Promise: Promise, RegExp: RegExp, Error: Error
    };
    try {
      vm.runInNewContext(js, ctx, { timeout: 2000 });
    } catch (e) {
      if (e && e.code === "ERR_SCRIPT_EXECUTION_TIMEOUT") linhas.push("⨯ demorou demais (laço infinito?)");
      else linhas.push("⨯ " + ((e && e.message) || e));
    }
    return linhas.join("\n");
  }

  function executarNavegador(js) {
    return new Promise(function (ok) {
      var preludio = "var __out=[];var __p=function(){__out.push(Array.prototype.map.call(arguments,function(v){return typeof v==='string'?v:(function(){try{return JSON.stringify(v)}catch(e){return String(v)}})()}).join(' '));};var console={log:__p,info:__p,warn:__p,error:__p};";
      var fonte = preludio + "\ntry{\n" + js + "\n}catch(e){__p('⨯ '+(e&&e.message||e));}\nself.postMessage(__out.join('\\n'));";
      var url = null;
      var w = null;
      var acabou = false;
      function fim(texto) {
        if (acabou) return;
        acabou = true;
        try { if (w) w.terminate(); } catch (e) { /* já foi */ }
        try { if (url) URL.revokeObjectURL(url); } catch (e) { /* já foi */ }
        ok(texto);
      }
      try {
        url = URL.createObjectURL(new Blob([fonte], { type: "text/javascript" }));
        w = new Worker(url);
      } catch (e) {
        fim("⨯ não consegui rodar aqui: " + ((e && e.message) || e));
        return;
      }
      w.onmessage = function (ev) { fim(String(ev.data == null ? "" : ev.data)); };
      w.onerror = function (ev) { fim("⨯ " + ((ev && ev.message) || "erro ao rodar")); };
      setTimeout(function () { fim("⨯ demorou demais (laço infinito?)"); }, 3000);
    });
  }

  function podeExecutar(js) {
    /* módulo ESNext: import/export no topo não roda em Function/Worker sem bundler */
    return !/^\s*(import|export)\s/m.test(js);
  }

  /* ------------------------------------------------------------ saída */

  function montarSaida(r, rodou) {
    var l = [];
    l.push("diagnósticos");
    if (!r.diagnosticos.length) {
      l.push("  nenhum — compila sem erro");
    } else {
      r.diagnosticos.forEach(function (d) {
        l.push("  " + d.codigo + " · linha " + d.linha + ", coluna " + d.coluna + " · " + d.mensagem);
      });
    }
    l.push("js emitido");
    l.push(r.js ? r.js.replace(/^/gm, "  ") : "  (nada)");
    if (rodou !== null && rodou !== undefined) {
      l.push("rodou");
      l.push(rodou ? rodou.replace(/^/gm, "  ") : "  (sem saída no console)");
    }
    return l.join("\n");
  }

  async function rodar(codigo, extras) {
    var e = extras || {};
    await pronto();
    var r;
    try {
      r = compilar(String(codigo == null ? "" : codigo).replace(/\s+$/, ""), e);
    } catch (err) {
      return { ok: false, motivo: "o compilador falhou: " + ((err && err.message) || err), saida: "⨯ " + ((err && err.message) || err), diagnosticos: [], js: "" };
    }

    var rodou = null;
    if (r.js && podeExecutar(r.js)) rodou = ehNode ? executarNo(r.js) : await executarNavegador(r.js);

    var saida = montarSaida(r, rodou);
    var res = { ok: true, motivo: "", saida: saida, diagnosticos: r.diagnosticos, js: r.js, rodou: rodou };
    if (e.meta) {
      var m = avaliarMeta(e.meta, saida, r.js, rodou, r.diagnosticos);
      res.ok = m.ok;
      res.motivo = m.motivo;
      if (!m.ok) res.saida = "⨯ meta não cumprida: " + m.motivo + "\n" + saida;
    }
    return res;
  }

  /* ------------------------------------------------------------ metas

     data-goal="erro:TS2322;;js:const total = 10;;rodou:10;;texto:compila sem erro;;ok:"

       ok:      exige zero diagnósticos
       erro:    exige um diagnóstico com esse código (TS2322) e a mensagem
       texto:   o trecho aparece em algum lugar da saída
       nao:     o trecho NÃO aparece na saída
       js:      o trecho aparece no JavaScript emitido
       rodou:   o trecho aparece no que o console imprimiu
  */
  function avaliarMeta(meta, saida, js, rodou, diagnosticos) {
    var partes = String(meta).split(";;").map(function (s) { return s.trim(); }).filter(Boolean);
    var diags = diagnosticos || [];
    for (var i = 0; i < partes.length; i++) {
      var p = partes[i];
      var sep = p.indexOf(":");
      var tipo = sep === -1 ? "texto" : p.slice(0, sep).trim();
      var alvo = sep === -1 ? p : p.slice(sep + 1).trim();
      if (tipo === "ok") {
        if (diags.length) return { ok: false, motivo: "ainda tem " + diags.length + " diagnóstico(s): " + diags[0].codigo + " " + diags[0].mensagem };
      } else if (tipo === "erro") {
        var querido = alvo.replace(/^TS/i, "");
        var achou = diags.filter(function (d) {
          return d.codigo.replace(/^TS/, "") === querido || (d.mensagem || "").indexOf(alvo) !== -1;
        })[0];
        if (!achou) return { ok: false, motivo: "o compilador não reclamou de «" + alvo + "»" + (diags.length ? " (reclamou de " + diags.map(function (d) { return d.codigo; }).join(", ") + ")" : " (compilou sem erro)") };
      } else if (tipo === "texto") {
        if (saida.indexOf(alvo) === -1) return { ok: false, motivo: "não apareceu «" + alvo + "» na saída" };
      } else if (tipo === "nao") {
        if (saida.indexOf(alvo) !== -1) return { ok: false, motivo: "não devia aparecer «" + alvo + "»" };
      } else if (tipo === "js") {
        if (String(js || "").indexOf(alvo) === -1) return { ok: false, motivo: "o JavaScript emitido não tem «" + alvo + "»" };
      } else if (tipo === "rodou") {
        if (String(rodou || "").indexOf(alvo) === -1) return { ok: false, motivo: "o console não imprimiu «" + alvo + "» (imprimiu: " + JSON.stringify(String(rodou || "").slice(0, 120)) + ")" };
      } else {
        return { ok: false, motivo: "meta desconhecida «" + tipo + "» (use ok, erro, texto, nao, js ou rodou)" };
      }
    }
    return { ok: true, motivo: "" };
  }

  async function fecharBanco() { /* não há processo para fechar: tudo roda em memória */ }

  /* =================================================================
     UI das caixas (só no navegador)
     ================================================================= */
  function montarCaixa(cx) {
    if (cx.getAttribute("data-montada")) return;
    cx.setAttribute("data-montada", "1");

    var editor = cx.querySelector("pre.ts");
    var painel = cx.querySelector("pre.out");
    var solucao = cx.querySelector("pre.solucao");
    if (!editor || !painel) return;

    var fonte = editor.textContent.replace(/^\n/, "");

    var nome = document.createElement("p");
    nome.className = "try-nome";
    nome.textContent = "main.ts · ana@notebook · TypeScript 5.9";
    cx.insertBefore(nome, editor);

    editor.setAttribute("contenteditable", "true");
    editor.setAttribute("spellcheck", "false");
    editor.setAttribute("role", "textbox");
    editor.setAttribute("aria-label", "editor TypeScript");
    editor.classList.add("try-editor");

    var barra = document.createElement("div");
    barra.className = "try-bar";

    var status = document.createElement("p");
    status.className = "try-status";
    status.setAttribute("aria-live", "polite");

    var seq = 0;
    var extras = function () {
      return {
        strict: cx.getAttribute("data-strict") || "true",
        target: cx.getAttribute("data-target") || "ES2022",
        modulo: cx.getAttribute("data-modulo") || "ESNext"
      };
    };
    var lerEditor = function () { return editor.textContent.replace(/^\n/, ""); };
    var escreverEditor = function (t) { editor.textContent = t; };

    function botao(rotulo, classe, acao) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = classe;
      b.textContent = rotulo;
      b.addEventListener("click", acao);
      return b;
    }

    async function rodarAgora() {
      var meu = ++seq;
      barra.classList.add("rodando");
      status.textContent = "compilando…";
      status.className = "try-status";
      painel.textContent = "\n  carregando o compilador (uma vez só)…\n";
      try {
        var r = await rodar(lerEditor(), extras());
        if (meu !== seq) return;
        painel.textContent = "\n" + (r.saida || "") + "\n";
        status.textContent = r.diagnosticos && r.diagnosticos.length
          ? r.diagnosticos.length + " diagnóstico(s) do compilador"
          : "compilou sem erro";
        status.className = "try-status " + (r.diagnosticos && r.diagnosticos.length ? "falhou" : "ok");
      } catch (e) {
        if (meu !== seq) return;
        painel.textContent = "\n⨯ " + ((e && e.message) || e) + "\n";
        status.textContent = "erro";
        status.className = "try-status falhou";
      } finally {
        if (meu === seq) barra.classList.remove("rodando");
      }
    }

    async function verificar() {
      var meta = cx.getAttribute("data-goal") || "";
      if (!meta) { status.textContent = "esta caixa não tem meta"; return; }
      var meu = ++seq;
      try {
        var op = extras();
        op.meta = meta;
        var r = await rodar(lerEditor(), op);
        if (meu !== seq) return;
        painel.textContent = "\n" + (r.saida || "") + "\n";
        status.textContent = r.ok ? "isso! missão cumprida" : "ainda não: " + (r.motivo || "a meta não foi cumprida");
        status.className = "try-status " + (r.ok ? "ok" : "falhou");
      } catch (e) {
        if (meu !== seq) return;
        status.textContent = "ainda não: " + ((e && e.message) || e);
        status.className = "try-status falhou";
      }
    }

    barra.appendChild(botao("Rodar", "try-rodar", rodarAgora));
    barra.appendChild(botao("Verificar", "try-verificar secondary", verificar));
    if (solucao) {
      barra.appendChild(botao("Ver solução", "try-solucao secondary", function () {
        escreverEditor(solucao.textContent.replace(/^\n/, ""));
        rodarAgora();
      }));
    }
    barra.appendChild(botao("Restaurar", "try-restaurar secondary", function () {
      escreverEditor(fonte);
      painel.textContent = "";
      status.textContent = "";
      status.className = "try-status";
    }));
    var versao = document.createElement("span");
    versao.className = "try-largura";
    versao.textContent = "tsc 5.9.3";
    barra.appendChild(versao);

    cx.insertBefore(barra, painel);
    cx.appendChild(status);
  }

  function iniciarUI() {
    document.querySelectorAll(".tryts").forEach(montarCaixa);
    raiz.__pgPronto = true;
    raiz.__pgDiag = function () {
      return { caixas: document.querySelectorAll(".tryts").length, versao: "tssim " + VERSAO, node: false };
    };
  }

  var api = {
    rodar: rodar,
    avaliarMeta: avaliarMeta,
    compilar: compilar,
    pronto: pronto,
    fecharBanco: fecharBanco,
    versao: VERSAO,
    montarCaixa: montarCaixa
  };

  if (!ehNode) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciarUI);
    else iniciarUI();
  }
  return api;
});
