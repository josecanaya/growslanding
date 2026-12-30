# Roles y permisos por obra (propuesta)

Nada de esto está programado. Necesita tablas nuevas y tu visto bueno.

## Hoy

Cada organización tiene dueño, líder invitado y contratistas. El dueño y el líder ven y editan **todas** las obras de la organización. No hay permisos por obra.

## Propuesta

| Qué puede hacer | Dueño | Administración | Jefe de obra | Contratista |
|---|---|---|---|---|
| Ver la obra | Todas | Las asignadas | Las asignadas | Sus trabajos |
| Editar plan y documentos | Sí | No | Sí | No |
| Pedir y comparar precios | Sí | Sí | Sí | Solo cotiza |
| Adjudicar | Sí | Sí | No | No |
| Certificar | Sí | No | Sí | No |
| Ver presupuesto total y pagos | Sí | Sí | A decidir | No |
| Invitar y cambiar roles | Sí | No | No | No |

El líder actual seguiría igual hasta que le asignes un rol.

## SQL sugerido

```sql
create table public.obra_miembros (
  obra_id uuid not null references public.obras(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  rol text not null check (rol in ('administracion', 'jefe_obra')),
  asignado_por uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (obra_id, user_id)
);
create index obra_miembros_user_idx on public.obra_miembros(user_id);

create table public.obra_miembros_historial (
  id uuid primary key default gen_random_uuid(),
  obra_id uuid not null references public.obras(id) on delete cascade,
  user_id uuid not null,
  accion text not null check (accion in ('asignar', 'cambiar', 'quitar')),
  rol text,
  actor_id uuid not null,
  created_at timestamptz not null default now()
);

alter table public.obra_miembros enable row level security;
alter table public.obra_miembros_historial enable row level security;
revoke all on public.obra_miembros, public.obra_miembros_historial from anon, authenticated;
grant select, insert, update, delete on public.obra_miembros to service_role;
grant select, insert on public.obra_miembros_historial to service_role;
```

Los permisos se comprueban en el servidor, en `apps/web/lib/obra-access.ts`. La pantalla solo oculta lo que no corresponde.

## Qué tenés que decidir

1. ¿El jefe de obra ve los montos?
2. ¿Administración puede adjudicar sola o hay un tope?
3. ¿Quien certifica puede ser la misma persona que adjudicó?
4. ¿El líder actual pasa a ser jefe de obra o queda como segundo dueño?
