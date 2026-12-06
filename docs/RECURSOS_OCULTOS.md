# Recursos ocultos do público

Itens retirados da vista dos visitantes até estarem prontos. A página ou o código continuam no repositório; nada foi apagado. Este arquivo não é publicado no site (o deploy exclui `*.md`).

## Atlas Criminal (`atlas.html`) — oculto em 05/12/2026

**Por quê:** a página apresentava falhas para o público. Os dados estão no banco (53 localidades em `case_atlas_public`, acessíveis ao público), então a falha está na página, não nos dados. A busca por local depende da Wikipédia e o mapa, do OpenStreetMap.

**O que foi feito:**
- Removidos os dois links da home (`index.html`): menu "Explorar" e menu lateral. No lugar ficou o comentário `RECURSO OCULTO: Atlas Criminal`.
- Retirado do `sitemap.xml`.
- `atlas.html` recebeu `noindex,nofollow` e uma faixa "Página em testes".
- A página continua acessível pelo endereço direto para testes: https://arquivosombrio.net.br/atlas.html
- Testes ajustados: `.github/workflows/atlas-checks.yml` e `tests/test_build_public_sitemap.py` agora exigem que o Atlas **não** apareça no menu nem no sitemap.

**Para reativar:**
1. Em `index.html`, troque os dois comentários `RECURSO OCULTO: Atlas Criminal` pelos links:
   - menu Explorar: `<a href="atlas.html">Atlas Criminal · Casos perto de mim</a>`
   - menu lateral: `<a href="atlas.html"><i class="fa-solid fa-earth-americas" aria-hidden="true"></i> Atlas Criminal</a>`
2. Em `atlas.html`, volte o robots para `index,follow,max-image-preview:large` e apague o parágrafo `atlas-preview-banner`.
3. Devolva ao `sitemap.xml` a entrada `https://arquivosombrio.net.br/atlas.html`.
4. Inverta as verificações em `atlas-checks.yml` (`in nav`, `count(...)==1`, sem exigir `noindex`) e em `tests/test_build_public_sitemap.py` (`assertIn`).
5. Se quiser, inclua "Atlas Criminal" também no menu das editorias (`dossies.html`, `garimpo.html`, `pericia.html`, `forum.html`, `sugerir.html`).

## Índice por país (`indices.html`) — oculto em 05/12/2026

**Por quê:** só 8 de 162 registros tinham país preenchido (todos Lendas), então a seção parecia vazia e quebrada.

**O que foi feito:** `SHOW_COUNTRY_INDEX = False` em `scripts/build-public-indexes.py`; retirados o atalho "Por país" e o texto sobre país em `indices.html`; o menu da home passou a dizer "Índice A–Z e por período".

**Para reativar:** quando o campo de país estiver preenchido na maior parte do acervo, mude para `SHOW_COUNTRY_INDEX = True`, reponha `<a href="#indice-pais">Por país</a>` nos atalhos de `indices.html` e ajuste `tests/test_public_indexes.py` (voltar a exigir `id="indice-pais"`).
