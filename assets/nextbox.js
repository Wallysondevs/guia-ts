/* =====================================================================
   nextbox.js — o motor das caixas do Guia Next.js.

   O que ele faz, de verdade:
   - lê uma árvore de arquivos (app/layout.jsx, app/page.jsx, app/produtos/[id]/page.jsx…)
   - resolve as rotas pelas convenções do App Router (page, layout, [param], [...slug], (grupo))
   - compila cada arquivo com o esbuild (JSX → JS, o mesmo compilador nos dois lados)
   - executa os componentes com o React 19 (renderToStaticMarkup), resolvendo componentes
     async como o servidor do Next faz
   - devolve a tabela de rotas no formato do `next build` e o HTML renderizado

   O que ele NÃO faz: substituir o build do Next. Todo texto que ele imprime é conferido
   contra um `next build` real (16.x) por tools/oraculo.js e tools/verificar-saidas.js.
   ===================================================================== */
(function (raiz) {
  "use strict";

  var ehNode = typeof window === "undefined";
  var cacheCompilado = {};
  var esbuild = null;
  var React = null;
  var ReactDOMServer = null;
  var jsxRuntime = null;

  /* ---------- carregamento dos motores (Node x navegador) ---------- */
  var baseDoNode = null;
  function baseModulos() {
    if (!baseDoNode) carregarNoNode();
    return baseDoNode;
  }

  function carregarNoNode() {
    var caminhos = [
      process.env.NEXTBOX_MODULES || "",
      require("path").join(process.env.HOME || "/home/wallyson", "lab-next/node_modules"),
      require("path").join(__dirname, "..", "node_modules")
    ].filter(Boolean);
    var erro = null;
    for (var i = 0; i < caminhos.length; i++) {
      try {
        var e = require(require("path").join(caminhos[i], "esbuild-wasm"));
        var r = require(require("path").join(caminhos[i], "react"));
        var s = require(require("path").join(caminhos[i], "react-dom/server"));
        baseDoNode = caminhos[i];
        return { esbuild: e, React: r, ReactDOMServer: s };
      } catch (x) { erro = x; }
    }
    throw new Error("não achei esbuild-wasm/react/react-dom (tentei " + caminhos.join(", ") + "): " + (erro && erro.message));
  }

  var promessaPronto = null;
  function pronto() {
    if (!promessaPronto) promessaPronto = preparar();
    return promessaPronto;
  }

  async function preparar() {
    if (React) return;
    if (ehNode) {
      var m = carregarNoNode();
      esbuild = m.esbuild; React = m.React; ReactDOMServer = m.ReactDOMServer;
      await esbuild.initialize({});
      return;
    }
    /* navegador: tools/empacotar.js gera assets/vendor/nextbox.bundle.js, que expõe
       window.__NEXTBOX_VENDOR = { esbuild, React, ReactDOMServer } */
    var v = raiz.__NEXTBOX_VENDOR;
    if (!v) throw new Error("bundle do motor não carregado (assets/vendor/nextbox.bundle.js)");
    esbuild = v.esbuild; React = v.React; ReactDOMServer = v.ReactDOMServer;
    jsxRuntime = v.jsxRuntime || null;
    await esbuild.initialize({ wasmURL: raiz.__NEXTBOX_WASM || "assets/vendor/esbuild.wasm" });
  }

  /* ---------- 1. ler a árvore de arquivos do código da caixa ---------- */
  /* Cada arquivo começa com um comentário de caminho:
       // app/page.jsx
     Seguido do conteúdo até o próximo marcador. */
  var MARCA = /^\s*(?:\/\/|\/\*)\s*(app\/[A-Za-z0-9_\-\[\]\.\/\(\)]*\.(?:jsx|js|tsx|ts|css))\s*(?:\*\/)?\s*$/;
  var MARCA_ALT = /^\s*#\s*(app\/[A-Za-z0-9_\-\[\]\.\/\(\)]*\.(?:jsx|js|tsx|ts|css))\s*$/;

  function lerArvore(codigo) {
    var linhas = String(codigo).replace(/\r\n/g, "\n").split("\n");
    var arquivos = {};
    var atual = null;
    var buffer = [];
    var fechar = function () {
      if (atual) arquivos[atual] = buffer.join("\n").replace(/^\n+/, "").replace(/\s+$/, "");
    };
    for (var i = 0; i < linhas.length; i++) {
      var m = linhas[i].match(MARCA) || linhas[i].match(MARCA_ALT);
      if (m) { fechar(); atual = m[1]; buffer = []; continue; }
      if (atual) buffer.push(linhas[i]);
    }
    fechar();
    if (!Object.keys(arquivos).length) {
      throw new ErroDeUso("a caixa precisa de pelo menos um arquivo com o caminho na primeira linha, assim:\n  // app/page.jsx");
    }
    return arquivos;
  }

  function ErroDeUso(msg) { this.name = "ErroDeUso"; this.message = msg; }
  ErroDeUso.prototype = Object.create(Error.prototype);

  /* ---------- 2. resolver as rotas pelas convenções do App Router ---------- */
  var ESPECIAIS = ["page", "layout", "template", "loading", "error", "not-found", "global-error", "route"];

  function ehGrupo(seg) { return seg.charAt(0) === "(" && seg.charAt(seg.length - 1) === ")"; }
  function ehParalela(seg) { return seg.charAt(0) === "@"; }

  function analisarRotas(arquivos) {
    var rotas = [];
    Object.keys(arquivos).sort().forEach(function (caminho) {
      var partes = caminho.replace(/^app\//, "").split("/");
      var arquivo = partes.pop();
      var nome = arquivo.replace(/\.(jsx|js|tsx|ts)$/, "");
      if (ESPECIAIS.indexOf(nome) === -1) return;
      var url = "/" + partes.filter(function (s) { return s && !ehGrupo(s) && !ehParalela(s); }).join("/");
      url = url.replace(/\/+$/, "") || "/";
      rotas.push({
        caminho: caminho, tipo: nome, url: url,
        segmentos: partes,
        dinamica: /\[.*\]/.test(url),
        catchAll: /\[\.\.\./.test(url)
      });
    });
    return rotas;
  }

  function tabelaDeRotas(rotas) {
    var urls = {};
    rotas.filter(function (r) { return r.tipo === "page" || r.tipo === "route"; }).forEach(function (r) { urls[r.url] = r; });
    var lista = Object.keys(urls).sort();
    var comNot = lista.concat(["/_not-found"]).sort();
    var largura = Math.max.apply(null, comNot.map(function (u) { return u.length; })) + 2;
    var linhas = ["Route (app)"];
    comNot.forEach(function (u, i) {
      var r = urls[u];
      var simbolo = r && r.dinamica ? "ƒ" : "○";
      var marca = i === 0 ? "┌" : (i === comNot.length - 1 ? "└" : "├");
      linhas.push(marca + " " + simbolo + " " + u.padEnd(largura));
    });
    linhas.push("");
    linhas.push("○  (Static)  prerendered as static content");
    linhas.push("ƒ  (Dynamic)  server-rendered on demand");
    return linhas.join("\n");
  }

  /* ---------- 3. validações que reproduzem os erros do Next ---------- */
  function validar(arquivos, rotas) {
    var temLayoutRaiz = arquivos["app/layout.jsx"] || arquivos["app/layout.js"] || arquivos["app/layout.tsx"] || arquivos["app/layout.ts"];
    var temPagina = rotas.some(function (r) { return r.tipo === "page" && r.url === "/"; });
    if (temPagina && !temLayoutRaiz) {
      return "page.jsx doesn't have a root layout. To fix this error, make sure every page has a root layout.";
    }
    if (temLayoutRaiz && !/<html[\s>]/.test(temLayoutRaiz) && !/React\.createElement\(\s*["']html["']/.test(temLayoutRaiz)) {
      return "The root layout must contain <html> and <body> tags.";
    }
    var semExport = Object.keys(arquivos).filter(function (c) {
      return /^app\//.test(c) && /\.(jsx|tsx)$/.test(c) &&
        ESPECIAIS.indexOf(c.split("/").pop().replace(/\.(jsx|tsx)$/, "")) !== -1 &&
        !/export\s+default/.test(arquivos[c]);
    });
    if (semExport.length) {
      var alvo = semExport[0];
      var nome2 = alvo.split("/").pop().replace(/\.(jsx|tsx)$/, "");
      return "The " + nome2 + " file must export a default React component: " + alvo + " não tem export default.";
    }
    return null;
  }

  /* ---------- 4. compilar com o esbuild (JSX → JS) ---------- */
  async function compilar(caminho, fonte) {
    var chave = caminho + "\u0000" + fonte;
    if (cacheCompilado[chave]) return cacheCompilado[chave];
    var ext = caminho.slice(caminho.lastIndexOf("."));
    var loader = ext === ".tsx" ? "tsx" : ext === ".ts" ? "ts" : "jsx";
    var r = await esbuild.transform(fonte, {
      loader: loader, jsx: "automatic", format: "cjs", target: "es2020", sourcefile: caminho
    });
    cacheCompilado[chave] = r.code;
    return r.code;
  }

  /* transforma o CommonJS gerado em um objeto de exports executável */
  function executar(codigo, caminho, escopo) {
    var module = { exports: {} };
    var exigir = function (mod) {
      if (mod === "react/jsx-runtime" || mod === "react/jsx-dev-runtime") {
        if (ehNode) return require(require("path").join(baseModulos(), mod));
        if (jsxRuntime) return jsxRuntime;
        throw new Error("react/jsx-runtime não veio no pacote do motor (rode node tools/empacotar.js)");
      }
      if (mod === "next/headers") return escopoNextHeaders(escopo && escopo.__extras);
      if (escopo && escopo[mod]) return escopo[mod];
      if (ehNode) return require(require("path").join(baseModulos(), mod));
      throw new Error("import não disponível na caixa: " + mod);
    };
    var fn = new Function("module", "exports", "require", "React", codigo);
    fn(module, module.exports, exigir, React);
    return module.exports;
  }

  /* ---------- 5. renderizar resolvendo componentes async (como o servidor) ---------- */
  async function resolverArvore(no, props) {
    if (no == null || typeof no === "boolean") return no;
    if (typeof no === "string" || typeof no === "number") return no;
    if (Array.isArray(no)) {
      var saida = [];
      for (var i = 0; i < no.length; i++) saida.push(await resolverArvore(no[i]));
      return saida;
    }
    if (!React.isValidElement(no)) return no;
    var tipo = no.type;
    if (typeof tipo === "function") {
      var res = tipo(no.props);
      if (res && typeof res.then === "function") res = await res;
      return resolverArvore(res);
    }
    var filhos = no.props && no.props.children;
    if (filhos === undefined) return no;
    var novos = await resolverArvore(filhos);
    var props = Object.assign({}, no.props);
    delete props.children;
    if (!Array.isArray(novos)) novos = [novos];
    return React.cloneElement.apply(React, [no, props].concat(novos));
  }

  /* next/headers dentro da caixa: Headers reais e um cookie que vem do data-cookie da caixa */
  function escopoNextHeaders(extras) {
    var cab = new Headers((extras && extras.headers) || {});
    var jar = String((extras && extras.cookie) || "");
    return {
      headers: function () { return Promise.resolve(cab); },
      cookies: function () {
        return Promise.resolve({
          get: function (nome) {
            var m = jar.match(new RegExp("(?:^|; )" + nome + "=([^;]*)"));
            return m ? { name: nome, value: decodeURIComponent(m[1]) } : undefined;
          },
          getAll: function () {
            return jar ? jar.split("; ").map(function (par) {
              var i = par.indexOf("=");
              return { name: par.slice(0, i), value: decodeURIComponent(par.slice(i + 1)) };
            }) : [];
          },
          has: function (nome) { return new RegExp("(?:^|; )" + nome + "=").test(jar); }
        });
      }
    };
  }

  /* ---------- 6. montar layout + page de uma rota ---------- */
  function rotasPara(url) {
    return null;
  }

  function montar(alvo, url, arquivos, rotas) {
    if (!alvo) return null;
    var cadeia = [];
    for (var i = alvo.segmentos.length; i >= 0; i--) {
      var segs = alvo.segmentos.slice(0, i);
      var prefixo = "app/" + segs.join("/");
      if (segs.length === 0) prefixo = "app";
      var lay = null;
      [".jsx", ".tsx", ".js", ".ts"].forEach(function (ext) {
        if (!lay && arquivos[prefixo + "/layout" + ext]) lay = prefixo + "/layout" + ext;
      });
      if (lay) cadeia.unshift(lay);
    }
    if (!cadeia.length) cadeia.unshift("app/layout.jsx");
    return { arquivo: alvo.caminho, cadeia: cadeia, params: extrairParams(alvo.url, url) };
  }

  function casarRota(rotas, url) {
    var paginas = rotas.filter(function (r) { return r.tipo === "page" || r.tipo === "route"; });
    var exata = paginas.filter(function (r) { return r.url === url; })[0];
    if (exata) return exata;
    var pedacos = url.split("/").filter(Boolean);
    for (var i = 0; i < paginas.length; i++) {
      var padrao = paginas[i].url.split("/").filter(Boolean);
      var casa = true;
      var pe = 0;
      for (var j = 0; j < padrao.length; j++) {
        var seg = padrao[j];
        if (/^\[\.\.\..+\]$/.test(seg)) { pe = pedacos.length; break; }
        if (/^\[.+\]$/.test(seg)) { if (pe >= pedacos.length) { casa = false; break; } pe++; continue; }
        if (padrao[j] !== pedacos[pe]) { casa = false; break; }
        pe++;
      }
      if (casa && pe === pedacos.length) return paginas[i];
    }
    return null;
  }

  function extrairParams(padrao, url) {
    var p = padrao.split("/").filter(Boolean);
    var u = url.split("/").filter(Boolean);
    var params = {};
    for (var i = 0; i < p.length; i++) {
      var seg = p[i];
      if (/^\[\.\.\..+\]$/.test(seg)) params[seg.slice(4, -1)] = u.slice(i);
      else if (/^\[.+\]$/.test(seg)) params[seg.slice(1, -1)] = u[i];
    }
    return params;
  }

  /* ---------- API pública ---------- */
  async function rodar(codigo, extras) {
    extras = extras || {};
    await pronto();
    var arquivos, rotas;
    try {
      arquivos = lerArvore(codigo);
      rotas = analisarRotas(arquivos);
      var erroConvencao = validar(arquivos, rotas);
      if (erroConvencao) return { ok: false, motivo: erroConvencao, saida: "⨯ " + erroConvencao, falhou: true };
    } catch (e) {
      return { ok: false, motivo: e.message, saida: "⨯ " + e.message, falhou: true };
    }

    var pedida = extras.rota || null;
    var primeira = function () {
      var p = rotas.filter(function (r) { return r.tipo === "page" || r.tipo === "route"; });
      return p.filter(function (r) { return r.url === "/"; })[0] || p[0];
    };
    var alvo = pedida ? (casarRota(rotas, pedida) || primeira()) : primeira();
    if (!alvo) return { ok: false, motivo: "nenhuma página para renderizar", saida: "⨯ nenhuma página (falta app/page.jsx)", falhou: true };
    var url = pedida || alvo.url;

    var escopo = { react: React, __extras: { headers: extras.headers || {}, cookie: extras.cookie || "" } };
    var modulos = {};
    var ordem = [];
    var montagem = montar(alvo, url, arquivos, rotas);
    (montagem ? montagem.cadeia : []).forEach(function (c) { ordem.push(c); });
    if (montagem) ordem.push(montagem.arquivo);

    try {
      for (var i = 0; i < ordem.length; i++) {
        var caminho = ordem[i];
        var codigoCompilado = await compilar(caminho, arquivos[caminho]);
        modulos[caminho] = executar(codigoCompilado, caminho, escopo);
      }
    } catch (e) {
      var msg = String(e.message || e).split("\n")[0];
      return { ok: false, motivo: msg, saida: "⨯ " + msg, falhou: true };
    }

    var params = montagem ? montagem.params : {};

    /* Route Handler: app/api/.../route.js — o motor chama o método de verdade */
    if (alvo.tipo === "route") {
      var modRota = modulos[montagem.arquivo] || {};
      var metodo = (extras.metodo || "GET").toUpperCase();
      var fn = modRota[metodo] || modRota.GET;
      if (typeof fn !== "function") {
        return { ok: false, motivo: "route.js sem export " + metodo, saida: "⨯ route.js não exporta " + metodo, falhou: true };
      }
      var corpo = extras.corpo || null;
      var req = new Request("http://loja.test" + url, { method: metodo, body: corpo, headers: new Headers(extras.headers || {}) });
      var resp = await fn(req, { params: Promise.resolve(params) });
      var texto = resp && typeof resp.text === "function" ? await resp.text() : String(resp);
      var cabecalhos = "";
      if (resp && resp.headers && typeof resp.headers.forEach === "function") {
        resp.headers.forEach(function (v, k) { cabecalhos += k + ": " + v + "\n"; });
      }
      var saidaRota = tabelaDeRotas(rotas) + "\n\n── " + metodo + " " + url + " → " + (resp && resp.status ? resp.status : 200) + " ──\n" +
        (cabecalhos ? cabecalhos + "\n" : "") + texto;
      var resRota = { ok: true, motivo: "", saida: saidaRota, html: "", rotas: rotas.map(function (x) { return x.url; }) };
      if (extras.meta) {
        var mRota = avaliarMeta(extras.meta, saidaRota);
        resRota.ok = mRota.ok; resRota.motivo = mRota.motivo;
        if (!mRota.ok) resRota.saida = "⨯ meta não cumprida: " + mRota.motivo + "\n" + saidaRota;
      }
      return resRota;
    }
    var arvore = null;
    for (var j = ordem.length - 1; j >= 0; j--) {
      var c2 = ordem[j];
      var mod = modulos[c2];
      var Comp = mod && (mod.default || mod.Page || mod.Layout);
      if (!Comp) continue;
      var props = { params: Promise.resolve(params) };
      if (arvore) props.children = arvore;
      var el = React.createElement(Comp, props);
      arvore = await resolverArvore(el);
    }

    var html = ReactDOMServer.renderToStaticMarkup(arvore);
    var tabela = tabelaDeRotas(rotas);
    var saida = tabela + "\n\n── HTML de " + url + " ──\n" + html;

    var r = { ok: true, motivo: "", saida: saida, html: html, rotas: rotas.map(function (x) { return x.url; }) };
    if (extras.meta) {
      var meta = avaliarMeta(extras.meta, saida, html);
      r.ok = meta.ok; r.motivo = meta.motivo;
      if (!meta.ok) r.saida = "⨯ meta não cumprida: " + meta.motivo + "\n" + saida;
    }
    return r;
  }

  /* metas no formato usado pelo guia: "texto:<trecho>", "rota:<url>", "nao:<trecho>" */
  function avaliarMeta(meta, saida, html) {
    var partes = String(meta).split(";;").map(function (s) { return s.trim(); }).filter(Boolean);
    for (var i = 0; i < partes.length; i++) {
      var p = partes[i];
      var sep = p.indexOf(":");
      var tipo = sep === -1 ? "texto" : p.slice(0, sep);
      var alvo = sep === -1 ? p : p.slice(sep + 1);
      if (tipo === "texto" && saida.indexOf(alvo) === -1) return { ok: false, motivo: "não apareceu «" + alvo + "»" };
      if (tipo === "nao" && saida.indexOf(alvo) !== -1) return { ok: false, motivo: "não devia aparecer «" + alvo + "»" };
      if (tipo === "rota" && saida.indexOf(alvo) === -1) return { ok: false, motivo: "rota " + alvo + " não listada" };
      if (tipo === "erro" && saida.indexOf(alvo) === -1) return { ok: false, motivo: "o erro esperado não apareceu: «" + alvo + "»" };
      if (tipo === "html") {
        var alvoHtml = alvo.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
        var temNoHtml = (html || "").indexOf(alvoHtml) !== -1;
        var temNaSaida = saida.indexOf(alvo) !== -1 || saida.indexOf(alvoHtml) !== -1;
        if (!temNoHtml && !temNaSaida) return { ok: false, motivo: "não apareceu no HTML «" + alvo + "»" };
      }
    }
    return { ok: true, motivo: "" };
  }

  async function fecharBanco() { /* não há processo para fechar: o esbuild roda em memória */ }


  /* =================================================================
     UI das caixas (só no navegador): editor, Rodar, Verificar, prévia
     ================================================================= */
  function montarCaixa(cx) {
    if (cx.getAttribute("data-montada")) return;
    cx.setAttribute("data-montada", "1");

    var editor = cx.querySelector("pre.jsx");
    var painel = cx.querySelector("pre.out");
    var solucao = cx.querySelector("pre.solucao");
    var tarefa = cx.querySelector(".try-task");
    if (!editor || !painel) return;

    var fonte = editor.textContent.replace(/^\n/, "");

    /* título da caixa, no mesmo formato do guia de PostgreSQL */
    var nome = document.createElement("p");
    nome.className = "try-nome";
    nome.textContent = "app/ · ana@notebook · Next.js 16";
    cx.insertBefore(nome, editor);

    /* o editor é o próprio pre.jsx, editável: o contrato continua lendo daqui */
    editor.setAttribute("contenteditable", "true");
    editor.setAttribute("spellcheck", "false");
    editor.setAttribute("role", "textbox");
    editor.setAttribute("aria-label", "árvore de arquivos do app");
    editor.classList.add("try-editor");

    var barra = document.createElement("div");
    barra.className = "try-bar";

    var status = document.createElement("p");
    status.className = "try-status";
    status.setAttribute("aria-live", "polite");

    var previa = document.createElement("iframe");
    previa.className = "try-previa";
    previa.setAttribute("sandbox", "allow-scripts");
    previa.setAttribute("title", "prévia do app");

    var seq = 0;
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

    function pintarPrevia(html) {
      previa.srcdoc = "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\">" +
        "<style>body{font-family:system-ui,sans-serif;margin:16px;color:#111}ul{padding-left:20px}</style></head><body>" +
        (html || "") + "</body></html>";
    }

    async function rodarAgora() {
      var meu = ++seq;
      barra.classList.add("rodando");
      status.textContent = "rodando…";
      status.className = "try-status";
      try {
        var r = await rodar(lerEditor(), { rota: cx.getAttribute("data-rota") || "/" });
        if (meu !== seq) return;
        painel.textContent = "\n" + (r.saida || "") + "\n";
        pintarPrevia(r.html || "");
        status.textContent = r.ok ? "rodou" : "erro";
        status.className = "try-status " + (r.ok ? "ok" : "falhou");
      } catch (e) {
        if (meu !== seq) return;
        painel.textContent = "\n⨯ " + (e.message || e) + "\n";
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
        var r = await rodar(lerEditor(), { rota: cx.getAttribute("data-rota") || "/", meta: meta });
        if (meu !== seq) return;
        painel.textContent = "\n" + (r.saida || "") + "\n";
        pintarPrevia(r.html || "");
        status.textContent = r.ok ? "isso! missão cumprida" : "ainda não: " + (r.motivo || "a meta não foi cumprida");
        status.className = "try-status " + (r.ok ? "ok" : "falhou");
      } catch (e) {
        if (meu !== seq) return;
        status.textContent = "ainda não: " + (e.message || e);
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
      pintarPrevia("");
    }));
    var versao = document.createElement("span");
    versao.className = "try-largura";
    versao.textContent = "nextbox 1";
    barra.appendChild(versao);

    /* ordem igual à do guia de PostgreSQL: tarefa, título, editor, barra, painel, prévia, status */
    cx.insertBefore(barra, painel);
    painel.parentNode.insertBefore(previa, painel.nextSibling);
    cx.appendChild(status);
    pintarPrevia("");
  }

  function iniciarUI() {
    document.querySelectorAll(".trynext").forEach(montarCaixa);
    raiz.__pgPronto = true;
    raiz.__pgDiag = function () {
      return { caixas: document.querySelectorAll(".trynext").length, versao: "nextbox 1", node: false };
    };
  }

  var api = { rodar: rodar, avaliarMeta: avaliarMeta, fecharBanco: fecharBanco, lerArvore: lerArvore, analisarRotas: analisarRotas, tabelaDeRotas: tabelaDeRotas, pronto: pronto };
  api.montarCaixa = montarCaixa;
  raiz.nextbox = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;

  if (!ehNode) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciarUI);
    else iniciarUI();
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
