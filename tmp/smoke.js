const nb = require("../assets/nextbox.js");
const codigo = `// app/layout.jsx
export const metadata = { title: "Padaria" };
export default function RootLayout({ children }) {
  return (<html lang="pt-BR"><body><header>Padaria</header>{children}</body></html>);
}

// app/page.jsx
export default async function Page() {
  const produtos = [{ id: 1, nome: "Pão francês" }, { id: 2, nome: "Café" }];
  return (<ul>{produtos.map((p) => (<li key={p.id}>{p.nome}</li>))}</ul>);
}

// app/produtos/[id]/page.jsx
export default async function Produto({ params }) {
  const { id } = await params;
  return <h1>Produto {id}</h1>;
}`;
(async () => {
  const r = await nb.rodar(codigo, { rota: "/" });
  console.log("ok:", r.ok, "| motivo:", r.motivo || "-");
  console.log(r.saida.split("\n").slice(0, 8).join("\n"));
  console.log("HTML:", (r.html || "").slice(0, 160));
  const r2 = await nb.rodar(codigo, { rota: "/produtos/7" });
  console.log("rota dinâmica:", (r2.html || "").slice(0, 80));
  const sem = await nb.rodar(`// app/page.jsx\nexport default function P(){return <p>oi</p>}`, {});
  console.log("sem layout:", sem.ok, "|", sem.motivo);
})();
