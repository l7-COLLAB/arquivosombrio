alter table public."Casos" add column if not exists titulo_vitrine text;
alter table public.casos_diarios add column if not exists titulo_vitrine text;
comment on column public."Casos".titulo_vitrine is 'Nome reconhecível do caso: gancho factual; obrigatório para novas publicações.';
comment on column public.casos_diarios.titulo_vitrine is 'Nome reconhecível do caso: gancho factual; obrigatório para novas publicações.';
create or replace function public.validar_titulo_vitrine(v text) returns boolean language sql immutable security invoker set search_path = '' as $$
  select coalesce(char_length(v) <= 120 and v = btrim(v) and v !~ '[\n\r—–]' and v ~ '^[^:]{2,60}: [^[:space:]].{9,}$',false)
$$;
create or replace function public.exigir_titulo_vitrine() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.status_publicacao = 'publicado' then
    if tg_op = 'INSERT' then
      if not public.validar_titulo_vitrine(new.titulo_vitrine) then raise exception 'Título de vitrine obrigatório: Nome do caso: gancho factual (até 120 caracteres).' using errcode='23514'; end if;
    elsif old.status_publicacao is distinct from 'publicado' or new.titulo_vitrine is distinct from old.titulo_vitrine then
      if not public.validar_titulo_vitrine(new.titulo_vitrine) then raise exception 'Título de vitrine obrigatório: Nome do caso: gancho factual (até 120 caracteres).' using errcode='23514'; end if;
    end if;
  end if;
  return new;
end $$;
create trigger trg_exigir_titulo_vitrine before insert or update of status_publicacao,titulo_vitrine on public."Casos" for each row execute function public.exigir_titulo_vitrine();
create trigger trg_exigir_titulo_vitrine before insert or update of status_publicacao,titulo_vitrine on public.casos_diarios for each row execute function public.exigir_titulo_vitrine();
CREATE OR REPLACE FUNCTION public.admin_v2_execute_publication(p_job_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_uid uuid := auth.uid();
 v_job public.admin_v2_publication_jobs%rowtype;
 v_case public."Casos"%rowtype;
 v_payload jsonb;
begin
 if v_uid is null or not coalesce((auth.jwt()->'app_metadata'->>'role')='admin',false) then raise exception 'Acesso administrativo não autorizado' using errcode='42501'; end if;
 select * into v_job from public.admin_v2_publication_jobs where id=p_job_id for update;
 if not found then raise exception 'Operação de publicação não encontrada'; end if;
 if v_job.status<>'prepared' then raise exception 'Operação não está preparada: %',v_job.status; end if;
 if v_job.content_type<>'dossie' then raise exception 'Tipo de conteúdo ainda não suportado'; end if;
 select * into v_case from public."Casos" where id=v_job.record_id::bigint for update;
 if not found then raise exception 'Dossiê não encontrado'; end if;
 if v_job.base_updated_at is distinct from v_case.updated_at then raise exception 'Conflito: o dossiê foi alterado após a preparação'; end if;
 v_payload:=v_job.compiled_payload;
 if coalesce(v_payload->>'status_publicacao','')<>'publicado' then raise exception 'Payload não autorizado para publicação'; end if;
 if nullif(trim(v_payload->>'titulo'),'') is null or nullif(trim(v_payload->>'slug'),'') is null then raise exception 'Payload público incompleto'; end if;
 update public.admin_v2_publication_jobs set status='executing' where id=p_job_id;
 update public."Casos" set
  titulo=v_payload->>'titulo',titulo_vitrine=coalesce(nullif(v_payload->>'titulo_vitrine',''),v_case.titulo_vitrine),categoria=v_payload->>'categoria',local=v_payload->>'local',ano=v_payload->>'ano',status=v_payload->>'status',
  imagem=v_payload->>'imagem',resumo=v_payload->>'resumo',historia=v_payload->>'historia',
  evidencias=coalesce(v_payload->'evidencias','[]'::jsonb),teorias=coalesce(v_payload->'teorias','[]'::jsonb),
  documentos=coalesce(v_payload->'documentos','[]'::jsonb),conteudo_blocos=coalesce(v_payload->'conteudo_blocos','[]'::jsonb),
  slug=v_payload->>'slug',editor_version=coalesce((v_payload->>'editor_version')::integer,editor_version),
  status_publicacao='publicado',updated_at=now()
 where id=v_case.id;
 update public.admin_v2_publication_jobs set status='published',executed_at=now(),error_message=null where id=p_job_id;
 update public.admin_v2_content_state set editorial_status='publicado',schedule_status=case when schedule_status='scheduled' then 'executed' else schedule_status end,updated_by=v_uid,updated_at=now() where content_type='dossie' and record_id=v_job.record_id;
 insert into public.admin_audit_log(admin_user_id,action,target_type,target_id,details) values(v_uid,'admin_v2_publish','dossie',v_job.record_id,jsonb_build_object('job_id',p_job_id,'previous_updated_at',v_case.updated_at,'mode',v_job.mode));
 return jsonb_build_object('ok',true,'job_id',p_job_id,'record_id',v_job.record_id);
exception when others then
 raise;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.admin_v2_rollback_publication(p_job_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_uid uuid:=auth.uid();
 v_job public.admin_v2_publication_jobs%rowtype;
 v_case public."Casos"%rowtype;
 v_prev jsonb;
begin
 if v_uid is null or not coalesce((auth.jwt()->'app_metadata'->>'role')='admin',false) then raise exception 'Acesso administrativo não autorizado' using errcode='42501'; end if;
 select * into v_job from public.admin_v2_publication_jobs where id=p_job_id for update;
 if not found or v_job.status<>'published' then raise exception 'Publicação não disponível para rollback'; end if;
 select * into v_case from public."Casos" where id=v_job.record_id::bigint for update;
 if not found then raise exception 'Dossiê não encontrado'; end if;
 if v_job.executed_at is null or v_case.updated_at < v_job.executed_at then raise exception 'Estado atual incompatível com rollback'; end if;
 v_prev:=v_job.previous_payload;
 update public."Casos" set
  titulo=v_prev->>'titulo',titulo_vitrine=case when v_prev ? 'titulo_vitrine' then nullif(v_prev->>'titulo_vitrine','') else v_case.titulo_vitrine end,categoria=v_prev->>'categoria',local=v_prev->>'local',ano=v_prev->>'ano',status=v_prev->>'status',
  imagem=v_prev->>'imagem',resumo=v_prev->>'resumo',historia=v_prev->>'historia',
  evidencias=coalesce(v_prev->'evidencias','[]'::jsonb),teorias=coalesce(v_prev->'teorias','[]'::jsonb),
  documentos=coalesce(v_prev->'documentos','[]'::jsonb),conteudo_blocos=coalesce(v_prev->'conteudo_blocos','[]'::jsonb),
  slug=v_prev->>'slug',editor_version=coalesce((v_prev->>'editor_version')::integer,editor_version),
  status_publicacao=coalesce(v_prev->>'status_publicacao','rascunho'),updated_at=now()
 where id=v_case.id;
 update public.admin_v2_publication_jobs set status='rolled_back' where id=p_job_id;
 update public.admin_v2_content_state set editorial_status='rascunho',schedule_status='none',scheduled_for=null,updated_by=v_uid,updated_at=now() where content_type='dossie' and record_id=v_job.record_id;
 insert into public.admin_audit_log(admin_user_id,action,target_type,target_id,details) values(v_uid,'admin_v2_rollback','dossie',v_job.record_id,jsonb_build_object('job_id',p_job_id));
 return jsonb_build_object('ok',true,'rolled_back',true,'job_id',p_job_id);
end;
$function$
;
notify pgrst, 'reload schema';

update public."Casos" as c set titulo_vitrine=v.hook from (values ('sequestros-cleveland-resistencia-sobreviventes','Sequestros de Cleveland: três desaparecimentos convergiram para a mesma casa'),
('aida-curi-1958-copacabana-juris-direito-ao-esquecimento','Aída Curi: um laudo mudou a versão inicial de suicídio'),
('azaria-chamberlain-uluru-1980-pericia-erro-judiciario','Azaria Chamberlain: a perícia do carro sustentou uma condenação injusta'),
('angela-diniz-doca-street-praia-dos-ossos-1976-dois-juris','Ângela Diniz: o julgamento que expôs a tese da legítima defesa da honra'),
('rachel-nickell-colin-stagg-robert-napper-wimbledon-common-1992-pericia','Rachel Nickell: a investigação precisou rever o primeiro suspeito'),
('caso-pedrinho-brasilia-1986-dna-dezesseis-anos','Caso Pedrinho: o DNA esclareceu uma identidade após dezesseis anos'),
('meredith-kercher-perugia-2007-contaminacao-cadeia-de-custodia','Meredith Kercher: a cadeia de custódia de um vestígio virou centro da disputa'),
('daniella-perez-1992-arma-do-crime-pericia-juri-crimes-hediondos','Daniella Perez: os peritos discordaram sobre as lesões que provocaram sua morte'),
('kitty-genovese-kew-gardens-1964-38-testemunhas-registro-julgamento','Kitty Genovese: a história das 38 testemunhas não resistiu aos registros'),
('caso-bar-bodega-1996-moema-confissao-sob-coacao-reconhecimento','Caso Bar Bodega: nove confissões não resolveram uma investigação'),
('peter-sutcliffe-relatorio-byford-nove-interrogatorios-falha-institucional','Peter Sutcliffe: as falhas da investigação foram examinadas em um relatório oficial'),
('sally-clark-um-em-73-milhoes-estatistica-prova-erro-judiciario','Sally Clark: uma probabilidade estatística sustentou sua condenação'),
('eloa-pimentel-santo-andre-2008-cerco-negociacao-refens','Eloá Pimentel: a investigação examinou as decisões da operação policial'),
('april-tinsley-fort-wayne-1988-genealogia-genetica-dossie','April Tinsley: o DNA existia, mas faltava uma pessoa com quem compará-lo'),
('elize-matsunaga-marcos-kitano-2012-pericia-confissao-dossie','Caso Matsunaga: a confissão não encerrou a discussão entre os peritos'),
('mulher-de-isdal-bergen-1970-isotopos-identificacao-dossie','Mulher de Isdal: as roupas estavam sem etiquetas e sua identidade segue incerta'),
('central-park-five-nova-york-1989-confissoes-dna-dossie','Central Park Five: o DNA não sustentava as confissões dos adolescentes'),
('caso-beatriz-petrolina-2015-juri-dna-dossie','Beatriz Angélica: o caso passou anos sem chegar a um veredicto'),
('hillsborough-sheffield-1989-corte-15h15-pericia-dossie','Desastre de Hillsborough: o primeiro inquérito restringiu as provas examinadas'),
('largo-da-candelaria-1993-sete-nomes-e-um-apelido-dossie','Chacina da Candelária: a investigação e os limites da responsabilização judicial'),
('paris-1894-cinco-peritos-diante-da-mesma-folha-de-papel','Caso Dreyfus: cinco peritos discordaram sobre a autoria da mesma carta'),
('sobral-1999-tres-dias-de-internacao-e-um-laudo-sem-resposta','Damião Ximenes Lopes: a internação terminou em um processo internacional'),
('bala-numero-iii-sacco-vanzetti-balistica-dedham-1920-1927','Sacco e Vanzetti: a prova pericial continuou em disputa após o veredicto'),
('niteroi-1961-gran-circus-incendio-identificacao-vitimas','Incêndio do circo de Niterói: a identificação das vítimas revelou lacunas nos registros'),
('hilldrop-crescent-1910-pedaco-de-pele-que-serviu-de-identidade','Caso Crippen: um fragmento de pele tornou-se a chave da identificação'),
('brooklin-2002-cena-arrumada-antes-da-policia-chegar','Caso von Richthofen: a versão de latrocínio foi contestada pela investigação'),
('clinton-1959-hora-da-morte-lynne-harper','Lynne Harper: a estimativa da hora da morte tornou-se uma prova decisiva'),
('caso-mercia-nakashima-a-prova-que-estava-embaixo-dagua','Mércia Nakashima: uma represa guardava vestígios essenciais à investigação'),
('veenklooster-1999-o-exame-que-nao-era-permitido-por-lei','Marianne Vaatstra: a legislação precisou mudar para que o DNA ajudasse a resolver o caso'),
('caruaru-1996-a-agua-que-entrou-direto-na-veia','Tragédia da diálise de Caruaru: a investigação precisou explicar uma série de intoxicações'),
('stockwell-2005-jean-charles-de-menezes','Jean Charles de Menezes: uma operação policial matou um homem que não era o suspeito'),
('zuzu-angel-1976-laudo-acidente-reexame','Zuzu Angel: as fotografias do acidente deixaram lacunas para a perícia'),
('croydon-1952-derek-bentley-declaracao-releitura-45-anos','Derek Bentley: cinco palavras foram reavaliadas décadas após a condenação'),
('vila-cruzeiro-2002-identificacao-tim-lopes','Tim Lopes: a identificação pericial dependeu de um fragmento ósseo'),
('shizuoka-1966-cinco-pecas-de-roupa-tanque-de-miso','Iwao Hakamada: roupas encontradas meses depois sustentaram a acusação'),
('vladimir-herzog-doi-codi-1975-laudo-necroscopico','Vladimir Herzog: o laudo oficial entrou em conflito com a investigação posterior'),
('atlantico-norte-1985-voo-182-air-india-pericia-metalurgica','Voo Air India 182: a investigação expôs lacunas na segurança da aviação'),
('xapuri-1988-chico-mendes-mandado-nao-cumprido','Chico Mendes: as ameaças foram denunciadas antes do assassinato')) as v(slug,hook) where c.slug=v.slug and c.status_publicacao is distinct from 'publicado' and c.titulo_vitrine is null;
update public.casos_diarios as c set titulo_vitrine=v.hook from (values ('martha-moxley-vespera-halloween','Martha Moxley: a condenação foi anulada e a promotoria desistiu de novo julgamento'),
('kilmarnock-1997-marca-dezesseis-milimetros-peritos-certeza','Shirley McKie: uma impressão digital contestada colocou a perícia sob suspeita'),
('kaflia-2003-seis-minutos-de-audio-nenhuma-imagem','Timothy Treadwell: uma gravação sem imagens foi examinada pelos investigadores'),
('aurora-2011-timmothy-pitzen-sangue-e-sedimento','Timmothy Pitzen: dois vestígios materiais não esclareceram seu desaparecimento'),
('koblenz-1982-diarios-hitler-falsificados-pericia-documentoscopia','Diários de Hitler: peritos chegaram a conclusões opostas sobre os manuscritos'),
('goiania-1987-a-dose-que-ninguem-mediu','Acidente do césio-137: a contaminação foi reconhecida dias depois do primeiro contato'),
('condado-de-monroe-1989-os-62-galoes-que-o-proprio-laboratorio-nao-encontrou','Ji Yun Lee: a perícia do incêndio apresentou uma quantidade que o laboratório não confirmou'),
('madri-1981-a-epidemia-que-a-quimica-nunca-conseguiu-nomear','Síndrome do óleo tóxico: a epidemiologia encontrou uma causa que a química não esclarecia'),
('lancaster-moffat-1935-cranio-retrato-sobreposicao','Isabella Ruxton e Mary Jane Rogerson: a perícia precisou reconstruir suas identidades'),
('kansas-city-1981-passarelas-hyatt-conexao-pericia','Desastre do Hyatt Regency: a análise de uma conexão explicou o colapso das passarelas'),
('reino-unido-2010-horizon-correios-presuncao-computador','Escândalo Horizon: um sistema de contabilidade sustentou centenas de processos'),
('brasil-1998-comprimidos-fabricados-para-nao-serem-tomados','Caso Microvlar: uma carta anônima levou à descoberta de comprimidos sem princípio ativo'),
('new-addington-2012-oito-dias-atras-de-um-trajeto-que-nunca-existiu','Tia Sharp: a investigação seguiu um trajeto que nunca aconteceu'),
('rio-de-janeiro-1976-o-laudo-que-descrevia-marcas-que-ninguem-fotografou','Zuzu Angel: o laudo descrevia marcas que não foram fotografadas'),
('studio-city-2016-a-alavanca-que-sempre-voltava-para-o-meio','Anton Yelchin: a investigação do acidente encontrou antecedentes semelhantes no veículo'),
('westfield-1971-a-semelhanca-achou-o-homem-a-ficha-provou-quem-ele-era','Caso John List: uma reconstrução facial levou à identificação de um homem procurado'),
('phoenix-1991-o-laudo-que-nao-admitia-porcentagem','Ray Krone: uma perícia de mordida foi contestada pelo DNA anos depois'),
('tenerife-1977-os-dois-segundos-e-meio-de-chiado-que-cobriram-uma-frase','Desastre de Tenerife: a investigação expôs falhas de comunicação na aviação'),
('melbourne-1921-vinte-e-dois-fios-num-cobertor-e-a-certeza-que-o-laudo-nao-tinha','Caso Alma Tirtschke: fios de cabelo sustentaram uma conclusão pericial contestada'),
('baia-de-guanabara-1988-as-quatro-toneladas-que-subiram-para-o-conves-de-cima','Naufrágio do Bateau Mouche: a lotação do iate estava autorizada no papel'),
('the-dalles-1984-surto-epidemiologia-mediu-nao-conseguiu-explicar','Surto de The Dalles: os dados epidemiológicos não explicavam a origem da contaminação'),
('plymouth-1992-westray-explosao-inquerito-processo','Desastre da mina Westray: a causa apurada não se converteu em condenação criminal'),
('tulle-1840-aparelho-de-marsh-pericia-caso-lafarge','Marie Lafarge: comissões de peritos chegaram a respostas opostas sobre o mesmo corpo'),
('londres-1896-perito-mesma-letra-duas-vezes','Caso Adolf Beck: a análise da escrita sustentou duas condenações depois revistas'),
('roterda-1937-o-vermeer-que-apareceu-do-nada','Falsificação de Vermeer: uma obra sem procedência conhecida convenceu um especialista'),
('eldorado-dos-carajas-1996-dezenove-mortos-e-nenhum-tiro-com-dono','Massacre de Eldorado dos Carajás: as dificuldades periciais limitaram a responsabilização'),
('huddersfield-1996-marca-de-orelha-no-vidro','Caso Dallagher: marcas de orelha sustentaram uma identificação contestada'),
('sao-paulo-1975-o-laudo-que-atestou-nao-haver-sinais-de-violencia','Vladimir Herzog: o laudo oficial dizia não haver sinais de violência'),
('madri-portland-2004-impressao-digital-quatro-peritos','Caso Brandon Mayfield: quatro peritos atribuíram a impressão digital à pessoa errada'),
('bay-village-1954-a-marca-na-fronha','Marilyn Sheppard: uma marca na fronha foi interpretada como um instrumento nunca encontrado'),
('londres-1974-a-mancha-cor-de-rosa-que-parou-na-altura-certa','Caso Maguire Seven: a condenação se apoiou em um exame químico depois contestado'),
('rochdale-ripponden-1975-resultado-de-laboratorio-que-estava-nos-autos','Stefan Kiszko: um resultado que contrariava a acusação não chegou ao júri'),
('los-angeles-1944-exame-de-sangue-que-a-lei-mandou-tratar-como-opiniao','Caso de paternidade de Charlie Chaplin: o exame de sangue não decidiu o processo'),
('londres-1987-chama-que-se-deitou-na-escada-rolante','Incêndio de King''s Cross: uma investigação científica revelou um fenômeno de propagação'),
('mato-grosso-2006-cinquenta-e-quatro-minutos-sem-resposta','Voo Gol 1907: a apuração revelou falhas na comunicação e no controle aéreo'),
('queensville-1984-pelos-fibras-bancada','Christine Jessop: a comparação de pelos e fibras apontou um suspeito injustamente'),
('bradford-1957-quatro-marcas-luz-necroterio','Caso Elizabeth Barlow: uma segunda necropsia exigiu o desenvolvimento de um novo exame'),
('maricopa-1992-duas-vagens-numero-que-o-juri-nao-ouviu','Caso Denise Johnson: o DNA vegetal chegou ao tribunal como prova inédita'),
('ilha-principe-eduardo-1994-pelos-brancos-banco-de-dados-montado-para-um-caso','Caso Shirley Duguay: pelos de um gato levaram à criação de um banco de dados genéticos')) as v(slug,hook) where c.slug=v.slug and c.status_publicacao is distinct from 'publicado' and c.titulo_vitrine is null;
