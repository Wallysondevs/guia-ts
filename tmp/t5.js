const nb=require("../assets/nextbox.js");
const t=`// app/layout.jsx
export default function RootLayout({ children }) { return (<html lang="pt-BR"><body>{children}</body></html>); }

// app/api/produtos/route.js
export async function GET() {
  return Response.json([{ id: 1, nome: "Pão francês" }]);
}`;
const t2=`// app/layout.jsx
export default function RootLayout({ children }) { return (<html lang="pt-BR"><body>{children}</body></html>); }

// app/page.jsx
import { cookies } from "next/headers";
export default async function Home() {
  const c = await cookies();
  return <p>Sessão: {c.get("sessao") ? c.get("sessao").value : "sem sessão"}</p>;
}`;
(async()=>{
  const a=await nb.rodar(t,{rota:"/api/produtos"});
  console.log("route.js ok:", a.ok, "|", (a.saida||"").split("\n").slice(-3).join(" / "));
  const b=await nb.rodar(t2,{rota:"/",cookie:"sessao=ana123"});
  console.log("next/headers:", b.ok, "|", (b.html||"").replace(/<[^>]+>/g," ").trim());
})();
