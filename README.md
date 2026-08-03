# Logintec CargoOps

Plataforma operativa para centralizar y automatizar:

- Tracking de embarques.
- Integración con Maersk, Hapag-Lloyd y MSC.
- Scraping controlado de otras navieras.
- Conciliación de eventos con Bitrix24.
- Actualización de ETD, ETA, zarpe, arribo y unidades.
- Consulta y actualización de TRM.
- Notificaciones por correo y WhatsApp.
- Auditoría completa de cambios y usuarios.

## Arquitectura inicial

- API: NestJS.
- Worker: NestJS.
- Base de datos: PostgreSQL.
- Colas: Redis y BullMQ.
- Automatización web: Playwright.
- Panel web: Next.js, en una fase posterior.
- Desarrollo local: Docker Compose.

## Seguridad

No almacenar webhooks, claves privadas, contraseñas, tokens ni sesiones en Git.

Todas las integraciones deben funcionar inicialmente con:

```env
DRY_RUN=true
Estado

Fase 1: construcción del núcleo operativo y prueba controlada con el negocio Bitrix ID 1171.
