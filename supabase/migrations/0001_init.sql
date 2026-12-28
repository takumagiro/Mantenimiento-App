-- Esquema base: usuarios/roles, equipos, ítems del checklist e inspecciones.
-- Los módulos de combustible, agua y matriz de horas se agregan en migraciones posteriores.

create type rol_usuario as enum ('supervisor', 'tecnico');

-- Un perfil por usuario de Supabase Auth (rol y estado activo).
create table perfiles (
  id uuid primary key references auth.users on delete cascade,
  nombre text not null,
  rol rol_usuario not null default 'tecnico',
  activo boolean not null default true
);

create function nuevo_perfil() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into perfiles (id, nombre) values (new.id, coalesce(new.raw_user_meta_data->>'nombre', new.email));
  return new;
end $$;
create trigger al_crear_usuario after insert on auth.users for each row execute function nuevo_perfil();

create function es_supervisor() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and rol = 'supervisor' and activo)
$$;
create function es_activo() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and activo)
$$;

create table equipos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  ubicacion text not null,
  marca text, modelo text, serial text unique, kva numeric,
  funcion text,                       -- principal / respaldo
  activo boolean not null default true
);

-- Formato del checklist (tomado del "Registro de parámetros de los equipos").
-- lleva_valor: el ítem pide una lectura (voltios, °C, Hz...). criticidad se usa para destacar fallas.
create table checklist_items (
  id int primary key,
  texto text not null,
  lleva_estado boolean not null default true,
  lleva_valor boolean not null default false,
  unidad text,
  criticidad text not null default 'media' check (criticidad in ('baja','media','alta'))
);

-- Respuestas: { "<item_id>": { "estado": "ok|arreglado|pendiente", "valor": "...", "obs": "..." } }
create table inspecciones (
  id uuid primary key,                -- generado en el dispositivo: evita duplicados al reintentar
  equipo_id uuid not null references equipos,
  usuario_id uuid not null default auth.uid() references perfiles,
  nombre_usuario text not null,
  fecha_hora_registro timestamptz not null,
  horas_servicio numeric,
  respuestas jsonb not null,
  observaciones text,
  sincronizado_en timestamptz not null default now()
);

alter table perfiles enable row level security;
alter table equipos enable row level security;
alter table checklist_items enable row level security;
alter table inspecciones enable row level security;

create policy perfiles_ver on perfiles for select using (id = auth.uid() or es_supervisor());
create policy perfiles_admin on perfiles for all using (es_supervisor()) with check (es_supervisor());
create policy equipos_ver on equipos for select using (es_activo());
create policy equipos_admin on equipos for all using (es_supervisor()) with check (es_supervisor());
create policy items_ver on checklist_items for select using (es_activo());
create policy items_admin on checklist_items for all using (es_supervisor()) with check (es_supervisor());
create policy insp_ver on inspecciones for select using (usuario_id = auth.uid() or es_supervisor());
create policy insp_crear on inspecciones for insert with check (usuario_id = auth.uid() and es_activo());
create policy insp_actualizar on inspecciones for update using (usuario_id = auth.uid() and es_activo());

-- Datos iniciales (ajusta ubicaciones/funciones si hace falta).
insert into equipos (nombre, ubicacion, marca, modelo, serial, kva, funcion) values
 ('Generador 300 kVA respaldo', 'Catalda 09 ZB', 'Baifa GE', 'BF-C350D-60', '2511068', 300, 'respaldo'),
 ('Generador 300 kVA principal', 'Catalda 09 ZB', 'Baifa GE', 'BF-C350D-60', '2511072', 300, 'principal'),
 ('Generador 70 kVA principal', 'Administración', 'Baifa GE', 'BF-C350D-60', '2409118', 70, 'principal');

insert into checklist_items (id, texto, lleva_valor, unidad, criticidad) values
 (1,'Verificar el nivel de aceite',false,null,'alta'),
 (2,'Verificar el nivel de refrigerante',false,null,'alta'),
 (3,'Verificar el nivel de combustible',false,null,'alta'),
 (4,'Verificar fugas de líquidos en el equipo',false,null,'alta'),
 (5,'Purga de filtro separador',false,null,'media'),
 (6,'Estado filtro de aire',false,null,'media'),
 (7,'Estado filtro de combustible',false,null,'media'),
 (8,'Inspección panel de control gobernador',false,null,'media'),
 (9,'Verificar estado de mangueras de radiador',false,null,'media'),
 (10,'Verificar estado y tensión de las correas',false,null,'media'),
 (11,'Verificar voltaje y estado de las baterías',true,'V','alta'),
 (12,'Conexiones eléctricas, ajuste y apriete de tablero controlador (Comap)',false,null,'alta'),
 (13,'Estado del cargador de batería',false,null,'media'),
 (14,'Estado de sensores',false,null,'media'),
 (15,'Inspección de tablero de transferencia automática',false,null,'alta'),
 (16,'Estado de cables de fuerza y control, verificación y apriete de tuercas y tornillos',false,null,'media'),
 (17,'Estado ducto de escape',false,null,'media'),
 (18,'Comprobación de voltaje Corpoelec (Vr / Vs / Vt y L1-L2 / L1-L3 / L2-L3)',true,'V','media'),
 (19,'Verificar presión de aceite (equipo encendido)',true,'bar','alta'),
 (20,'Verificar temperatura (equipo encendido)',true,'°C','alta'),
 (21,'Comprobación de voltaje del generador (Vr / Vs / Vt y L1-L2 / L1-L3 / L2-L3)',true,'V','alta'),
 (22,'Comprobación de frecuencia de funcionamiento',true,'Hz','alta');
update checklist_items set lleva_estado = false where id in (18, 21, 22);
