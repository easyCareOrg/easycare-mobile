# UT 852: estado offline/online y sincronización

## Base e integración

Implementado sobre `main` de mobile (`3e4833d`) y backend (`0a06beb`), conservando las
pantallas, esquema v3, UUID y reglas de recurrencia existentes. El respaldo previo
`d7cb52af79d74236e4194f0aea1e09ab787ecd93` permanece en el stash sin aplicarlo completo.

SQLite/WatermelonDB continúa siendo la fuente de verdad de las pantallas. Los
repositorios usan `writeLocal`, que rechaza nuevas escrituras durante el cierre o
la reautenticación, incluidas operaciones que esperaban turno desde otra sesión.

## Indicador y automatismos

`SyncProvider` escucha la red, el estado de la app y los cambios de las tablas.
`SyncManager` mantiene un estado compartido y un único envío en curso. `SyncStatusBadge`
muestra una pastilla en la cabecera de ambos roles; en Bitácora va junto al título,
conservando su cabecera de marca y usuario. Los formularios usan la variante compacta.
La pastilla mide al menos 32 dp y su área táctil al menos 44 dp. En pantallas estrechas
o con texto ampliado se muestran el icono y el contador, con la descripción accesible completa.

Verde «En línea» exige un éxito confirmado y cero pendientes. Los pendientes se
muestran en ámbar; sin red o sin servidor se usa la nube tachada en rojo. Al pulsar
se abre un panel con conexión, sincronización, pendientes, último éxito y error.
Abrirlo no inicia peticiones. «Reintentar» usa la función existente y se deshabilita
durante un envío. Cerrar el panel conserva el formulario y su borrador.

- Contador de registros creados, modificados y borrados pendientes, incluidos los
  tombstones que no aparecen en las consultas normales.
- Se sincroniza al entrar/restaurar sesión, guardar (agrupación de 500 ms), recuperar
  red y volver a primer plano; también se comprueba el servidor cada 30 segundos.
- Los fallos transitorios esperan 5/10/20/40/60 segundos. La comprobación periódica
  respeta esa espera. Validación, permisos y conflictos repetidos requieren corregir
  los datos o un reintento explícito; no se repiten continuamente.
- La conectividad del dispositivo es una señal; se comprueba el backend configurado
  para distinguir una red local sin Internet de un servidor inaccesible.
- No se presenta «Sincronizado» antes de completar un pull/push y comprobar que no
  quedan pendientes. Una escritura durante un envío provoca una pasada posterior.
- `runSync` y `runSyncSafe` conservan sus interfaces y usan el coordinador global.

Al suspender la app se dejan de iniciar trabajos. No se promete sincronizar con la
aplicación cerrada o detenida por el sistema operativo.

## Cierre de sesión y privacidad

El cierre voluntario bloquea escrituras y desmonta las pantallas antes de cualquier
reset. Tras un intento acotado de envío:

- Sin pendientes: detener/esperar los procesos activos y borrar SQLite, sus cursores,
  metadatos de propietario y credenciales.
- Con pendientes: ofrecer cancelar y seguir trabajando, o descartar y cerrar sesión.
  El mensaje avisa de que el descarte no se puede recuperar.
- Un error de almacenamiento conserva los datos y bloquea el acceso; no se presupone
  que están enviados ni se resetea una base cuyo estado no se puede comprobar.

Un 401 detiene el envío, retira credenciales y muestra el login. La base se conserva
oculta, con un bloqueo persistido. Solo su propietario puede recuperarla sin borrarla.
Cambiar de cuenta con pendientes requiere confirmar su descarte.

Las bases antiguas sin propietario verificable no se atribuyen automáticamente al
usuario guardado. Si tienen pendientes, se ofrece conservarlos sin entrar o borrarlos
con confirmación. Una base antigua sin pendientes se reinicia antes de cargar una cuenta.

Bitácora filtra por los mayores accesibles al usuario. Para registrar una entrada se
elige su destinatario; se vuelve a comprobar el acceso dentro de la escritura. No se
utilizan el primer mayor de toda la base ni identificadores ficticios como alternativa.

## Contrato de backend

Se mantienen `POST /api/sync/pull`, `POST /api/sync/push` y el envoltorio `ApiResponse`.
El servicio transporta los campos de recurrencia y el título histórico de las tareas.
Un null explícito vacía el campo; un campo nuevo omitido por clientes antiguos se conserva.

El servidor valida el lote completo y las relaciones contra el usuario autenticado.
El canal no permite modificar usuarios, roles, mayores o asignaciones. Las escrituras
de medicación, pautas y rutinas requieren ser el coordinador propietario. Los registros
clínicos y tareas requieren acceso al mayor; no se permite falsificar su autor ni
vincular registros de otras familias.

El servidor genera sus marcas de modificación en UTC; los timestamps del móvil no
deciden si aceptar cambios. Un cambio posterior a `lastPulledAt` revierte el lote con
409 y `data.conflicts`, una lista de `{ table, id, deleted }` de registros autorizados.
El móvil realiza un único reintento inmediato tras un nuevo pull. Los tombstones del
409 se incorporan a ese pull, aunque sean anteriores al cursor. Un borrado remoto gana
y no se recrea una fila borrada.

La protección de borrados locales que ya tenía `main` se mantiene en
`dropCreatedPendingDelete`, consultando los tombstones con la API del adaptador.
Las eliminaciones JPA también actualizan `updated_at` para aparecer en el pull incremental.
El adaptador móvil aplica el pull en el modo upsert soportado por WatermelonDB, después
de proteger los borrados locales. Así el eco de una creación propia ya confirmada no
genera un diagnóstico falso de duplicado; el formato de los endpoints se conserva.

`SyncBackfill` se ejecuta después del esquema y el seeder. Completa los campos antiguos
vacíos sin sobrescribir reglas configuradas y actualiza sus marcas de modificación.
Una marca transaccional en `sync_data_migrations` impide repetir la reparación: los
campos vaciados expresamente con null después del despliegue siguen vacíos tras reiniciar.
La fecha de los datos antiguos usa UTC por defecto; `easycare.sync.legacy-zone` permite
configurar la zona histórica antes de la primera ejecución. No cambia el esquema de WatermelonDB.

La actualización de main incorpora eMAR (UT 842). Se conservan sus pantallas, IDs
deterministas, registro inmutable y reglas de dosis. Su repositorio añade el mismo
bloqueo de escritura de sesión y su modal muestra el indicador compartido. No se
restaura el hook useAutoSync retirado por el equipo; la UT usa el coordinador global.

## Verificación

### Estado comprobado el 28/10/2026

- Mobile: 31 pruebas (25 de sincronización/sesión y 6 de presentación), TypeScript y ESLint de los archivos modificados superados;
  los 13 grupos de comprobaciones de recurrencia también pasan.
- Backend: Spotless y Maven verify superados con 36 pruebas contra PostgreSQL 17
  aislado. Una prueba adicional verifica que un segundo pull sin cambios devuelve
  listas vacías, sin desplazar las marcas UTC al ejecutar en Windows.
- Android temporal con la cuenta sintética de cuidador: login y sincronización,
  eMAR, guardado de una toma sin red, contador de un pendiente, logout cancelado,
  reinicio de la app conservando el pendiente y envío automático al recuperar red.
  PostgreSQL pasa de cero a un registro para esa toma, sin duplicados. Este recorrido
  usó el móvil 2f5c0af y el backend f6f81ec; la normalización posterior del eco del
  servidor en f09823c está cubierta por la prueba de protocolo nueva.
- Sigue pendiente completar el recorrido de ambos roles en dos dispositivos,
  todas las pantallas y los escenarios de sesión caducada y descarte confirmado
  sobre el runtime nativo. La segunda instancia Android no pudo arrancar por
  falta de memoria disponible en el host. Las pruebas automáticas de sesión pasan,
  pero no sustituyen ese recorrido.
- Ajuste visual compacto comprobado en Android para las cinco pestañas de ambos
  roles, formularios de rutina, medicamento, pauta, toma, constante e incidencia,
  selector de entrada y calendario. El detalle conserva un borrador sin guardar;
  se ha revisado sin red y a 320 dp con texto al 140 %. Esta revisión de presentación
  no completa la validación funcional pendiente de la UT.
- La implementación funcional anterior está publicada solo en
  feature/sincronizacion-offline-online en ambos repositorios. El ajuste visual
  compacto queda local, sin commit ni publicación. No se ha abierto ni fusionado
  una PR ni enviado cambios a main.

- Mobile: `npm test`, `npm run typecheck`, ESLint sobre los archivos modificados y
  `node scripts/check-recurrence.mjs`.
- Backend: Java 21, `mvnw spotless:check verify`, con PostgreSQL real en una base de
  pruebas separada de desarrollo. La batería incluye campos, null, clientes anteriores,
  conflictos, atomicidad, permisos, relaciones, borrados, concurrencia y backfill.
- Compilar de nuevo la app nativa por la incorporación de NetInfo. Las pruebas de
  protocolo usan el sincronizador real de WatermelonDB y simulan solo el transporte.
- La validación funcional requiere dos instancias Android/iOS y el backend: guardar
  sin red, reiniciar, reconectar, comprobar el otro dispositivo, probar ambos roles,
  recorrer las pestañas y verificar logout cancelado/confirmado y reautenticación.

El índice parcial adicional propuesto en `sync-pendientes-backend.md` para operaciones
externas que creen tareas con UUID distintos no forma parte de esta UT. Se conservan
los IDs deterministas del móvil y la unicidad por UUID; no se eliminan duplicados históricos.
