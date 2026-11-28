export default async function Page() {
  const produtos = [{ id: 1, nome: "Pão francês" }, { id: 2, nome: "Café" }];
  return (<ul>{produtos.map((p) => (<li key={p.id}>{p.nome}</li>))}</ul>);
}
