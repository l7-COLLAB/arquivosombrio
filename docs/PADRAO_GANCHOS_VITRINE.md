# Padrão de títulos de vitrine

Regra aprovada em 29/12/2026. Aplica-se a Dossiês, Garimpo Sombrio e seus especiais de casos reais, produzidos manualmente ou por automação.

- Campo obrigatório: `titulo_vitrine`. Formato: **Nome reconhecível do caso: gancho factual e atrativo**.
- Começar pela vítima, caso, evento ou denominação conhecida; não apenas por cidade e ano. Destacar uma descoberta, contradição documentada, vestígio ou lacuna central. Preferir 50 a 95 caracteres, máximo 120, sem travessões.
- O gancho deve ser amparado pela apuração. Não inventar, transformar hipóteses em fatos, sensacionalizar, glamourizar criminosos nem prometer uma revelação não entregue.
- Exemplo: Madeleine McCann: desapareceu durante as férias e nunca foi localizada.
- Preservar `titulo`, slug, SEO documental, texto, fontes e narração. Manter data e ordem de agendamento.
- Nas operações automatizadas, incluir o campo no payload do registro. Se não houver base suficiente, manter o rascunho e registrar a pendência. Não gerar ganchos automaticamente a partir de um resumo truncado.
- O banco impede novas publicações e agendamentos sem formato válido; a regra não valida a veracidade. Conferir fontes antes da publicação. As manchetes antigas do arquivo JSON são compatibilidade para registros anteriores.
