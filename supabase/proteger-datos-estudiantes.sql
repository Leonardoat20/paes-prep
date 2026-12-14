-- ============================================================================
-- PAES Prep · Proteger los datos de los estudiantes en Supabase
-- ----------------------------------------------------------------------------
-- Cómo usarlo:
--   1. Cambia ESCRIBE_AQUI_TU_CLAVE (sección 1, más abajo) por la contraseña que
--      quieras para el Panel Admin (mínimo 8 caracteres).
--   2. Pega todo este archivo en Supabase > SQL Editor > New query y presiona Run.
--   3. Se puede volver a ejecutar sin problema (por ejemplo, para cambiar la clave).
--
-- Qué hace:
--   · La tabla `scores` deja de poder leerse con la clave pública de la app.
--     La app sigue pudiendo GUARDAR puntajes, pero no leer la tabla completa.
--   · El ranking se lee desde la vista `ranking_publico`, que entrega solo el
--     top 50 de cada asignatura y solo las columnas que muestra la pantalla.
--   · El Panel Admin lee todos los puntajes con la función `puntajes_admin`,
--     que exige la contraseña. La contraseña se guarda cifrada en Supabase y ya
--     no viaja dentro del JavaScript de la app.
--   · La tabla `preguntas` queda de solo lectura para la app (solo preguntas
--     activas). Tú la sigues editando igual desde el panel de Supabase.
--   · No borra datos ni tablas.
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- 1. Contraseña del Panel Admin (va primero: si falta, no se cambia nada) -----
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create table if not exists privado.config_admin (
  id int primary key default 1 check (id = 1),
  clave_hash text not null
);
revoke all on table privado.config_admin from public, anon, authenticated;

do $$
declare
  v_clave text := 'ESCRIBE_AQUI_TU_CLAVE';   -- <-- cámbiala antes de ejecutar
begin
  -- (no cambies esta línea; tu clave va solo en la línea de arriba)
  if v_clave = 'ESCRIBE_AQUI' || '_TU_CLAVE' or char_length(v_clave) < 8 then
    raise exception 'Escribe tu contraseña en la línea v_clave (mínimo 8 caracteres) y vuelve a ejecutar. No se aplicó ningún cambio.';
  end if;
  insert into privado.config_admin (id, clave_hash)
  values (1, extensions.crypt(v_clave, extensions.gen_salt('bf')))
  on conflict (id) do update set clave_hash = excluded.clave_hash;
end $$;

-- 2. Tabla de puntajes: se puede insertar, no leer ---------------------------
alter table public.scores enable row level security;

do $$
declare p record;
begin
  for p in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'scores' loop
    execute format('drop policy %I on public.scores', p.policyname);
  end loop;
end $$;

revoke all on table public.scores from anon, authenticated;
grant insert (nombre, colegio, asignatura, puntaje_paes, nota, correctas, total, porcentaje, fecha)
  on table public.scores to anon, authenticated;

create policy "la app puede enviar puntajes" on public.scores
  for insert to anon, authenticated
  with check (
    char_length(coalesce(nombre, '')) between 1 and 100
    and char_length(coalesce(colegio, '')) <= 150
    and asignatura in ('matematica_m1', 'matematica_m2', 'lectora', 'ciencias', 'historia')
    and puntaje_paes between 100 and 1000
    and total > 0
    and correctas between 0 and total
  );

-- 3. Ranking público: top 50 por asignatura, solo columnas visibles ----------
-- La vista se ejecuta con los permisos de su dueño (sin security_invoker), por
-- eso puede leer `scores` aunque la app ya no pueda.
drop view if exists public.ranking_publico;
create view public.ranking_publico as
select nombre, colegio, asignatura, puntaje_paes, nota, correctas, total, porcentaje, fecha
from (
  select s.*,
         row_number() over (partition by s.asignatura order by s.puntaje_paes desc) as posicion
  from public.scores s
) t
where posicion <= 50;

revoke all on table public.ranking_publico from anon, authenticated;
grant select on table public.ranking_publico to anon, authenticated;

-- 4. Panel Admin: todos los puntajes, solo con contraseña --------------------
create or replace function public.puntajes_admin(p_clave text)
returns setof public.scores
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_clave is null or not exists (
    select 1 from privado.config_admin c
    where c.clave_hash = extensions.crypt(p_clave, c.clave_hash)
  ) then
    perform pg_sleep(1);  -- frena a quien intente adivinar la clave
    raise exception 'clave incorrecta' using errcode = '28P01';
  end if;
  return query select * from public.scores;
end;
$$;

revoke all on function public.puntajes_admin(text) from public;
grant execute on function public.puntajes_admin(text) to anon, authenticated;

-- 5. Banco de preguntas: solo lectura de preguntas activas -------------------
do $$
declare p record;
begin
  if to_regclass('public.preguntas') is null then
    return;
  end if;
  execute 'alter table public.preguntas enable row level security';
  for p in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'preguntas' loop
    execute format('drop policy %I on public.preguntas', p.policyname);
  end loop;
  execute 'revoke all on table public.preguntas from anon, authenticated';
  execute 'grant select on table public.preguntas to anon, authenticated';
  execute 'create policy "la app lee preguntas activas" on public.preguntas
             for select to anon, authenticated using (activa = true)';
end $$;

-- 6. Avisar a la API de Supabase que hay vista y función nuevas --------------
notify pgrst, 'reload schema';
