const fs = require("fs");
const { abrir } = require("../../tools/compilar");
(async () => {
  const [, , arq, rota="/", meta=""] = process.argv;
  const codigo = fs.readFileSync(arq, "utf8");
  const nav = await abrir();
  const r = await nav.rodar(codigo, "jsx", { rota });
  console.log("=== " + arq + " rota=" + rota);
  console.log(r);
  if (meta) {
    const v = await nav.avaliar(codigo, meta, 0, "jsx", { rota });
    console.log("--- meta=" + meta + " => ok=" + v.ok + " motivo=" + v.motivo);
  }
  await nav.fechar();
})();
