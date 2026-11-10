# Pendientes en el backend para la sincronización de rutinas y tareas

Lista de cambios en `easycare-backend` que quedan **fuera** del alcance actual (solo se han
modificado las entidades `Routine`, `DailyTask` y el enum `RoutineRecurrence`). Hay que
hacerlos cuando se implemente la sincronización push/pull; mientras tanto el móvil
funciona solo contra WatermelonDB.

Contexto: `src/domain/recurrence.ts` (móvil) define el formato de cada campo, y
`src/database/repositories/` cómo se crean, editan y borran rutinas y tareas.

## Campos nuevos (mismos nombres en móvil y backend)

| Tabla | Columna | Móvil (Watermelon) | Backend (JPA) | Formato |
|---|---|---|---|---|
| `routines` | `recurrence` | string | enum `RoutineRecurrence` | `DAILY`, `CUSTOM`, `WEEKLY`, `MONTHLY` |
| `routines` | `specific_dates` | string? | `String` (TEXT) | `"2026-10-24,2026-11-02"`, ordenado, solo CUSTOM |
| `routines` | `week_days` | string? | `String` | `"1,3,5"`, ISO 1 = lunes … 7 = domingo, solo WEEKLY |
| `routines` | `month_day` | number? | `Integer` | 1-31, solo MONTHLY y sin fin de mes |
| `routines` | `is_end_of_month` | boolean? | `Boolean` | solo MONTHLY; `true` ⇒ `month_day` null |
| `routines` | `start_date` | string? | `LocalDate` | `yyyy-MM-dd`; DAILY/WEEKLY/MONTHLY |
| `routines` | `end_date` | string? | `LocalDate` | `yyyy-MM-dd`; null = indefinida |
| `daily_tasks` | `title` | string? | `String` | copia del título de la rutina |

Los campos que no aplican a la recurrencia se guardan **null** en el móvil.

## 1. El upsert del push debe copiar también los nulos

En `SyncService.upsertRoutine` y `upsertDailyTask`:

- Asignar **siempre** los campos nuevos, también cuando llegan a `null`. Al cambiar la
  recurrencia, el móvil vacía los campos que ya no aplican; si el backend ignora los
  nulos, se quedarían valores viejos (p. ej. `week_days` en una rutina que ahora es
  MONTHLY).
- Revisar el patrón `if (record.get(x) != null) setX(...)` que ya existe para otros
  campos (`frequency_hours`, `value_primary`…): con él nunca se puede vaciar un valor.
- Conversiones: `start_date`/`end_date` con `SyncTimestamps.parseDate`, `month_day` como
  `Number → Integer`, `is_end_of_month` como `Boolean` (aceptar también `0`/`1`), y el
  resto como `String`.

## 2. El pull y `toWatermelonRecord` deben incluir los campos nuevos

- Añadir las columnas nuevas a las consultas nativas de `fetchRows` (`routines` y
  `daily_tasks`) y a `columnsFor`.
- En `toWatermelonRecord`: `specific_dates`, `week_days`, `month_day`, `is_end_of_month`,
  `start_date` y `end_date` (fechas con `toIsoDate`) para `routines`, y `title` para
  `daily_tasks`.
- Sin esto, el dispositivo del cuidador recibe rutinas sin datos de recurrencia. El móvil
  aplica entonces los valores por defecto de las rutinas antiguas (inicio = fecha de
  creación, WEEKLY = día de la semana de creación, CUSTOM = fecha de creación), que
  pueden no coincidir con lo que configuró el coordinador.

## 3. Restricción de unicidad por rutina y fecha

- Añadir un índice único parcial en `daily_tasks (routine_id, scheduled_date) WHERE
  deleted_at IS NULL AND routine_id IS NOT NULL`.
- Los IDs de las tareas generadas en el móvil son deterministas
  (`uuidv5("<routineId>:<yyyy-MM-dd>")`), así que dos dispositivos crean el mismo
  registro. Pero una tarea creada por otra vía (REST, otro generador) puede tener otro ID
  para la misma rutina y fecha: decidir qué hacer en el push en ese caso (descartar el
  duplicado o fusionarlo), en vez de dejar que la excepción revierta todo el lote.
- El móvil ya comprueba duplicados por ID y por `routine_id + scheduled_date` antes de
  crear una tarea, incluidas las tareas marcadas como borradas.

## 4. Registros actualizados que ya están borrados en el servidor

- `@SQLRestriction("deleted_at IS NULL")` hace que `entityManager.find` no vea las filas
  borradas. Si el móvil envía un `updated` (o `created`) de un registro ya borrado en el
  servidor, `upsert*` lo trata como nuevo y hace `persist` con el mismo id, lo que
  provoca una violación de clave primaria y revierte todo el push.
- Buscar con una consulta nativa que incluya las filas borradas y decidir la política:
  por ejemplo, que el borrado gane (ignorar la actualización y devolver el registro como
  `deleted` en el siguiente pull).

## 5. Migración de los datos antiguos en PostgreSQL

El móvil rellena estos datos con SQL directo en su migración de esquema v1 → v2, que no
marca los registros como cambiados, así que **no viajan en el push**. El backend necesita
su propia migración equivalente:

```sql
-- Rutinas antiguas: empiezan el día de su creación y no tienen fin.
UPDATE routines SET start_date = created_at::date
WHERE start_date IS NULL AND recurrence <> 'CUSTOM';

-- WEEKLY antiguas sin días: el día de la semana de su creación (ISO 1 = lunes).
UPDATE routines SET week_days = EXTRACT(ISODOW FROM created_at)::int::text
WHERE recurrence = 'WEEKLY' AND (week_days IS NULL OR week_days = '');

-- CUSTOM antiguas sin fechas: la fecha de su creación.
UPDATE routines SET specific_dates = to_char(created_at, 'YYYY-MM-DD')
WHERE recurrence = 'CUSTOM' AND (specific_dates IS NULL OR specific_dates = '');

-- Tareas antiguas: copia del título de su rutina.
UPDATE daily_tasks t SET title = r.title
FROM routines r
WHERE r.id = t.routine_id AND t.title IS NULL;
```

(`created_at` del backend es `timestamp` sin zona; comprobar que la fecha resultante es
la local esperada.)

## 6. Sync que sigue activo en el login

No se ha tocado: el login y el arranque con sesión siguen lanzando `syncDatabase()`
(pull + push). Mientras no se adapte el backend, hay que tener en cuenta:

- Las rutinas creadas en el móvil se enviarán en el push, y el `SyncService` actual
  ignora los campos nuevos.
- Si una rutina pertenece a una persona mayor que no existe en el backend (por ejemplo,
  la persona mayor sembrada a mano para pruebas), el push falla por clave foránea y
  revierte todo el lote en cada login. Los datos locales no se pierden.
- La persona mayor y la asignación sembradas a mano se guardan como `synced` y no se
  envían nunca.

## Verificación de enums (móvil ↔ backend)

| Valor | Móvil | Backend | Estado |
|---|---|---|---|
| `recurrence` | `'DAILY' \| 'CUSTOM' \| 'WEEKLY' \| 'MONTHLY'` (`src/domain/recurrence.ts`) | `RoutineRecurrence { DAILY, WEEKLY, CUSTOM, MONTHLY }` | Coinciden, en mayúsculas |
| `status` de `daily_tasks` | `'PENDING' \| 'COMPLETED' \| 'SKIPPED'` | `TaskStatus { PENDING, COMPLETED, SKIPPED }` | Coinciden, en mayúsculas |
| `status` de `caregiver_assignments` | el móvil filtra por `'ACTIVE'` | `AssignmentStatus { ACTIVE, INACTIVE }` | Coinciden |

Discrepancias encontradas:

- La especificación de la funcionalidad escribía la recurrencia en minúsculas
  (`daily`, `custom`…). El backend usa `RoutineRecurrence.valueOf(...)`, que distingue
  mayúsculas, así que el móvil guarda **mayúsculas**. No hay que convertir nada.
- En el móvil `recurrence` es un string sin restricción en SQLite. Si llegara un valor
  desconocido, el móvil lo trata como `DAILY`, pero el push del backend lanzaría
  `IllegalArgumentException`.
