# Arquitectura de sincronización offline-first

`easycare-mobile` está diseñada bajo un enfoque **offline-first**: todas las pantallas leen y escriben contra la base de datos local SQLite gestionada con **WatermelonDB**, y un coordinador global sincroniza los cambios de forma incremental con el backend (`easycare-backend`).

## 1. Fuente de verdad local y escrituras seguras

- **SQLite / WatermelonDB** es la fuente de verdad de la interfaz en todos los módulos (rutinas, tareas diarias, medicación/eMAR, bitácora clínica, constantes vitales, visitas, despensa, turnos y fichajes).
- Los repositorios canalizan las modificaciones mediante `writeLocal`, que bloquea nuevas escrituras durante el cierre de sesión o un estado de reautenticación para evitar fugas o corrupción entre cuentas.
- Las tareas derivadas de rutinas recurrentes utilizan identificadores deterministas (`uuidv5("<routineId>:<yyyy-MM-dd>")`), evitando duplicados cuando varios dispositivos operan sin conexión.

## 2. Coordinación de sincronización e indicador de estado

- **`SyncProvider` y `SyncManager`** escuchan el estado de la red (`@react-native-community/netinfo`), el ciclo de vida de la aplicación (`AppState`) y las mutaciones locales, garantizando un único ciclo de sincronización activo a la vez.
- **Disparadores automáticos:**
  - Al iniciar o restaurar sesión.
  - Al guardar cambios locales (con agrupación *debounce* de `500 ms`).
  - Al recuperar conectividad o volver a primer plano.
  - Comprobación periódica del servidor cada `30 s`.
- **Reintentos y *backoff*:** los errores transitorios aplican esperas progresivas (`5 / 10 / 20 / 40 / 60 s`). Los errores de validación, permisos o conflictos persistentes detienen el bucle automático hasta que se corrigen o el usuario solicita un reintento manual.
- **Indicador visual (`SyncStatusBadge`):** distingue entre conectividad del dispositivo y disponibilidad real del backend. Solo muestra estado *En línea* tras un ciclo `pull/push` confirmado con `0` registros pendientes (incluidos *tombstones* de borrados locales).

## 3. Protocolo `pull` / `push` y resolución de conflictos

- El cliente se comunica con el backend mediante `POST /api/sync/pull` y `POST /api/sync/push` usando el envoltorio estándar `ApiResponse`.
- El servidor genera las marcas de modificación en **UTC** y valida permisos por círculo de cuidado y rol en cada lote:
  - Los cambios de medicación, pautas y rutinas requieren rol de coordinador propietario.
  - Los registros clínicos, tomas y tareas requieren pertenencia activa al círculo del adulto mayor.
- **Conflictos (`409 Conflict`):** si un registro cambió en el servidor después de `lastPulledAt`, el backend revierte el lote y devuelve `data.conflicts` (`{ table, id, deleted }`). El cliente ejecuta un nuevo `pull` (incorporando también los *tombstones* remotos) y reintenta automáticamente una vez. Un borrado remoto prevalece y no se recrea localmente.
- **Protección de borrados locales:** antes de aplicar un `pull`, el adaptador protege los registros pendientes de borrado local para evitar que reaparezcan antes de confirmarse en el servidor.
- **Campos de recurrencia:** las rutinas sincronizan `recurrence` (`DAILY`, `WEEKLY`, `MONTHLY`, `CUSTOM`), `specific_dates`, `week_days`, `month_day`, `is_end_of_month`, `start_date` y `end_date`. Los campos que dejan de aplicar al cambiar la recurrencia se envían explícitamente como `null`.

## 4. Cierre de sesión y privacidad entre cuentas

- **Cierre voluntario:** bloquea escrituras, desmonta las vistas activas e intenta enviar cambios pendientes:
  - Sin pendientes: limpia SQLite, cursores de sincronización, metadatos de propietario y tokens en `expo-secure-store`.
  - Con pendientes: permite cancelar para seguir trabajando o confirmar el descarte explícito antes de borrar los datos locales.
- **Sesión caducada (`401`):** detiene el envío, retira credenciales y bloquea el acceso manteniendo la base local oculta. Solo la cuenta propietaria puede reautenticarse y recuperar sus cambios pendientes sin pérdida; cambiar a otra cuenta exige confirmar el descarte.
