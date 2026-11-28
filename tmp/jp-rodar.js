#!/usr/bin/env node
/* sonda local do lote de projetos: roda uma árvore de arquivos no motor */
"use strict";
const fs = require("fs");
const { abrir } = require("../tools/compilar");

(async () => {
  const nav = await abrir();
  const codigo = fs.readFileSync(process.argv[2], "utf8");
  const rota = process.argv[3] || "/";
  const meta = process.argv[4] || "";
  const r = meta
    ? await nav.avaliar(codigo, meta, 0, "sql", { rota })
    : await nav.rodar(codigo, "jsx", { rota });
  console.log(typeof r === "string" ? r : r.saida);
  if (meta) console.log("\n[meta ok? " + r.ok + "] " + (r.motivo || ""));
  await nav.fechar();
})();
