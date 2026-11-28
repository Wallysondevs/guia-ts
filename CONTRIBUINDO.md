# CONTRIBUINDO — o contrato do Guia TypeScript

Você vai escrever **uma aula** (ou algumas) deste guia. O testador cobra o contrato abaixo; nada aqui é
sugestão. Antes de escrever, **leia `anotacoes-de-tipo.html` inteiro** — é a página modelo aprovada.

## 1. O que é uma aula

- Público: quem está começando — já mexeu em JavaScript, mas **não conhece tipos**.
- Tom de escola (W3Schools), em **pt-BR**, sem enrolação e sem palavra em inglês sem explicação.
- O cenário é sempre a **loja da Ana** (`ana@notebook`, `/home/ana`, `America/Sao_Paulo`, `loja.test`,
  `192.0.2.10`). Ela vende café, pão e bolo; o código dela é uma loja de bairro.
- **2.800 a 4.000 palavras visíveis** por página. Abaixo de 2.500 o testador reprova.
- Cada página é uma lição completa: problema → anatomia → exemplos → erros comuns → exercício → resumo.

## 2. Estrutura obrigatória (o testador confere item por item)

```html
<!doctype html><html lang="pt-BR"><head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Título da Aula | Guia TypeScript</title>   <!-- TEM DE terminar em "| Guia TypeScript" -->
  <meta name="description" content="uma frase de 100 a 180 caracteres">
  <link rel="icon" href="data:,"><link rel="stylesheet" href="assets/style.css">
  <script>(function(){try{var t=localStorage.getItem("tema");if(t)document.documentElement.setAttribute("data-theme",t);}catch(e){}})();</script>
</head><body><div class="layout">
<nav class="sidebar" id="sidebar" aria-label="Tópicos"></nav>
<main class="main"><div class="content">
<div class="pager"></div>          <!-- o PRIMEIRO de dois -->
  <h1>Título <span class="hl">com uma palavra destacada</span></h1>
  <p class="intro">parágrafo de abertura</p>
  <div class="note"><strong>Você vai aprender</strong><ul><li>…</li></ul></div>
  <h2>1. …</h2> … <h2>10. …</h2>
  <h2>Resumo</h2>
<div class="pager"></div>          <!-- o SEGUNDO -->
</div></main></div>
<script src="assets/site.js"></script></body></html>
```

Contagem para **aula**: 10 `<h2>` de conteúdo **+** `<h2>Resumo</h2>`; 1 `dl.anatomy`; 2 `pre.term`;
3 `div.cenario`; 2 `table.ref` (cada um dentro de `.table-wrap`); 3 `div.mc`; 1 `div.exercise`;
3 caixas `.tryts` (o mínimo; 4 é aceito); 1 `div.note` com “Você vai aprender”.

Para **projeto** (`projeto-*.html`): 9 `<h2>` + Resumo, 2 `dl.anatomy`, 3 `pre.term`, 2 `div.cenario`,
3 `table.ref`, 3 `div.mc`, 1 `div.exercise`, 3 caixas.
Para **referência** (`ref-*.html`): 8 `<h2>` + Resumo, 1 `dl.anatomy`, 2 `pre.term`, **0** `div.cenario`,
4 `table.ref`, **0** `div.mc`, **0** `div.exercise`, 2 caixas, **sem** `div.note`.

Estruturas prontas — copie de `anotacoes-de-tipo.html`:
`dl.anatomy` (`<dt>`/`<dd>`), `pre.term` (saída de terminal, **sem** escapar), `div.cenario`
(`p.cen-titulo` + `p`), `table.ref` (dentro de `div.table-wrap`), `div.mc` (`data-answer="2"` e
`p.mc-q` + 3 `label` com `input type=radio`), `div.exercise` (`p.ex-titulo`, `div.ex-code` com
`<input data-answer="…">`, `p.ex-dica`).

## 3. A caixa `.tryts` — o coração da página

```html
<div class="tryts" data-goal="ok:;;js:const preco = 4.5">
  <p class="try-task">O que o aluno deve fazer, em uma ou duas frases.</p>
<pre class="ts">const preco: string = 4.5;

console.log(preco);
</pre>
<pre class="out">
(saída — o `--fix` grava isso para você; deixe como está)
</pre>
<pre class="solucao">const preco: number = 4.5;

console.log(preco);
</pre>
</div>
```

Regras que o testador cobra:

1. O `pre.ts` é **um arquivo TypeScript** (o `main.ts` do projeto). Sem marcador de caminho no topo.
2. **O código inicial tem de FALHAR a meta e a `pre.solucao` tem de CUMPRIR.** Missão que o inicial já
   cumpre é reprovada (“a missão não pede nada”).
3. `data-goal` usa passos separados por `;;`, só estes seis:
   - `ok:` — exige **zero** diagnósticos (o jeito mais comum de fechar uma caixa de conserto)
   - `erro:TS2322` — exige um diagnóstico com esse código (use o código real, não a mensagem)
   - `texto:<trecho>` — o trecho aparece em algum lugar do painel
   - `nao:<trecho>` — o trecho **não** aparece no painel
   - `js:<trecho>` — o trecho aparece no **JavaScript emitido** (ex.: `js:const total = 10`, sem acento
     e sem anotação de tipo, porque as anotações somem)
   - `rodou:<trecho>` — o trecho aparece no que o `console.log` imprimiu
4. O motor é o **compilador do TypeScript de verdade** (5.9.3), o mesmo no seu terminal e no navegador do
   leitor. O painel mostra, nesta ordem: `diagnósticos`, `js emitido` e `rodou`.
5. O que você escreve no `pre.ts` tem de rodar no sandbox: **sem `import`/`export`** dentro da caixa
   (módulo não é executado; só compilado). Para exemplos de módulo, mostre o `import` num `pre.term` e
   deixe a caixa com o código que compila sozinho.
6. Tudo dentro de `<pre>` (menos `pre.term` e `pre.out`) tem de estar escapado: `&lt;` `&gt;` `&amp;`.
7. Opções da caixa, quando a lição precisar (vão no `div.tryts`):
   - `data-strict="false"` — desliga o modo estrito (para mostrar `any` implícito compilando)
   - `data-target="ES5"` — muda o alvo do JavaScript emitido (para mostrar `var` no lugar de `const`)
   - `data-modulo="CommonJS"` — muda o formato do módulo emitido

## 4. O ciclo, por página (rode sempre os quatro)

```bash
cd ~/guia-ts-novo
export NODE_OPTIONS=--max-old-space-size=900

node tools/testar-missoes.js pagina.html            # contrato + metas → tem de dar 0 FALHA
node tools/verificar-saidas.js --fix pagina.html    # grava a saída real nos pre.out
node tools/verificar-saidas.js -q pagina.html       # confere que ficou estável
node tools/testar-navegador.js pagina.html          # cliques, 375 px, console
```

Para ver o que o compilador responde sem abrir navegador:

```bash
node tools/ts.js pagina.html                        # diagnósticos + JS de cada caixa
node tools/ts.js --codigo "const a: number = 'x'" --meta "erro:TS2322"
node tools/ts.js --codigo "let n = 1" --strict false
```

## 5. Proibido

- Mexer em `assets/`, `tools/`, `index.html`, `anotacoes-de-tipo.html` ou na página de outro autor.
- Usar `git` (quem commita é quem coordena).
- Inventar nome de máquina, IP, usuário ou caminho fora dos do cenário (`ana@notebook`, `/home/ana`).
- Deixar processo rodando: `testar-navegador` abre um Chromium e o fecha sozinho; não deixe nada em
  segundo plano.
- Placeholder de rascunho (`TODO`, `lorem`, `…a preencher`): o testador reprova.
- Prometer o que o motor não faz: não existe `tsc` de mentira aqui, e não há Node dentro da página.
  Exemplo com `fs`, `process` ou `require` **não compila** na caixa — mostre em `pre.term` como terminal
  e use a caixa para o código de tipos.
