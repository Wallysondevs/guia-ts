const nb=require("../assets/nextbox.js");
const codigo=`// app/layout.jsx
export default function RootLayout({ children }) { return (<html lang="pt-BR"><body>{children}</body></html>); }

// app/produtos/[id]/page.jsx
export default async function Produto({ params }) { const { id } = await params; return <h1>Produto {id}</h1>; }`;
(async()=>{ for (const r of ["/produtos/7","/produtos/42"]) { const x=await nb.rodar(codigo,{rota:r}); console.log(r, "->", (x.html||"").replace(/<[^>]+>/g," ").trim()); } })();
