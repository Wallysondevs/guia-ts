const nb=require("../assets/nextbox.js");
const t=`// app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="pt-BR"><body>{children}</body></html>);
}

// app/page.tsx
type Produto = { id: number; nome: string };
export default function Home() {
  const p: Produto = { id: 1, nome: "Pão francês" };
  return <h1>{p.nome}</h1>;
}`;
(async()=>{
  const a=await nb.rodar(t,{rota:"/",meta:"html:<h1>Pão francês</h1>"});
  console.log("tsx + meta html:", a.ok, "|", a.motivo || "cumprida");
  const b=await nb.rodar(t,{rota:"/",meta:"html:<h1>Café</h1>"});
  console.log("meta html que não vale:", b.ok, "|", b.motivo);
})();
