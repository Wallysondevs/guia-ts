#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Monta uma página do lote: injeta as caixas testadas (tmp/jp-caixas) no lugar dos marcadores.

    <!--CAIXA blog-1
    Texto da tarefa, pode ter <code> e mais de uma linha.
    -->
"""
import html
import json
import pathlib
import re
import sys

RAIZ = pathlib.Path(__file__).resolve().parent.parent
CAIXAS = RAIZ / "tmp/jp-caixas"
MANIFESTO = {c["id"]: c for c in json.loads((RAIZ / "tmp/jp-manifesto.json").read_text(encoding="utf-8"))}

MARCA = re.compile(r"<!--CAIXA\s+([a-z0-9-]+)\s*\n(.*?)-->", re.S)


def bloco(cid, tarefa):
    c = MANIFESTO[cid]
    ini = (CAIXAS / (cid + "-ini.txt")).read_text(encoding="utf-8").rstrip("\n")
    sol = (CAIXAS / (cid + "-sol.txt")).read_text(encoding="utf-8").rstrip("\n")
    meta = html.escape(c["meta"], quote=True)
    rota = html.escape(c.get("rota", "/"), quote=True)
    return (
        '<div class="trynext" data-goal="' + meta + '" data-rota="' + rota + '">\n'
        '  <p class="try-task">' + tarefa.strip() + "</p>\n"
        '<pre class="jsx">' + html.escape(ini, quote=False) + "</pre>\n"
        '<pre class="out">\n(a saída aparece aqui quando você clicar em Rodar)\n</pre>\n'
        '<pre class="solucao">' + html.escape(sol, quote=False) + "</pre>\n"
        "</div>"
    )


def gerar(entrada, saida):
    texto = pathlib.Path(entrada).read_text(encoding="utf-8")
    usados = []

    def troca(m):
        cid, tarefa = m.group(1), m.group(2)
        if cid not in MANIFESTO:
            raise SystemExit("caixa desconhecida: " + cid)
        usados.append(cid)
        return bloco(cid, tarefa)

    novo = MARCA.sub(troca, texto)
    if "<!--CAIXA" in novo:
        raise SystemExit("sobrou marcador de caixa em " + entrada)
    pathlib.Path(saida).write_text(novo, encoding="utf-8")
    print(saida + "  (" + str(len(usados)) + " caixas: " + ", ".join(usados) + ")")


if __name__ == "__main__":
    gerar(sys.argv[1], sys.argv[2])
