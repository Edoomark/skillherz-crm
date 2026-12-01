-- Censimento stato prod skillherz-CRM
-- Da lanciare nel Supabase SQL Editor del progetto gpjojdkxunfouypijfki.
-- Puro SELECT: non modifica nulla.

-- 1) Clienti censiti
select
  id,
  nome,
  ruolo_privacy,
  totale_siti,
  creato_il::date as creato
from crm.clienti
order by creato_il;

-- 2) Siti per cliente
select
  s.id,
  c.nome as cliente,
  s.nome as sito,
  s.stato,
  s.dominio_test,
  s.dominio_live,
  s.creato_il::date as creato
from crm.siti s
join crm.clienti c on c.id = s.cliente_id
order by c.nome, s.nome;

-- 3) Moduli per sito con versione attiva e stato chiavi
select
  m.id,
  c.nome as cliente,
  s.nome as sito,
  m.nome as modulo,
  m.stato as modulo_stato,
  m.richiede_maggiore_14 as flusso_minori,
  (
    select v.numero
    from crm.versioni_modulo v
    where v.modulo_id = m.id and v.attiva
    limit 1
  ) as versione_attiva,
  (
    select count(*) from crm.chiavi_modulo k
    where k.modulo_id = m.id and k.ambiente = 'live' and k.stato = 'attiva'
  ) as chiavi_live_attive,
  (
    select count(*) from crm.chiavi_modulo k
    where k.modulo_id = m.id and k.ambiente = 'test' and k.stato = 'attiva'
  ) as chiavi_test_attive
from crm.moduli m
join crm.siti s on s.id = m.sito_id
join crm.clienti c on c.id = s.cliente_id
order by c.nome, s.nome, m.nome;

-- 4) Invii totali per modulo (separati prova vs reale)
select
  c.nome as cliente,
  s.nome as sito,
  m.nome as modulo,
  count(*) filter (where i.prova) as invii_prova,
  count(*) filter (where not i.prova) as invii_reali,
  max(i.creato_il)::date as ultimo_invio
from crm.invii i
join crm.moduli m on m.id = i.modulo_id
join crm.siti s on s.id = m.sito_id
join crm.clienti c on c.id = s.cliente_id
group by c.nome, s.nome, m.nome
order by c.nome, s.nome, m.nome;

-- 5) Candidati a pulizia: moduli/siti/clienti con nome "prova/test/demo"
select 'cliente' as tipo, id, nome
  from crm.clienti
  where lower(nome) ~ '(prova|test|demo|esempio|sample)'
union all
select 'sito', id, nome
  from crm.siti
  where lower(nome) ~ '(prova|test|demo|esempio|sample)'
union all
select 'modulo', id, nome
  from crm.moduli
  where lower(nome) ~ '(prova|test|demo|esempio|sample)'
order by tipo, nome;
