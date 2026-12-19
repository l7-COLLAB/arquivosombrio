# Atlas Criminal — globo pontilhado

O globo é uma implementação original em Canvas e elementos HTML acessíveis, inspirada no conceito People Globe (https://21st.dev/@dharunkumar290/components/people-globe). Não incorpora código do componente, cuja distribuição exige autenticação no registro. O site usa HTML e JavaScript estático.

## Cartografia
A distribuição das áreas terrestres foi pré-amostrada do arquivo público Natural Earth, resolução 1:110m, distribuído em `world-atlas@2.0.2/land-110m.json` (https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/land-110m.json). Natural Earth: https://www.naturalearthdata.com/about/terms-of-use/ (domínio público). A amostragem é ilustrativa; não representa fronteiras, endereços ou cenas de ocorrências. Não há solicitação de tiles ou dependências externas para desenhar o globo.

Licença ISC da distribuição world-atlas:

Copyright 2013-2019 Michael Bostock

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.

## Limites editoriais
Exibição somente do catálogo publicado e revisado que já serve o Atlas; marcadores representam grupos por país e, após filtro por país, localidades gerais arredondadas. Os títulos resumidos e links remetem aos artigos existentes, sem publicar ou alterar os conteúdos originais. Não é um mapa de criminalidade, risco ou ocorrência em tempo real. Casos de circunstâncias incertas, como Homem de Somerton, permanecem identificados como mistérios investigativos. Não foram incorporadas novas fotografias nem realizada nova análise jurídica dos artigos existentes.


## Sincronização das publicações (18/12/2026)
O esquema privado `atlas_sync` reconhece metadados editoriais de país, região e ano, usando catálogo local Natural Earth (domínio público) e referência regional GeoNames (https://www.geonames.org/). O cron `arquivo_sombrio_atlas_sync_publicacoes` executa a cada minuto. Não há geocodificação externa em tempo de execução. As associações automáticas são de precisão nacional ou regional; não são revisão humana individual dos artigos. Metadados ambíguos permanecem pendentes em `atlas_sync.status`; alterações posteriores de metadados são sinalizadas para curadoria. A automação preserva localidades existentes e exclui rascunhos, publicações futuras e Perícias. O filtro de cidade usa somente registros com precisão de cidade ou metropolitana.
