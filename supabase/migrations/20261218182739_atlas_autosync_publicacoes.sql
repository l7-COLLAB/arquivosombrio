-- Atlas Criminal — sincronização geográfica conservadora de conteúdo publicado.
-- O catálogo utiliza pontos representativos de países/regiões, não coordenadas de ocorrências.
-- Roda em esquema privado, com SECURITY INVOKER e cron executado pelo proprietário.
create schema if not exists atlas_sync;
revoke all on schema atlas_sync from public, anon, authenticated;
create table if not exists atlas_sync.countries(
  code text primary key,
  name text not null,
  latitude numeric not null check(latitude between -90 and 90),
  longitude numeric not null check(longitude between -180 and 180),
  aliases text[] not null
);
create table if not exists atlas_sync.regions(
  code text primary key,
  country_code text not null references atlas_sync.countries(code),
  name text not null,
  latitude numeric not null check(latitude between -90 and 90),
  longitude numeric not null check(longitude between -180 and 180),
  aliases text[] not null,
  geo_source text not null
);
create index if not exists atlas_sync_regions_country_idx on atlas_sync.regions(country_code);
create table if not exists atlas_sync.status(
  source_type text not null check(source_type in ('dossie','garimpo')),
  source_id bigint not null,
  fingerprint text not null,
  state text not null check(state in ('integrated','pending_geo','pending_year','error','changed')),
  detail text not null,
  checked_at timestamptz not null default now(),
  primary key(source_type,source_id)
);
-- Defesa adicional: mesmo fora dos esquemas expostos, nenhuma role de cliente pode ler/escrever.
alter table atlas_sync.countries enable row level security;
alter table atlas_sync.regions enable row level security;
alter table atlas_sync.status enable row level security;
revoke all on all tables in schema atlas_sync from public, anon, authenticated;
-- País é uma precisão legítima, não deve ser apresentado como uma cidade.
alter table public.case_atlas_locations drop constraint case_atlas_locations_location_precision_check;
alter table public.case_atlas_locations add constraint case_atlas_locations_location_precision_check
  check (location_precision in ('city','metro','region','country'));
insert into atlas_sync.countries(code,name,latitude,longitude,aliases) values
('AD','Andorra',42.5,1.5,array['andorra']::text[]),
('AE','Emirados Árabes Unidos',23.5,54.5,array['emirados arabes unidos','united arab emirates']::text[]),
('AF','Afeganistão',34.2,66.5,array['afeganistao','afghanistan']::text[]),
('AG','Antígua e Barbuda',17.4,-61.8,array['antigua and barb','antigua and barbuda','antigua e barbuda']::text[]),
('AI','Anguilla',18.2,-63.0,array['anguilla']::text[]),
('AL','Albânia',40.7,20.1,array['albania']::text[]),
('AM','Arménia',40.5,44.8,array['armenia']::text[]),
('AO','Angola',-12.2,18.0,array['angola']::text[]),
('AQ','Antártida',-79.8,35.9,array['antarctica','antartida']::text[]),
('AR','Argentina',-33.5,-64.2,array['argentina']::text[]),
('AS','Samoa Americana',-14.3,-170.7,array['american samoa','samoa americana']::text[]),
('AT','Áustria',47.5,14.1,array['austria']::text[]),
('AU','Austrália',-24.1,134.0,array['australia']::text[]),
('AW','Aruba',12.5,-70.0,array['aruba']::text[]),
('AX','Åland',60.2,19.9,array['aland','aland islands']::text[]),
('AZ','Azerbaijão',40.4,47.2,array['azerbaijan','azerbaijao']::text[]),
('BA','Bósnia e Herzegovina',44.1,18.1,array['bosnia and herz','bosnia and herzegovina','bosnia e herzegovina']::text[]),
('BB','Barbados',13.2,-59.6,array['barbados']::text[]),
('BD','Bangladesh',24.2,89.7,array['bangladesh']::text[]),
('BE','Bélgica',50.8,4.8,array['belgica','belgium']::text[]),
('BF','Burkina Faso',12.7,-1.4,array['burkina faso']::text[]),
('BG','Bulgária',42.5,25.2,array['bulgaria']::text[]),
('BH','Bahrein',26.1,50.6,array['bahrain','bahrein']::text[]),
('BI','Burundi',-3.3,29.9,array['burundi']::text[]),
('BJ','Benim',10.3,2.4,array['benim','benin']::text[]),
('BL','Coletividade de São Bartolomeu',17.9,-62.8,array['coletividade de sao bartolomeu','saint barthelemy','st barthelemy']::text[]),
('BM','Bermudas',32.3,-64.8,array['bermuda','bermudas']::text[]),
('BN','Brunei',4.4,114.6,array['brunei','brunei darussalam']::text[]),
('BO','Bolívia',-16.7,-64.6,array['bolivia']::text[]),
('BR','Brasil',-12.1,-49.6,array['brasil','brazil']::text[]),
('BS','Bahamas',26.4,-77.1,array['bahamas','ilhas bahamas','the bahamas']::text[]),
('BT','Butão',27.5,90.0,array['bhutan','butao']::text[]),
('BW','Botsuana',-22.1,24.2,array['botsuana','botswana']::text[]),
('BY','Bielorrússia',53.8,28.4,array['belarus','bielorrussia']::text[]),
('BZ','Belize',17.2,-88.7,array['belize']::text[]),
('CA','Canadá',60.3,-101.9,array['canada']::text[]),
('CD','República Democrática do Congo',-1.9,23.5,array['dem rep congo','democratic republic of the congo','republica democratica do congo']::text[]),
('CF','República Centro-Africana',7.0,20.9,array['central african rep','central african republic','republica centro africana']::text[]),
('CG','República do Congo',0.1,15.9,array['congo','republic of the congo','republica do congo']::text[]),
('CH','Suíça',46.7,7.5,array['suica','switzerland']::text[]),
('CI','Costa do Marfim',7.5,-5.6,array['costa do marfim','cote d ivoire','ivory coast']::text[]),
('CK','Ilhas Cook',-21.2,-159.8,array['cook is','cook islands','ilhas cook']::text[]),
('CL','Chile',-38.2,-72.3,array['chile']::text[]),
('CM','Camarões',4.6,12.5,array['camaroes','cameroon']::text[]),
('CN','China',32.5,106.3,array['china','people s republic of china']::text[]),
('CO','Colômbia',3.4,-73.2,array['colombia']::text[]),
('CR','Costa Rica',10.1,-84.1,array['costa rica']::text[]),
('CU','Cuba',21.3,-78.0,array['cuba']::text[]),
('CV','Cabo Verde',15.1,-23.6,array['cabo verde','cape verde','republic of cabo verde']::text[]),
('CW','Curaçao',12.1,-68.9,array['curacao']::text[]),
('CY','Chipre',34.9,33.1,array['chipre','cyprus']::text[]),
('CZ','Chéquia',49.9,15.4,array['chequia','czech republic','czechia','republica tcheca','tchequia']::text[]),
('DE','Alemanha',51.0,9.7,array['alemanha','germany']::text[]),
('DJ','Djibouti',12.0,42.5,array['djibouti']::text[]),
('DK','Dinamarca',56.0,9.0,array['denmark','dinamarca']::text[]),
('DM','Dominica',15.5,-61.3,array['dominica']::text[]),
('DO','República Dominicana',19.1,-70.7,array['dominican rep','dominican republic','republica dominicana']::text[]),
('DZ','Argélia',27.4,2.8,array['algeria','argelia']::text[]),
('EC','Equador',-1.3,-78.2,array['ecuador','equador']::text[]),
('EE','Estónia',58.7,25.9,array['estonia']::text[]),
('EG','Egito',26.2,29.4,array['egito','egypt']::text[]),
('EH','Sara Ocidental',24.0,-12.6,array['sara ocidental','w sahara','western sahara']::text[]),
('ER','Eritreia',15.8,38.3,array['eritrea','eritreia']::text[]),
('ES','Espanha',40.1,-3.5,array['espanha','spain']::text[]),
('ET','Etiópia',8.0,39.1,array['ethiopia','etiopia']::text[]),
('FI','Finlândia',63.3,27.3,array['finland','finlandia']::text[]),
('FJ','Fiji',-17.8,178.0,array['fiji']::text[]),
('FK','Ilhas Malvinas',-51.6,-58.7,array['falkland is','falkland islands','falkland islands malvinas','ilhas malvinas']::text[]),
('FM','Micronésia',6.9,158.2,array['federated states of micronesia','micronesia']::text[]),
('FO','Ilhas Feroe',62.2,-7.1,array['faeroe is','faeroe islands','faroe islands','ilhas feroe']::text[]),
('FR','França',46.7,2.6,array['franca','france']::text[]),
('GA','Gabão',-0.4,11.8,array['gabao','gabon']::text[]),
('GB','Reino Unido',54.4,-2.1,array['england','escocia','gra bretanha','great britain','inglaterra','irlanda do norte','northern ireland','pais de gales','reino unido','scotland','u k','uk','united kingdom','wales']::text[]),
('GD','Granada',12.1,-61.7,array['granada','grenada']::text[]),
('GE','Geórgia',41.9,43.7,array['georgia country','georgia pais','pais georgia']::text[]),
('GG','Guernsey',49.5,-2.6,array['guernsey']::text[]),
('GH','Gana',7.7,-1.0,array['gana','ghana']::text[]),
('GL','Groenlândia',74.3,-39.3,array['greenland','groenlandia']::text[]),
('GM','Gâmbia',13.6,-15.0,array['gambia','the gambia']::text[]),
('GN','Guiné',10.6,-10.0,array['guine','guinea']::text[]),
('GQ','Guiné Equatorial',2.3,9.0,array['eq guinea','equatorial guinea','guine equatorial']::text[]),
('GR','Grécia',39.5,21.7,array['grecia','greece']::text[]),
('GS','Ilhas Geórgia do Sul e Sandwich do Sul',-55.7,-31.1,array['ilhas georgia do sul e sandwich do sul','s geo and the is','south georgia and the islands','south georgia and the south sandwich islands']::text[]),
('GT','Guatemala',15.0,-90.5,array['guatemala']::text[]),
('GU','Guam',13.4,144.7,array['guam']::text[]),
('GW','Guiné-Bissau',12.2,-14.5,array['guine bissau','guinea bissau']::text[]),
('GY','Guiana',5.1,-58.9,array['guiana','guyana']::text[]),
('HK','Hong Kong',22.4,114.1,array['hong kong','hong kong s a r']::text[]),
('HM','Ilha Heard e Ilhas McDonald',-53.1,73.5,array['heard i and mcdonald is','heard i and mcdonald islands','heard island and mcdonald islands','ilha heard e ilhas mcdonald']::text[]),
('HN','Honduras',14.8,-86.9,array['honduras']::text[]),
('HR','Croácia',45.8,16.4,array['croacia','croatia']::text[]),
('HT','Haiti',19.3,-72.2,array['haiti']::text[]),
('HU','Hungria',47.1,19.4,array['hungary','hungria']::text[]),
('ID','Indonésia',-1.0,101.9,array['indonesia']::text[]),
('IE','República da Irlanda',53.1,-7.8,array['ireland','republica da irlanda']::text[]),
('IL','Israel',30.9,34.8,array['israel']::text[]),
('IM','Ilha de Man',54.2,-4.5,array['ilha de man','isle of man']::text[]),
('IN','Índia',22.7,79.4,array['india']::text[]),
('IO','Território Britânico do Oceano Índico',-6.2,71.3,array['br indian ocean ter','british indian ocean territory','territorio britanico do oceano indico']::text[]),
('IQ','Iraque',33.1,43.3,array['iraq','iraque']::text[]),
('IR','Irão',32.2,54.9,array['iran','irao']::text[]),
('IS','Islândia',64.8,-18.7,array['iceland','islandia']::text[]),
('IT','Itália',44.7,11.1,array['italia','italy']::text[]),
('JE','Jersey',49.2,-2.1,array['jersey']::text[]),
('JM','Jamaica',18.1,-77.3,array['jamaica']::text[]),
('JO','Jordânia',30.8,36.4,array['jordan','jordania']::text[]),
('JP','Japão',36.1,138.4,array['japan','japao']::text[]),
('KE','Quénia',0.5,37.9,array['kenya','quenia']::text[]),
('KG','Quirguistão',41.7,74.5,array['kyrgyzstan','quirguistao']::text[]),
('KH','Camboja',12.6,104.5,array['cambodia','camboja']::text[]),
('KI','Kiribati',1.8,-157.4,array['kiribati']::text[]),
('KM','Comores',-11.7,43.3,array['comores','comoros']::text[]),
('KN','São Cristóvão e Nevis',17.3,-62.8,array['saint kitts and nevis','sao cristovao e nevis','st kitts and nevis']::text[]),
('KP','Coreia do Norte',39.9,126.4,array['coreia do norte','dem rep korea','north korea']::text[]),
('KR','Coreia do Sul',36.4,128.1,array['coreia do sul','republic of korea','south korea']::text[]),
('KW','Kuwait',29.4,47.3,array['kuwait']::text[]),
('KY','Ilhas Caimão',19.3,-81.2,array['cayman is','cayman islands','ilhas caimao']::text[]),
('KZ','Cazaquistão',49.1,68.7,array['cazaquistao','kazakhstan']::text[]),
('LA','Laos',19.4,102.5,array['lao pdr','laos']::text[]),
('LB','Líbano',34.1,36.0,array['lebanon','libano']::text[]),
('LC','Santa Lúcia',13.9,-61.0,array['saint lucia','santa lucia']::text[]),
('LI','Liechtenstein',47.1,9.6,array['liechtenstein']::text[]),
('LK','Sri Lanka',7.6,80.7,array['sri lanka']::text[]),
('LR','Libéria',6.4,-9.5,array['liberia']::text[]),
('LS','Lesoto',-29.5,28.2,array['lesotho','lesoto']::text[]),
('LT','Lituânia',55.1,24.1,array['lithuania','lituania']::text[]),
('LU','Luxemburgo',49.7,6.1,array['luxembourg','luxemburgo']::text[]),
('LV','Letónia',57.1,25.5,array['latvia','letonia']::text[]),
('LY','Líbia',26.6,18.0,array['libia','libya']::text[]),
('MA','Marrocos',31.7,-7.2,array['marrocos','morocco']::text[]),
('MC','Mónaco',43.7,7.4,array['monaco']::text[]),
('MD','Moldávia',47.4,28.5,array['moldavia','moldova']::text[]),
('ME','Montenegro',42.8,19.1,array['montenegro']::text[]),
('MF','São Martinho',18.1,-63.0,array['saint martin','st martin']::text[]),
('MG','Madagáscar',-18.6,46.7,array['madagascar']::text[]),
('MH','Ilhas Marshall',7.1,171.2,array['ilhas marshall','marshall is','marshall islands']::text[]),
('MK','Macedónia do Norte',41.6,21.6,array['macedonia do norte','north macedonia']::text[]),
('ML','Mali',18.7,-2.0,array['mali']::text[]),
('MM','Myanmar',21.6,95.8,array['myanmar']::text[]),
('MN','Mongólia',46.0,104.2,array['mongolia']::text[]),
('MO','Macau',22.1,113.6,array['macao','macao s a r','macau']::text[]),
('MP','Ilhas Marianas do Norte',15.2,145.7,array['ilhas marianas do norte','n mariana is','northern mariana islands']::text[]),
('MR','Mauritânia',19.6,-9.7,array['mauritania']::text[]),
('MS','Montserrat',16.7,-62.2,array['montserrat']::text[]),
('MT','Malta',35.9,14.4,array['malta']::text[]),
('MU','Maurícia',-20.3,57.6,array['mauricia','mauritius']::text[]),
('MV','Maldivas',4.2,73.5,array['maldivas','maldives']::text[]),
('MW','Malawi',-13.4,33.6,array['malawi']::text[]),
('MX','México',23.9,-102.3,array['mexico']::text[]),
('MY','Malásia',2.5,113.8,array['malasia','malaysia']::text[]),
('MZ','Moçambique',-13.9,37.8,array['mocambique','mozambique']::text[]),
('NA','Namíbia',-20.6,17.1,array['namibia']::text[]),
('NC','Nova Caledónia',-21.1,165.1,array['new caledonia','nova caledonia']::text[]),
('NE','Níger',17.4,9.5,array['niger']::text[]),
('NF','Ilha Norfolk',-29.0,168.0,array['ilha norfolk','norfolk island']::text[]),
('NG','Nigéria',9.4,7.5,array['nigeria']::text[]),
('NI','Nicarágua',12.7,-85.1,array['nicaragua']::text[]),
('NL','Países Baixos',52.4,5.6,array['netherlands','paises baixos']::text[]),
('NO','Noruega',61.4,9.7,array['noruega','norway']::text[]),
('NP','Nepal',28.3,83.6,array['nepal']::text[]),
('NR','Nauru',-0.5,166.9,array['nauru']::text[]),
('NU','Niue',-19.0,-169.9,array['niue']::text[]),
('NZ','Nova Zelândia',-39.8,172.8,array['new zealand','nova zelandia']::text[]),
('OM','Omã',22.1,57.3,array['oma','oman']::text[]),
('PA','Panamá',8.7,-80.4,array['panama']::text[]),
('PE','Peru',-13.0,-72.9,array['peru']::text[]),
('PF','Polinésia Francesa',-17.6,-149.5,array['fr polynesia','french polynesia','polinesia francesa']::text[]),
('PG','Papua-Nova Guiné',-5.7,143.9,array['papua new guinea','papua nova guine']::text[]),
('PH','Filipinas',11.2,122.5,array['filipinas','philippines']::text[]),
('PK','Paquistão',29.3,68.5,array['pakistan','paquistao']::text[]),
('PL','Polónia',52.0,19.5,array['poland','polonia']::text[]),
('PM','Saint-Pierre e Miquelon',47.0,-56.3,array['saint pierre and miquelon','saint pierre e miquelon','st pierre and miquelon']::text[]),
('PN','Ilhas Pitcairn',-24.4,-128.3,array['ilhas pitcairn','pitcairn is','pitcairn islands']::text[]),
('PR','Porto Rico',18.2,-66.5,array['porto rico','puerto rico']::text[]),
('PS','Palestina',32.0,35.3,array['palestina','palestine']::text[]),
('PT','Portugal',39.6,-8.3,array['portugal']::text[]),
('PW','Palau',7.5,134.6,array['palau']::text[]),
('PY','Paraguai',-21.7,-60.1,array['paraguai','paraguay']::text[]),
('QA','Catar',25.2,51.1,array['catar','qatar']::text[]),
('RO','Roménia',45.7,25.0,array['romania','romenia']::text[]),
('RS','Sérvia',44.2,20.8,array['republic of serbia','serbia','servia']::text[]),
('RU','Rússia',58.2,44.7,array['federacao russa','russia','russian federation']::text[]),
('RW','Ruanda',-1.9,30.1,array['ruanda','rwanda']::text[]),
('SA','Arábia Saudita',23.8,44.7,array['arabia saudita','saudi arabia']::text[]),
('SB','Ilhas Salomão',-8.0,159.2,array['ilhas salomao','solomon is','solomon islands']::text[]),
('SC','Seychelles',-4.7,55.5,array['seychelles']::text[]),
('SD','Sudão',16.3,29.3,array['sudan','sudao']::text[]),
('SE','Suécia',65.9,19.0,array['suecia','sweden']::text[]),
('SG','Singapura',1.4,103.8,array['singapore','singapura']::text[]),
('SH','Santa Helena',-16.0,-5.7,array['saint helena','santa helena']::text[]),
('SI','Eslovénia',46.1,14.9,array['eslovenia','slovenia']::text[]),
('SK','Eslováquia',48.7,19.0,array['eslovaquia','slovakia']::text[]),
('SL','Serra Leoa',8.6,-11.8,array['serra leoa','sierra leone']::text[]),
('SM','San Marino',43.9,12.4,array['san marino']::text[]),
('SN','Senegal',15.1,-14.8,array['senegal']::text[]),
('SO','Somália',3.6,45.2,array['somalia']::text[]),
('SR','Suriname',4.1,-55.9,array['suriname']::text[]),
('SS','Sudão do Sul',7.2,30.4,array['s sudan','south sudan','sudao do sul']::text[]),
('ST','São Tomé e Príncipe',1.0,7.0,array['sao tome and principe','sao tome e principe']::text[]),
('SV','El Salvador',13.7,-88.9,array['el salvador']::text[]),
('SX','São Martinho',18.0,-63.1,array['sint maarten']::text[]),
('SY','Síria',35.0,38.3,array['siria','syria']::text[]),
('SZ','Essuatíni',-26.5,31.5,array['essuatini','eswatini','kingdom of eswatini']::text[]),
('TC','Turks e Caicos',21.8,-71.8,array['turks and caicos is','turks and caicos islands','turks e caicos']::text[]),
('TD','Chade',15.1,18.6,array['chad','chade']::text[]),
('TF','Terras Austrais e Antárticas Francesas',-49.3,69.1,array['fr s antarctic lands','french southern and antarctic lands','terras austrais e antarticas francesas']::text[]),
('TG','Togo',8.8,1.1,array['togo']::text[]),
('TH','Tailândia',15.5,101.1,array['tailandia','thailand']::text[]),
('TJ','Tajiquistão',38.2,72.6,array['tajikistan','tajiquistao']::text[]),
('TL','Timor-Leste',-8.8,125.9,array['east timor','timor leste']::text[]),
('TM','Turquemenistão',39.9,58.7,array['turkmenistan','turquemenistao']::text[]),
('TN','Tunísia',33.7,9.0,array['tunisia']::text[]),
('TO','Tonga',-21.2,-175.2,array['tonga']::text[]),
('TR','Turquia',39.3,34.5,array['turkey','turkiye','turquia']::text[]),
('TT','Trinidad e Tobago',11.0,-60.9,array['trinidad and tobago','trinidad e tobago']::text[]),
('TV','Tuvalu',-8.5,179.2,array['tuvalu']::text[]),
('TZ','Tanzânia',-6.1,35.0,array['tanzania','united republic of tanzania']::text[]),
('UA','Ucrânia',49.7,32.1,array['ucrania','ukraine']::text[]),
('UG','Uganda',2.0,32.9,array['uganda']::text[]),
('US','Estados Unidos',39.5,-97.5,array['e u a','estados unidos','estados unidos da america','eua','u s','u s a','united states','united states of america','us','usa']::text[]),
('UY','Uruguai',-33.0,-56.0,array['uruguai','uruguay']::text[]),
('UZ','Uzbequistão',41.7,64.0,array['uzbekistan','uzbequistao']::text[]),
('VA','Vaticano',41.9,12.5,array['vatican','vatican city','vaticano']::text[]),
('VC','São Vicente e Granadinas',13.1,-61.3,array['saint vincent and the grenadines','sao vicente e granadinas','st vin and gren']::text[]),
('VE','Venezuela',7.2,-64.6,array['venezuela']::text[]),
('VG','Ilhas Virgens Britânicas',18.4,-64.6,array['british virgin is','british virgin islands','ilhas virgens britanicas']::text[]),
('VI','Ilhas Virgens Americanas',17.7,-64.8,array['ilhas virgens americanas','u s virgin is','united states virgin islands']::text[]),
('VN','Vietname',21.7,105.4,array['vietnam','vietname']::text[]),
('VU','Vanuatu',-15.4,166.9,array['vanuatu']::text[]),
('WF','Wallis e Futuna',-14.3,-178.1,array['wallis and futuna','wallis and futuna is','wallis and futuna islands','wallis e futuna']::text[]),
('WS','Samoa',-13.6,-172.4,array['samoa']::text[]),
('XK','Kosovo',42.6,20.9,array['kosovo']::text[]),
('YE','Iémen',15.3,45.9,array['iemen','yemen']::text[]),
('ZA','África do Sul',-29.7,23.7,array['africa do sul','south africa']::text[]),
('ZM','Zâmbia',-14.7,26.4,array['zambia']::text[]),
('ZW','Zimbábue',-18.9,29.9,array['zimbabue','zimbabwe']::text[])
on conflict (code) do nothing;
insert into atlas_sync.regions(code,country_code,name,latitude,longitude,aliases,geo_source) values
('AU-ACT','AU','Território da Capital Australiana',-35.5,149.0,array['australian capital territory','territorio da capital australiana']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('AU-NSW','AU','Nova Gales do Sul',-32.5,146.8,array['new south wales','nova gales do sul']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('AU-NT','AU','Território do Norte',-20.1,133.8,array['northern territory','territorio do norte']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('AU-QLD','AU','Queensland',-23.1,144.8,array['queensland']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('AU-SA','AU','Austrália Meridional',-29.7,135.8,array['australia meridional','south australia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('AU-TAS','AU','Tasmânia',-42.1,146.6,array['tasmania']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('AU-VIC','AU','Vitória',-37.0,144.8,array['victoria','vitoria']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('AU-WA','AU','Austrália Ocidental',-25.8,121.6,array['australia ocidental','western australia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('AU-X02~','AU','Território da Baía Jervis',-35.2,150.7,array['jervis bay territory','territorio da baia jervis']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-AC','BR','Acre',-8.9,-70.3,array['ac','acre']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-AL','BR','Alagoas',-9.8,-36.7,array['al','alagoas']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-AM','BR','Amazonas',-4.2,-63.8,array['am','amazonas']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-AP','BR','Amapá',1.4,-51.7,array['amapa','ap']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-BA','BR','Bahia',-12.4,-41.8,array['ba','bahia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-CE','BR','Ceará',-5.4,-39.3,array['ce','ceara']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-DF','BR','Federal',-15.8,-47.8,array['df','distrito federal','federal']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-ES','BR','Espírito Santo',-19.7,-40.5,array['es','espirito santo']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-GO','BR','Goiás',-15.9,-49.6,array['go','goias']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-MA','BR','Maranhão',-5.0,-45.4,array['ma','maranhao']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-MG','BR','Minas Gerais',-18.6,-44.5,array['mg','minas gerais']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-MS','BR','Mato Grosso do Sul',-20.7,-54.6,array['mato grosso do sul','ms']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-MT','BR','Mato Grosso',-13.4,-55.9,array['mato grosso','mt']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-PA','BR','Pará',-4.4,-52.6,array['pa','para']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-PB','BR','Paraíba',-7.3,-36.3,array['paraiba','pb']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-PE','BR','Pernambuco',-8.5,-37.3,array['pe','pernambuco']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-PI','BR','Piauí',-8.1,-43.2,array['pi','piaui']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-PR','BR','Paraná',-24.7,-51.3,array['parana','pr']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-RJ','BR','Rio de Janeiro',-22.4,-43.1,array['rio de janeiro','rj']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-RN','BR','Rio Grande do Norte',-5.7,-36.5,array['rio grande do norte','rn']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-RO','BR','Rondônia',-11.0,-63.1,array['ro','rondonia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-RR','BR','Roraima',1.9,-61.3,array['roraima','rr']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-RS','BR','Rio Grande do Sul',-29.7,-53.7,array['rio grande do sul','rs']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-SC','BR','Santa Catarina',-27.0,-51.2,array['santa catarina','sc']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-SE','BR','Sergipe',-10.6,-37.4,array['se','sergipe']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-SP','BR','São Paulo',-22.2,-48.5,array['sao paulo','sp']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('BR-TO','BR','Tocantins',-10.2,-48.3,array['to','tocantins']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-AB','CA','Alberta',55.3,-115,array['alberta']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-BC','CA','Colúmbia Britânica',54.7,-124.7,array['british columbia','columbia britanica']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-MB','CA','Manitoba',54.9,-97.4,array['manitoba']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-NB','CA','Novo Brunswick',46.6,-66.5,array['new brunswick','novo brunswick']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-NL','CA','Terra Nova e Labrador',48.7,-56.2,array['newfoundland and labrador','terra nova e labrador']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-NS','CA','Nova Escócia',45.2,-62.8,array['nova escocia','nova scotia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-NT','CA','Territórios do Noroeste',64.1,-119.9,array['northwest territories','territorios do noroeste']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-NU','CA','Nunavut',64.4,-97.1,array['nunavut']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-ON','CA','Ontário',50.5,-84.8,array['ontario']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-PE','CA','Ilha do Príncipe Eduardo',46.3,-63.4,array['ilha do principe eduardo','prince edward island']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-QC','CA','Quebec',52.3,-73.7,array['quebec','quebeque']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-SK','CA','Saskatchewan',54.5,-105.7,array['saskatchewan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CA-YT','CA','Yukon',63.6,-135.7,array['yukon']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-AH','CN','Anhui',32.0,117.3,array['anhui']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-BJ','CN','Pequim',39.9,116.4,array['beijing','pequim']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-CQ','CN','Chongqing',30.0,107.7,array['chongqing']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-FJ','CN','Fujian',26.4,118.2,array['fujian']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-GD','CN','Guangdong',23.8,113.7,array['guangdong']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-GS','CN','Gansu',38.7,100.7,array['gansu']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-GX','CN','Guangxi',23.7,108.8,array['guangxi']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-GZ','CN','Guizhou',26.8,106.6,array['guizhou']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-HA','CN','Henan',33.9,113.5,array['henan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-HB','CN','Hubei',31.0,112.3,array['hubei']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-HE','CN','Hebei',38.5,115.3,array['hebei']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-HI','CN','Hainan',19.2,109.8,array['hainan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-HL','CN','Heilongjiang',46.8,128.0,array['heilongjiang']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-HN','CN','Hunan',27.7,111.7,array['hunan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-JL','CN','Jilin',43.3,126.5,array['jilin']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-JS','CN','Jiangsu',33.0,119.9,array['jiangsu']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-JX','CN','Jiangxi',27.6,116.0,array['jiangxi']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-LN','CN','Liaoning',41.4,123.1,array['liaoning']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-NM','CN','Mongólia Interior',41.6,111.6,array['inner mongol','inner mongolia','mongolia interior']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-NX','CN','Ningxia',37.2,106.0,array['ningxia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-QH','CN','Qinghai',35.3,96.2,array['qinghai']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-SC','CN','Sujuão',30.5,102.4,array['sichuan','sujuao']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-SD','CN','Shandong',36.3,118.1,array['shandong']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-SH','CN','Xangai',31.1,121.4,array['shanghai','xangai']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-SN','CN','Shaanxi',33.8,108.4,array['shaanxi']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-SX','CN','Shanxi',37.8,112.4,array['shanxi']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-TJ','CN','Tianjin',39.4,117.3,array['tianjin']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-XJ','CN','Xinjiang',41.1,85.4,array['xinjiang']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-XZ','CN','do Tibete',31.5,88.4,array['do tibete','tibet','xizang']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-YN','CN','Yunnan',24.5,101.7,array['yunnan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('CN-ZJ','CN','Zhejiang',29.1,120.0,array['zhejiang']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('GB-ENG','GB','Inglaterra',52.2,-0.7,array['england','inglaterra']::text[],'GeoNames 6269131 (CC BY 4.0, referência regional)'),
('ID-AC','ID','Achém',4.4,97.0,array['aceh','achem']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-BA','ID','Bali',-8.3,115.2,array['bali']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-BB','ID','Bangka-Belitung',-3.0,106.8,array['bangka belitung','bangka belitung islands']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-BE','ID','Bengkulu',-3.5,102.4,array['bengkulu']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-BT','ID','Banten',-6.3,106.2,array['banten']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-GO','ID','Gorontalo',0.8,122.3,array['gorontalo']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-JA','ID','Jambi',-1.7,102.8,array['jambi']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-JB','ID','Java Ocidental',-6.9,107.6,array['java ocidental','jawa barat','west java']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-JI','ID','Java Oriental',-7.9,112.6,array['east java','java oriental','jawa timur']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-JK','ID','Jacarta',-6.2,106.8,array['jacarta','jakarta','jakarta raya']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-JT','ID','Java Central',-7.3,109.9,array['central java','java central','jawa tengah']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-KB','ID','Kalimantan Ocidental',-0.1,111.3,array['kalimantan barat','kalimantan ocidental','west kalimantan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-KI','ID','Kalimantan Oriental',1.3,116.4,array['east kalimantan','kalimantan oriental','kalimantan timur']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-KR','ID','Ilhas Riau',-0.1,104.6,array['ilhas riau','kepulauan riau','riau islands']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-KS','ID','Kalimantan do Sul',-3.0,115.5,array['kalimantan do sul','kalimantan selatan','south kalimantan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-KT','ID','Kalimantan Central',-1.8,113.3,array['central kalimantan','kalimantan central','kalimantan tengah']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-LA','ID','Lampung',-4.9,105.1,array['lampung']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-MA','ID','Molucas',-8.2,128.2,array['maluku','molucas']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-MU','ID','Molucas do Norte',-2.3,126.0,array['maluku utara','molucas do norte','north maluku']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-NB','ID','Sonda Ocidental',-8.6,116.3,array['nusa tenggara barat','sonda ocidental','west nusa tenggara']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-NT','ID','Sonda Oriental',-8.6,120.7,array['east nusa tenggara','nusa tenggara timur','sonda oriental']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-PA','ID','Papua',-4.1,138.7,array['papua']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-PB','ID','Papua Ocidental',-1.3,132.8,array['papua barat','papua ocidental','west papua']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-RI','ID','Riau',0.4,101.7,array['riau']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-SA','ID','Celebes do Norte',0.9,124.4,array['celebes do norte','north sulawesi','sulawesi utara']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-SB','ID','Sumatra Ocidental',-0.6,100.6,array['sumatera barat','sumatra ocidental','west sumatra']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-SG','ID','Celebes do Sudeste',-4.1,122.1,array['celebes do sudeste','southeast sulawesi','sulawesi tenggara']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-SN','ID','Celebes do Sul',-3.7,120.0,array['celebes do sul','south sulawesi','sulawesi selatan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-SR','ID','Celebes Ocidental',-2.7,119.3,array['celebes ocidental','sulawesi barat','west sulawesi']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-SS','ID','Sumatra do Sul',-3.4,104.1,array['south sumatra','sumatera selatan','sumatra do sul']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-ST','ID','Celebes Central',-1.3,120.2,array['celebes central','central sulawesi','sulawesi tengah']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-SU','ID','Sumatra do Norte',2.4,99.2,array['north sumatra','sumatera utara','sumatra do norte']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ID-YO','ID','Yogyakarta',-7.8,110.4,array['yogyakarta']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-AN','IN','Andamão e Nicobar',6.8,93.8,array['andaman and nicobar','andaman and nicobar islands','andamao e nicobar']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-AP','IN','Andra Pradexe',16.5,79.2,array['andhra pradesh','andra pradexe']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-AR','IN','Arunachal Pradesh',28.4,94.5,array['arunachal pradesh']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-AS','IN','Assam',26.3,93.0,array['assam']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-BR','IN','Bihar',25.7,85.8,array['bihar']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-CH','IN','Chandigarh',30.7,76.8,array['chandigarh']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-CT','IN','Chhattisgarh',21.8,82.3,array['chhattisgarh']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-DH','IN','Dadrá e Nagar Aveli e Damão e Diu',20.2,73.0,array['dadra and nagar haveli and daman and diu','dadra e nagar aveli e damao e diu']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-DL','IN','Deli',28.7,77.1,array['delhi','deli']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-GA','IN','Goa',15.3,74.0,array['goa']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-GJ','IN','Gujarate',22.8,71.3,array['gujarat','gujarate']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-HP','IN','Himachal Pradesh',31.7,77.3,array['himachal pradesh']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-HR','IN','Haryana',29.1,76.3,array['haryana']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-JH','IN','Jharkhand',23.5,85.1,array['jharkhand']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-JK','IN','Jammu e Caxemira',34.0,76.6,array['jammu and kashmir','jammu e caxemira']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-KA','IN','Carnataca',14.4,75.7,array['carnataca','karnataka']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-KL','IN','Kerala',10.4,76.5,array['kerala']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-LA','IN','Ladaque',34.0,77.5,array['ladakh','ladaque']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-LD','IN','Laquedivas',11.2,72.8,array['lakshadweep','laquedivas']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-MH','IN','Maharashtra',19.5,75.5,array['maharashtra']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-ML','IN','Meghalaya',25.5,91.3,array['meghalaya']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-MN','IN','Manipur',24.7,93.8,array['manipur']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-MP','IN','Madhya Pradesh',22.9,78.4,array['madhya pradesh']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-MZ','IN','Mizoram',23.2,92.8,array['mizoram']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-NL','IN','Nagaland',26.1,94.6,array['nagaland']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-OR','IN','Orissa',20.6,84.4,array['odisha','orissa']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-PB','IN','Punjab',31.0,75.4,array['punjab']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-PY','IN','Puducherry',10.9,79.8,array['puducherry']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-RJ','IN','Rajastão',26.7,73.9,array['rajastao','rajasthan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-SK','IN','Siquim',27.6,88.4,array['sikkim','siquim']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-TG','IN','Telangana',17.4,78.5,array['telangana']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-TN','IN','Tamil Nadu',11.0,78.3,array['tamil nadu']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-TR','IN','Tripura',23.9,91.7,array['tripura']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-UP','IN','Uttar Pradesh',26.7,81.0,array['uttar pradesh']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-UT','IN','Uttarakhand',30.1,79.3,array['uttarakhand']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('IN-WB','IN','Bengala Ocidental',23.1,87.7,array['bengala ocidental','west bengal']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-AD','RU','Adiguésia',44.5,40.1,array['adiguesia','adygey','republic of adygea']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-AL','RU','Altai',51.0,86.9,array['altai','altai republic','gorno altay']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-ALT','RU','Altai',52.4,82.9,array['altai','altai republic','altay']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-AMU','RU','Amur',52.9,128.4,array['amur']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-ARK','RU','Arkhangelsk',63.3,42.0,array['arkhangel sk','arkhangelsk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-AST','RU','Astracã',47.0,47.7,array['astraca','astrakhan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-BA','RU','Bascortostão',54.2,56.6,array['bascortostao','bashkortostan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-BEL','RU','Belgorod',50.9,37.3,array['belgorod']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-BRY','RU','Briansk',53.1,33.3,array['briansk','bryansk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-BU','RU','Buriácia',52.9,109.3,array['buriacia','buryat','republic of buryatia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-CE','RU','Chechénia',43.2,45.8,array['chechen republic','chechenia','chechnya']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-CHE','RU','Cheliabinsk',54.1,60.2,array['cheliabinsk','chelyabinsk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-CHU','RU','Chukotka',66.8,170.5,array['chukchi autonomous okrug','chukotka','chukotka autonomous okrug']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-CU','RU','Chuváchia',55.5,47.2,array['chuvachia','chuvash','chuvash republic']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-DA','RU','Daguestão',42.4,47.1,array['dagestan','daguestao','republic of dagestan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-IN','RU','Inguchétia',43.4,44.8,array['inguchetia','ingush','republic of ingushetia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-IRK','RU','Irkutsk',56.8,106.0,array['irkutsk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-IVA','RU','Ivanovo',57.1,41.6,array['ivanovo']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KAM','RU','Krai de Kamtchatka',56.5,160.2,array['kamchatka','kamchatka krai','krai de kamtchatka']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KB','RU','Cabárdia-Balcária',43.4,43.4,array['cabardia balcaria','kabardin balkar','kabardino balkaria']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KC','RU','Carachai-Circássia',43.7,41.7,array['carachai circassia','karachay cherkess','karachay cherkess republic']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KDA','RU','Krai de Krasnodar',45.8,39.5,array['krai de krasnodar','krasnodar','krasnodar krai']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KEM','RU','Kemerovo',54.6,87.2,array['kemerovo']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KGD','RU','Kaliningrado',54.7,21.2,array['kaliningrad','kaliningrado']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KGN','RU','Kurgan',55.4,65.4,array['kurgan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KHA','RU','Krai de Khabarovsk',57.0,135.4,array['khabarovsk','khabarovsk krai','krai de khabarovsk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KHM','RU','Khantia-Mansia',61.4,71.4,array['khantia mansia','khanty mansi autonomous okrug','khanty mansiy']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KIR','RU','Kirov',58.2,50.1,array['kirov']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KK','RU','Cacássia',53.4,89.8,array['cacassia','khakass','republic of khakassia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KL','RU','Calmúquia',46.5,45.5,array['calmuquia','kalmyk','republic of kalmykia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KLU','RU','Kaluga',54.2,35.3,array['kaluga']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KO','RU','República de Komi',64.1,55.8,array['komi','komi republic','republica de komi']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KOS','RU','Kostroma',58.4,43.5,array['kostroma']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KR','RU','República da Carélia',63.5,33.1,array['karelia','republica da carelia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KRS','RU','Kursk',51.7,36.3,array['kursk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-KYA','RU','Krai de Krasnoiarsk',65.6,95.2,array['krai de krasnoiarsk','krasnoyarsk','krasnoyarsk krai']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-LEN','RU','Leningrado',60.0,32.8,array['leningrad','leningrado']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-LIP','RU','Lipetsk',52.7,39.2,array['lipetsk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-MAG','RU','Magadan',62.6,153.8,array['maga buryatdan','magadan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-ME','RU','Mari El',56.5,47.9,array['mari el','mari el republic','mariy el']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-MO','RU','Mordóvia',54.1,44.5,array['mordovia','republic of mordovia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-MOS','RU','Moscovo',55.7,37.6,array['moscovo','moscow','moskva']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-MOW','RU','Moscovo',55.2,38.7,array['moscovo','moscow','moskovskaya']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-MUR','RU','Murmansk',68.0,34.3,array['murmansk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-NEN','RU','Nenetsia',67.8,56.3,array['nenets','nenets autonomous okrug','nenetsia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-NGR','RU','Novgorod',58.4,32.9,array['novgorod']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-NIZ','RU','Níjni Novgorod',56.1,44.8,array['nijni novgorod','nizhegorod','nizhny novgorod']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-NVS','RU','Novosibirsk',55.3,80.1,array['novosibirsk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-OMS','RU','Omsk',56.0,73.4,array['omsk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-ORE','RU','Oremburgo',51.5,56.2,array['oremburgo','orenburg']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-ORL','RU','Oriol',52.9,36.4,array['orel','oriol','oryol']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-PER','RU','Krai de Perm',58.9,56.6,array['krai de perm','perm','perm krai']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-PNZ','RU','Penza',53.1,44.8,array['penza']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-PRI','RU','Krai do Litoral',44.9,134.6,array['krai do litoral','primor ye','primorsky krai']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-PSK','RU','Pskov',57.2,29.1,array['pskov']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-ROS','RU','Rostov',48.0,41.3,array['rostov']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-RYA','RU','Riazan',54.3,40.6,array['riazan','ryazan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-SA','RU','Iacútia',65.6,131.0,array['iacutia','sakha republic','sakha yakutia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-SAK','RU','Sacalina',47.3,152.5,array['sacalina','sakhalin']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-SAM','RU','Samara',53.2,50.4,array['samara']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-SAR','RU','Saratov',51.7,46.6,array['saratov']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-SE','RU','Ossétia do Norte-Alânia',43.0,44.2,array['north ossetia','ossetia do norte alania','republic of north ossetia alania']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-SMO','RU','Smolensk',54.7,33.1,array['smolensk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-SPE','RU','São Petersburgo',59.8,30.3,array['city of st petersburg','saint petersburg','sao petersburgo']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-STA','RU','Krai de Stavropol',45.0,43.3,array['krai de stavropol','stavropol','stavropol krai']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-SVE','RU','Sverdlovsk',58.9,61.7,array['sverdlovsk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-TA','RU','Tartaristão',55.4,50.7,array['republic of tatarstan','tartaristao','tatarstan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-TAM','RU','Tambov',52.8,41.6,array['tambov']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-TOM','RU','Tomsk',58.4,82.2,array['tomsk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-TUL','RU','Tula',54.1,37.4,array['tula']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-TVE','RU','Tver',57.0,34.5,array['tver']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-TY','RU','Tuva',51.6,94.0,array['tuva','tuva republic']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-TYU','RU','Tiumen',57.3,68.5,array['tiumen','tyumen']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-UD','RU','Udmúrtia',57.3,52.8,array['udmurt','udmurt republic','udmurtia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-ULY','RU','Ulianovsk',53.9,47.4,array['ul yanovsk','ulianovsk','ulyanovsk']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-VGG','RU','Volgogrado',49.5,44.4,array['volgograd','volgogrado']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-VLA','RU','Vladimir',55.9,40.6,array['vladimir']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-VLG','RU','Vologda',59.6,40.9,array['vologda']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-VOR','RU','Voronej',50.8,40.5,array['voronej','voronezh']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-YAN','RU','Iamália',65.4,75.2,array['iamalia','yamal nenets','yamalo nenets autonomous okrug']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-YAR','RU','Iaroslavl',57.7,39.3,array['iaroslavl','yaroslavl']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-YEV','RU','Judaico',48.6,132.8,array['jewish','judaico','yevrey']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('RU-ZAB','RU','Krai de Zabaykalsky',52.2,116.6,array['chita','krai de zabaykalsky','zabaykalsky krai']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('UA-40','RU','Sebastopol',44.5,33.6,array['sebastopol','sevastopol']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('UA-43','RU','República Autónoma da Crimeia',45.3,34.3,array['autonomous republic of crimea','crimea','republica autonoma da crimeia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-AK','US','Alasca',65.4,-151.6,array['alasca','alaska']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-AL','US','Alabama',32.9,-86.7,array['alabama']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-AR','US','Arkansas',34.8,-92.1,array['arkansas']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-AZ','US','Arizona',34.3,-111.9,array['arizona']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-CA','US','Califórnia',36.7,-119.6,array['california']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-CO','US','Colorado',39.0,-105.5,array['colorado']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-CT','US','Connecticut',41.6,-72.8,array['connecticut']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-DC','US','Distrito de Colúmbia',38.9,-77.0,array['district of columbia','distrito de columbia','washington']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-DE','US','Delaware',38.9,-75.4,array['delaware']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-FL','US','Flórida',28.2,-81.6,array['florida']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-GA','US','Geórgia',32.9,-83.4,array['georgia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-HI','US','Havaí',21.5,-158.0,array['havai','hawaii']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-IA','US','Iowa',42.0,-93.4,array['iowa']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-ID','US','Idaho',43.8,-114.1,array['idaho']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-IL','US','Illinois',39.9,-89.2,array['illinois']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-IN','US','Indiana',39.9,-86.1,array['indiana']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-KS','US','Kansas',38.5,-98.3,array['kansas']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-KY','US','Kentucky',37.4,-85.6,array['kentucky']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-LA','US','Luisiana',30.5,-92.0,array['louisiana','luisiana']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-MA','US','Massachusetts',42.4,-72.0,array['massachusetts']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-MD','US','Maryland',39.4,-77.0,array['maryland']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-ME','US','Maine',45.1,-69.2,array['maine']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-MI','US','Michigan',43.4,-84.9,array['michigan']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-MN','US','Minnesota',46.1,-93.4,array['minnesota']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-MO','US','Missouri',38.5,-92.4,array['missouri']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-MS','US','Mississippi',32.9,-89.7,array['mississippi']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-MT','US','Montana',47.0,-110.0,array['montana']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-NC','US','Carolina do Norte',35.6,-78.9,array['carolina do norte','north carolina']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-ND','US','Dakota do Norte',47.5,-100.3,array['dakota do norte','north dakota']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-NE','US','Nebraska',41.5,-99.7,array['nebraska']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-NH','US','Nova Hampshire',43.6,-71.6,array['new hampshire','nova hampshire']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-NJ','US','Nova Jersey',40.0,-74.5,array['new jersey','nova jersey','nova jersia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-NM','US','Novo México',34.5,-106.0,array['new mexico','novo mexico']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-NV','US','Nevada',39.4,-117.0,array['nevada']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-NY','US','Nova York',43.2,-75.3,array['new york','nova iorque','nova york']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-OH','US','Ohio',40.1,-82.7,array['ohio']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-OK','US','Oklahoma',35.5,-97.1,array['oklahoma']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-OR','US','Oregon',43.8,-120.4,array['oregon']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-PA','US','Pensilvânia',40.9,-77.6,array['pennsylvania','pensilvania']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-RI','US','Rhode Island',41.6,-71.5,array['rhode island']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-SC','US','Carolina do Sul',33.9,-80.6,array['carolina do sul','south carolina']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-SD','US','Dakota do Sul',44.5,-100.3,array['dakota do sul','south dakota']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-TN','US','Tennessee',35.8,-86.3,array['tennessee']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-TX','US','Texas',31.1,-98.8,array['texas']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-UT','US','Utah',39.5,-111.5,array['utah']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-VA','US','Virgínia',37.7,-78.2,array['virginia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-VT','US','Vermont',44.1,-72.7,array['vermont']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-WA','US','Washington',47.5,-120.4,array['washington']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-WI','US','Wisconsin',44.4,-89.6,array['wisconsin']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-WV','US','Virgínia Ocidental',38.6,-80.7,array['virginia ocidental','west virginia']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('US-WY','US','Wyoming',43.0,-107.6,array['wyoming']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ZA-EC','ZA','Cabo Oriental',-32.1,26.6,array['cabo oriental','eastern cape']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ZA-FS','ZA','Estado Livre',-28.6,26.5,array['estado livre','free state']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ZA-GT','ZA','Gauteng',-26.2,28.2,array['gauteng']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ZA-LP','ZA','Limpopo',-23.6,29.1,array['limpopo']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ZA-MP','ZA','Mpumalanga',-26.0,30.1,array['mpumalanga']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ZA-NC','ZA','Cabo Setentrional',-29.7,21.0,array['cabo setentrional','northern cape']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ZA-NL','ZA','KwaZulu-Natal',-28.7,30.8,array['kwazulu natal']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ZA-NW','ZA','Noroeste',-26.4,25.7,array['noroeste','north west']::text[],'Natural Earth 1:50m admin-1 (domínio público)'),
('ZA-WC','ZA','Cabo Ocidental',-33.5,21.0,array['cabo ocidental','western cape']::text[],'Natural Earth 1:50m admin-1 (domínio público)')
on conflict (code) do nothing;

create or replace function atlas_sync.normalize(value text)
returns text language sql immutable strict security invoker
set search_path = pg_catalog
as $$
 select trim(regexp_replace(translate(lower(value),
   'áàãâäåéèêëíìîïóòõôöúùûüçñýÿšžłđřěč','aaaaaaeeeeiiiiooooouuuucnyyszldrec'), '[^a-z0-9]+', ' ', 'g'))
$$;

create or replace function atlas_sync.tokens(value text)
returns table(token text) language sql stable security invoker
set search_path = pg_catalog
as $$
 with raw as (
   select part from regexp_split_to_table(coalesce(value,''),'[,;/|:—–\r\n]+') as part
 ), pieces as (
   select atlas_sync.normalize(part) as token from raw
   union
   select atlas_sync.normalize(sub) as token
   from raw cross join lateral regexp_split_to_table(lower(part),'[[:space:]]+(e|and)[[:space:]]+') as sub
 )
 select token from pieces where length(token)>0
$$;

create or replace function atlas_sync.resolve_places(source_local text)
returns table(country_code text,country_name text,region_name text,display_place text,lat numeric,lon numeric,precision_name text,geo_source text)
language sql stable security invoker
set search_path = pg_catalog
as $$
 with t as (select array_agg(token) as tokens from atlas_sync.tokens(source_local)),
 matched as (
   select c.* from atlas_sync.countries c cross join t where c.aliases && coalesce(t.tokens,array[]::text[])
 ), country_count as (select count(*) as n from matched),
 regions_found as (
   select m.code as ccode,r.code as rcode,r.name,r.latitude,r.longitude,r.geo_source,
     count(*) over(partition by m.code) as n
   from matched m
   join atlas_sync.regions r on r.country_code=m.code
   cross join t where r.aliases && coalesce(t.tokens,array[]::text[])
 )
 select m.code,m.name,
   case when r.n=1 then r.name else null end,
   case when r.n=1 then r.name else m.name end,
   case when r.n=1 then r.latitude else m.latitude end,
   case when r.n=1 then r.longitude else m.longitude end,
   case when r.n=1 then 'region' else 'country' end,
   case when r.n=1 then r.geo_source else 'Natural Earth 1:50m admin-0 (domínio público)' end
 from matched m
 cross join country_count cc
 left join regions_found r on r.ccode=m.code and r.n=1
 where cc.n between 1 and 4
 order by m.code
$$;

create or replace function atlas_sync.event_year(value text)
returns integer language sql immutable security invoker
set search_path = pg_catalog
as $$ select substring(coalesce(value,'') from '(?<![0-9])(?:1[0-9]{3}|20[0-9]{2}|2100)(?![0-9])')::integer $$;

create or replace function atlas_sync.sync_published()
returns jsonb language plpgsql security invoker
set search_path = pg_catalog
as $$
declare
  r record; p record; v_year integer; v_count integer;
  inserted integer := 0; integrated integer := 0; pending integer := 0; failed integer := 0; changed integer := 0;
  affected integer; v_fingerprint text; v_state text; v_detail text;
begin
  -- Evita corrida entre a execução programada e uma execução administrativa.
  if not pg_try_advisory_xact_lock(768421905) then
    return jsonb_build_object('status','busy');
  end if;
  -- Se o conteúdo original de uma integração automática mudou, sinalize para revisão,
  -- sem sobrescrever uma curadoria manual existente. A exibição de rascunhos continua
  -- bloqueada pela view pública e suas políticas.
  with sources as (
    select 'dossie'::text as source_type,id,local,ano as year_text,categoria from public."Casos"
    where status_publicacao='publicado' and (published_at is null or published_at<=now())
    union all
    select 'garimpo'::text,id,local,data_caso,categoria from public.casos_diarios
    where status_publicacao='publicado' and (publicado_em is null or publicado_em<=now())
  ), flagged as (
  update atlas_sync.status s set state='changed',detail='Metadados geográficos alterados após integração; revisar curadoria.',checked_at=now()
  from sources c where s.source_type=c.source_type and s.source_id=c.id and s.state='integrated'
  and s.fingerprint<>md5(coalesce(c.local,'')||'|'||coalesce(c.year_text,'')||'|'||coalesce(c.categoria,''))
  returning s.source_type,s.source_id
  )
  update public.case_atlas_locations l
  set is_active=false,reviewed=false,reviewed_at=null,updated_at=now()
  from flagged f
  where ((f.source_type='dossie' and l.dossier_id=f.source_id) or (f.source_type='garimpo' and l.daily_id=f.source_id))
  and l.place_key like 'auto-%' and l.review_note like 'Validação geográfica automática do metadado editorial.%'
  and l.updated_at=l.created_at;
  get diagnostics changed = row_count;

  for r in
    with source as (
      select 'dossie'::text as tipo,id,local,ano as year_text,categoria
      from public."Casos" where status_publicacao='publicado' and (published_at is null or published_at<=now())
      union all
      select 'garimpo'::text,id,local,data_caso,categoria
      from public.casos_diarios where status_publicacao='publicado' and (publicado_em is null or publicado_em<=now())
    )
    select s.* from source s
    where coalesce(s.categoria,'') not ilike 'pericia%' and coalesce(s.categoria,'') not ilike 'perícia%'
    and not exists(
      select 1 from public.case_atlas_locations l
      where (s.tipo='dossie' and l.dossier_id=s.id) or (s.tipo='garimpo' and l.daily_id=s.id)
    )
    order by s.tipo,s.id
  loop
    v_fingerprint=md5(coalesce(r.local,'')||'|'||coalesce(r.year_text,'')||'|'||coalesce(r.categoria,''));
    begin
      v_year=atlas_sync.event_year(r.year_text);
      select count(*) into v_count from atlas_sync.resolve_places(r.local);
      if v_year is null then
        v_state='pending_year';v_detail='Ano editorial ausente ou não reconhecido.';pending=pending+1;
      elsif v_count=0 then
        v_state='pending_geo';v_detail='País explícito não reconhecido ou localização ambígua; requer curadoria.';pending=pending+1;
      else
        for p in select * from atlas_sync.resolve_places(r.local) loop
          insert into public.case_atlas_locations
            (dossier_id,daily_id,place_key,country,state_region,city,neighborhood,latitude,longitude,event_year,
             location_precision,reviewed,is_active,review_reference,review_note,reviewed_at,updated_at)
          values
            (case when r.tipo='dossie' then r.id end,case when r.tipo='garimpo' then r.id end,
             'auto-'||lower(p.country_code),p.country_name,p.region_name,p.display_place,null,p.lat,p.lon,v_year,
             p.precision_name,true,true,
             'Metadado editorial publicado (local e ano) — '||p.geo_source,
             'Validação geográfica automática do metadado editorial. Referência nacional/regional aproximada, não cena ou endereço; não equivale a revisão humana individual dos fatos.',
             now(),now())
          on conflict do nothing;
          get diagnostics affected = row_count;
          inserted=inserted+affected;
        end loop;
        integrated=integrated+1;v_state='integrated';v_detail='Associações nacionais/regionais integradas.';
      end if;
      insert into atlas_sync.status(source_type,source_id,fingerprint,state,detail,checked_at)
      values(r.tipo,r.id,v_fingerprint,v_state,v_detail,now())
      on conflict(source_type,source_id) do update
      set fingerprint=excluded.fingerprint,state=excluded.state,detail=excluded.detail,checked_at=excluded.checked_at;
    exception when others then
      failed=failed+1;
      insert into atlas_sync.status(source_type,source_id,fingerprint,state,detail,checked_at)
      values(r.tipo,r.id,v_fingerprint,'error','Falha técnica: '||sqlstate,now())
      on conflict(source_type,source_id) do update set fingerprint=excluded.fingerprint,state=excluded.state,detail=excluded.detail,checked_at=excluded.checked_at;
    end;
  end loop;
  return jsonb_build_object('status','ok','integrated_cases',integrated,'inserted_locations',inserted,'pending',pending,'errors',failed,'changed',changed);
end
$$;

revoke all on all functions in schema atlas_sync from public, anon, authenticated;
revoke all on all tables in schema atlas_sync from public, anon, authenticated;
