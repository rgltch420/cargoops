



# Arquitectura propuesta para el BOT Operativo de Logintec

No debemos comenzar por los scrapers ni por los cron. Primero hay que construir un **núcleo operativo confiable** y después conectar cada naviera, Bitrix, correo y WhatsApp mediante módulos independientes.

La decisión principal sería esta:

> **Monolito modular orientado a eventos, con procesos de trabajo separados.**

No recomiendo microservicios inicialmente porque consumirían tiempo en infraestructura, autenticación y comunicación interna. Podemos tener una sola base de código, pero desplegada en tres procesos independientes:

1. **API principal:** usuarios, Bitrix, configuración y panel operativo.
2. **Workers:** tracking, TRM, conciliación y notificaciones.
3. **Browser Workers:** scrapers de navieras y WhatsApp Web.

Esto permite escalar cada proceso sin tener que reescribir la aplicación.

---

## 1. Arquitectura general

```text
                    ┌──────────────────────────┐
                    │       Bitrix24 CRM       │
                    │ Negocios, clientes, datos│
                    └─────────────┬────────────┘
                                  │ REST + webhooks + OAuth
                                  ▼
┌────────────────────────────────────────────────────────────────┐
│                    API OPERATIVA LOGINTEC                       │
│                                                                │
│  Autenticación │ Usuarios │ Operaciones │ Configuración        │
│  Auditoría     │ Reglas   │ Aprobaciones│ Panel de control     │
└───────────────────────────────┬────────────────────────────────┘
                                │ trabajos y eventos
                                ▼
                    ┌────────────────────────┐
                    │      Redis / BullMQ    │
                    │ Colas, reintentos, jobs│
                    └───────────┬────────────┘
                                │
           ┌────────────────────┼─────────────────────┐
           ▼                    ▼                     ▼
┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐
│ APIs de navieras │  │ Scrapers navieras│  │ Worker de TRM    │
│ Maersk           │  │ Playwright       │  │ Fuente oficial   │
│ Hapag-Lloyd      │  │ Otras líneas     │  │ Validación       │
│ MSC              │  │ Evidencias       │  │ Bitrix           │
└────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘
         └─────────────────────┼──────────────────────┘
                               ▼
              ┌───────────────────────────────────┐
              │ Normalizador de eventos           │
              │ Conciliador Bitrix vs. tracking   │
              │ Motor de reglas y discrepancias   │
              └────────────────┬──────────────────┘
                               ▼
           ┌───────────────────┼────────────────────┐
           ▼                   ▼                    ▼
     Actualizar Bitrix    Correo desde Bitrix   WhatsApp
     + comentario         + trazabilidad         API/bridge

                    ┌──────────────────────────┐
                    │ PostgreSQL + evidencias │
                    │ Históricos y auditoría  │
                    └──────────────────────────┘
```

---

# 2. Principios fundamentales

## Bitrix continúa siendo el sistema principal

Bitrix será la fuente oficial de:

- Negocios y su ID.
- Cliente, proveedor y responsables.
- DO, booking, BL y contenedores.
- Fechas operativas.
- Estado y etapa de la operación.
- Correos y actividades comerciales.

La base de datos del BOT no reemplazará Bitrix. Guardará:

- Históricos de tracking.
- Respuestas originales de las APIs.
- Capturas de los scrapers.
- Cambios detectados.
- Notificaciones enviadas.
- Errores y reintentos.
- Usuario que ordenó o aprobó cada acción.

Así evitamos convertir Bitrix en una base de telemetría o en una cola de procesos.

---

## Un adaptador independiente por cada naviera

Todos los proveedores deben responderle al sistema en un formato común:

```text
CarrierAdapter
 ├── MaerskApiAdapter
 ├── HapagApiAdapter
 ├── MscApiAdapter
 ├── CmaCgmScraperAdapter
 ├── CoscoScraperAdapter
 ├── OneScraperAdapter
 └── EvergreenScraperAdapter
```

Maersk ofrece tracking mediante API REST; Hapag-Lloyd dispone de Track & Trace basado en el estándar DCSA, y MSC también publica una API DCSA de Track & Trace. Esto permite que internamente utilicemos un modelo similar a DCSA para normalizar la información de todas las líneas. citeturn544325search0turn109024search2turn109024search8turn544325search2turn109024search16

El núcleo del BOT no debe saber cómo funciona la página de CMA CGM o la API de Hapag. Solo debe recibir un resultado normalizado.

Ejemplo conceptual:

```text
Tipo de evento: TRANSPORT_DEPARTURE
Fecha: 2026-08-05 14:00 UTC
Es evento real: Sí
Buque: CMA CGM VOLTAIRE
Viaje: 0DVJRS1MA
Puerto: Gemlik
Contenedor: ABCU1234567
Fuente: HAPAG_API
Confianza: ALTA
```

---

# 3. Cómo determinará que una carga realmente zarpó

El BOT **no debe concluir que zarpó solamente porque pasó la fecha programada**.

La jerarquía correcta sería:

1. Evento real de la API: `Vessel departed`, `Transport departed` o equivalente.
2. Evento `Loaded on vessel`, acompañado por salida confirmada.
3. Estado oficial del portal de la naviera.
4. Información del scraper con evidencia.
5. Fecha programada vencida, únicamente como alerta pendiente de confirmación.

Por ejemplo:

```text
Bitrix ETD: 4 de agosto
Tracking ETD actualizado: 6 de agosto
Evento real de salida: todavía no existe
```

Acción del BOT:

- Actualizar la salida estimada al 6 de agosto.
- No marcar la carga como zarpada.
- Registrar la diferencia.
- Informar que la salida fue reprogramada.
- Volver a verificar posteriormente.

Cuando aparezca un evento real:

```text
Salida real confirmada: 6 de agosto, 21:30
```

Entonces sí:

- Actualiza la fecha real de zarpe.
- Cambia el estado operativo correspondiente.
- Deja comentario en Bitrix.
- Envía correo y/o WhatsApp al cliente.

---

# 4. Motor de conciliación

El módulo más importante no será el scraper, sino el **motor de conciliación**.

Este comparará:

```text
Última información conocida en Bitrix
                  vs.
Última información oficial de la naviera
```

Debe analizar como mínimo:

- ETD estimada.
- Fecha real de salida.
- ETA estimada.
- Fecha real de llegada.
- Puerto de origen y destino.
- Transbordos.
- Buque y viaje.
- Booking.
- BL.
- Número de contenedor.
- Estado del contenedor.
- Eventos de carga y descarga.
- Cancelación o rollover.
- Cambio de unidad.
- Cambio de ruta.

Cada diferencia generará una `discrepancy`, por ejemplo:

```text
Campo: ETD
Valor anterior: 2026-08-04
Valor nuevo: 2026-08-06
Fuente: MAERSK_API
Nivel de confianza: ALTO
Acción: ACTUALIZACIÓN AUTOMÁTICA
Notificar cliente: SÍ
```

---

# 5. Qué puede cambiar automáticamente

Para evitar que un scraper defectuoso dañe la información de una operación, dividiría los campos en tres niveles.

## Cambios automáticos

Cuando la fuente sea una API oficial o un scraper de alta confianza:

- ETD.
- ETA.
- Fecha real de salida.
- Fecha real de llegada.
- Estado operativo.
- Buque.
- Viaje.
- Puerto de transbordo.
- Última ubicación.

## Cambios automáticos con doble validación

- Cambio de contenedor.
- Adición o eliminación de unidades.
- Cambio de booking.
- Cambio de ruta completa.
- Cambio de naviera.

Para estos casos, el BOT debe confirmar el dato en dos consultas consecutivas o mediante dos eventos relacionados antes de modificar Bitrix.

## Cambios que requieren aprobación

- Cliente o compañía.
- Consignatario.
- Agente.
- BL definitivo.
- Valores comerciales.
- Moneda del negocio.
- Cierre o cancelación de la operación.
- Información aduanera sensible.

El panel mostrará:

```text
Cambio propuesto
[ Aprobar ] [ Rechazar ] [ Revisar fuente ]
```

---

# 6. Programación automática

El tracking se ejecutará con zona horaria `America/Bogota` los:

- Lunes.
- Miércoles.
- Viernes.
- Domingos.

Pero no será un solo proceso gigantesco. El programador generará un trabajo por operación:

```text
tracking:deal:1171
tracking:deal:1172
tracking:deal:1173
```

Esto permite:

- Reintentar únicamente la operación que falló.
- Evitar que una naviera caída detenga a las demás.
- Procesar varias cargas simultáneamente.
- Controlar límites de las APIs.
- Consultar manualmente una operación sin esperar al próximo ciclo.

También deberá existir el botón:

> **Actualizar tracking ahora**

---

# 7. Actualización de la TRM: punto crítico

En la captura, USD aparece marcado como:

- Moneda de referencia.
- Moneda de facturación predeterminada.
- Tasa `1 USD = 1 USD`.

Antes de automatizar la TRM debemos verificar con la API:

```text
crm.currency.base.get
crm.currency.get
```

Esto es crítico porque Bitrix calcula cada moneda en relación con la moneda base. Su método `crm.currency.update` permite cambiar el valor mediante `AMOUNT`, pero Bitrix advierte que modificar la moneda base exige recalcular las demás monedas. citeturn825808search0turn825808search2turn825808search7

Hay dos escenarios:

### Escenario correcto para una empresa que contabiliza en COP

```text
Moneda base: COP
1 USD = TRM en COP
USD.AMOUNT = 4.XXX,XX
```

### Escenario que aparentemente muestra la captura

```text
Moneda base: USD
1 USD = 1 USD
```

En este segundo escenario **no se puede reemplazar el valor de USD por la TRM**, porque dañaría la relación matemática de las monedas. Habría que:

- Revisar cómo están creados actualmente los negocios.
- Determinar si la base debería migrarse a COP.
- Evaluar el impacto histórico.
- O actualizar COP con la relación inversa, sin modificar USD.

Esto debe resolverse en una prueba controlada antes de habilitar la actualización automática.

## Fuente de la TRM

Usaría una fuente oficial estructurada, no un scraper visual de la página. La Superintendencia Financiera calcula y certifica la TRM, y existe un conjunto histórico oficial publicado en Datos Abiertos Colombia. El valor puede validarse adicionalmente contra la página de la DIAN. citeturn109024search7turn109024search12turn109024search3

La actualización de TRM debe ser un proceso diario independiente del tracking:

```text
Consultar valor oficial
        ↓
Validar fecha de vigencia
        ↓
Comparar con Bitrix
        ↓
Registrar valor anterior y nuevo
        ↓
Actualizar solamente si cambió
        ↓
Generar auditoría
```

---

# 8. Identificación de cada usuario de Bitrix

Este es otro punto crítico.

El webhook actual pertenece al administrador. Un webhook de Bitrix ejecuta las acciones con los permisos del usuario propietario. Por tanto, si todos utilizan el mismo webhook administrativo, Bitrix verá al administrador y el BOT no podrá determinar qué empleado inició manualmente una acción. citeturn544325search4turn109024search20

La solución correcta es:

## Para acciones automáticas

Crear un usuario exclusivo:

> **BOT OPERATIVO LOGINTEC**

Todas las tareas programadas serán ejecutadas por este usuario.

## Para acciones humanas

Construir la aplicación como una app embebida dentro de Bitrix utilizando OAuth.

Cuando Hamlet, Natalia, Roberto o cualquier empleado abra el BOT:

1. Bitrix entrega el token del usuario actual.
2. El BOT consulta `user.current`.
3. Obtiene el ID real del usuario.
4. Lo relaciona con la tabla interna `user_mappings`.
5. Ejecuta la acción con ese usuario.
6. Registra quién la solicitó y quién la aprobó.

Bitrix dispone de `user.current` para identificar al usuario correspondiente a la autorización utilizada. citeturn109024search0turn109024search6

Ejemplo de auditoría:

```text
Evento: Cambio de ETD
Negocio: 1171
Anterior: 14/04/2026
Nuevo: 16/04/2026
Solicitado por: Hamlet Barios
Usuario Bitrix: 42
Ejecutado por: BOT OPERATIVO
Fuente: HAPAG_API
Fecha: 02/08/2026 10:42
Resultado: EXITOSO
```

## Comentario en Bitrix

Cada modificación generará un comentario en la línea de tiempo:

```text
BOT OPERATIVO LOGINTEC

Se detectó un cambio en el tracking oficial.

ETD anterior: 14/04/2026
ETD actualizada: 16/04/2026
Naviera: Hapag-Lloyd
Fuente: API oficial
Ejecutado automáticamente.
Código de auditoría: AUD-20260802-001284
```

Bitrix permite agregar comentarios a la línea de tiempo y registra un `AUTHOR_ID`; este campo queda asociado al autor de la actividad. citeturn197417search0turn197417search3turn197417search6

---

# 9. Correo electrónico

Los correos para clientes deben salir desde Bitrix, vinculados al negocio, no desde una cuenta SMTP genérica del BOT.

Flujo:

```text
Cambio confirmado
       ↓
Generar mensaje
       ↓
Crear actividad de correo en el negocio
       ↓
Enviar desde el buzón del responsable
       ↓
Guardar actividad y resultado en Bitrix
```

El asunto puede conservar exactamente el título del negocio:

> BK #247261646 EXPO FCL 1*20'ST PAITA - GEMLIK ID #1171 DO#RIAL7832-26

Bitrix documenta el envío de correos asociados al CRM mediante actividades y permite indicar al empleado responsable. citeturn197417search24

Sin embargo, internamente no debemos relacionar conversaciones únicamente por el asunto. La correlación debe utilizar:

- ID del negocio.
- ID de la actividad de correo.
- Booking.
- BL.
- DO.
- Message ID o identificador de conversación, cuando esté disponible.

Esto evita confundir correos de proveedores y clientes que contienen el mismo ID.

---

# 10. WhatsApp

No integraría la lógica operativa directamente dentro del scraper de WhatsApp.

Debe existir un adaptador:

```text
WhatsAppProvider
 ├── MetaCloudApiProvider
 └── WhatsAppWebBridge
```

## Canal recomendado

Para mensajes individuales a clientes, la opción principal debe ser la API oficial de WhatsApp Business, que trabaja mediante webhooks para mensajes y estados de entrega. citeturn109024search19

## Grupos actuales de WhatsApp

Si necesitamos continuar escribiendo en grupos existentes y esa funcionalidad no está disponible para la configuración oficial que tengan, utilizamos temporalmente un `WhatsAppWebBridge` con:

- Playwright.
- Perfil persistente.
- Sesión cifrada.
- Identificador del grupo asociado al negocio.
- Captura de evidencia.
- Confirmación de mensaje enviado.
- Alerta cuando la sesión se cierre.
- Reintentos controlados.
- Opción de envío manual.

Ejemplo:

```text
Deal 1171
WhatsApp chat ID: grupo-operacion-rial7832
Tipo: CLIENTE
Participantes autorizados: [...]
Último mensaje enviado: [...]
```

WhatsApp Web scraping no debe ser el corazón del sistema. Debe ser un canal reemplazable porque cualquier cambio visual o cierre de sesión podría afectarlo.

---

# 11. Estructura de datos

Las tablas principales serían:

```text
users
user_mappings
operations
operation_contacts
shipment_references
equipment
tracking_events
tracking_snapshots
tracking_discrepancies
proposed_changes
notifications
notification_recipients
integration_credentials
integration_health
scraper_evidence
audit_events
job_executions
```

Cada evento de tracking debe conservar dos versiones:

1. **Raw:** respuesta original de API o scraper.
2. **Normalizada:** evento común que entiende el BOT.

Nunca se debe sobrescribir el histórico. Así podremos demostrar:

- Qué dijo la naviera.
- Cuándo lo dijo.
- Qué cambió el BOT.
- Qué se informó al cliente.
- Quién lo aprobó.

---

# 12. Tecnología recomendada

Teniendo en cuenta que ya han trabajado con Node.js:

### Aplicación

- **TypeScript**
- **NestJS**
- **Next.js** para el panel y app embebida en Bitrix
- **PostgreSQL**
- **Prisma**
- **Redis + BullMQ**
- **Playwright**
- **Docker**

### Infraestructura

- AWS ECS/Fargate para API y workers.
- RDS PostgreSQL.
- ElastiCache Redis.
- S3 para evidencias.
- Secrets Manager para credenciales.
- CloudWatch para logs y alarmas.
- EventBridge para programación.
- GitHub Actions para pruebas y despliegue.

Todo puede desarrollarse inicialmente con Docker Compose y posteriormente desplegar los mismos contenedores en AWS.

---

# 13. Cómo se probará con el negocio 1171

La operación mostrada será el caso piloto, pero inicialmente en modo `DRY RUN`.

En este modo el BOT:

- Lee Bitrix.
- Consulta la naviera.
- Detecta diferencias.
- Genera el informe.
- Propone los cambios.
- No modifica ningún campo.
- No envía mensajes al cliente.

Debemos probar estos escenarios:

1. No existe ningún cambio.
2. Cambió la ETD.
3. La carga realmente zarpó.
4. Cambió el contenedor.
5. El scraper falló o no pudo iniciar sesión.
6. El tracking devolvió información incompleta.
7. Bitrix no permitió modificar el campo.
8. El correo se envió, pero WhatsApp falló.
9. El mismo proceso se ejecutó dos veces.

Cuando todos sean correctos, habilitamos progresivamente:

```text
DRY RUN
   ↓
Escritura en Bitrix con aprobación
   ↓
Actualizaciones automáticas de bajo riesgo
   ↓
Notificaciones automáticas
```

---

# 14. Orden de desarrollo

## Fase 0 — Levantamiento

- Campos reales y códigos internos de Bitrix.
- Etapas activas de cada pipeline.
- Moneda base real.
- Usuarios e IDs.
- Credenciales de APIs.
- Buzones conectados.
- Relación de grupos de WhatsApp.
- Definición de campos automáticos y campos sujetos a aprobación.

## Fase 1 — Corte vertical funcional

Implementar solamente:

- Negocio 1171.
- Lectura de Bitrix.
- Una API de naviera.
- Normalización.
- Comparación.
- Auditoría.
- Modo `DRY RUN`.
- Panel de cambios propuestos.

## Fase 2 — Núcleo operativo

- Maersk.
- Hapag-Lloyd.
- MSC.
- Actualizaciones controladas.
- Comentarios en Bitrix.
- TRM.
- Correo.

## Fase 3 — Canales y scrapers

- Scrapers de otras navieras.
- WhatsApp.
- Evidencias.
- Monitoreo de sesiones.
- Alertas de fallos.

## Fase 4 — Endurecimiento

- Pruebas automatizadas.
- Roles y permisos.
- Métricas.
- Backups.
- Alarmas.
- Recuperación ante fallos.
- Despliegue productivo.

---

# Decisión final recomendada

La aplicación debe quedar como:

> **Una plataforma operativa modular, con Bitrix como sistema de negocio, PostgreSQL como memoria técnica, adaptadores independientes por naviera, ejecución asíncrona mediante colas, conciliación automática, auditoría completa y comunicaciones desacopladas.**

No es honesto prometer que los scrapers nunca fallarán. Lo que sí podemos garantizar arquitectónicamente es:

- Ningún fallo silencioso.
- Ningún cambio sin fuente.
- Ningún dato sobrescrito sin histórico.
- Ningún mensaje sin trazabilidad.
- Ninguna acción manual sin identificar al usuario.
- Ningún cambio crítico sin validación o aprobación.

