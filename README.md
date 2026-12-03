# IHCE — interoperabilidad HL7 FHIR R4 (v4.1.0)

Consola local Node.js (puerto 4002) para pruebas de interoperabilidad IHCE con el **Sandbox** de MinSalud. Incluye autenticación OAuth2, operaciones de paciente y profesional, preparación y envío de RDA Paciente y RDA Consulta Externa, diagnóstico y monitor de conectividad.

## Estado validado en Sandbox (2 dic 2026)

- Envío RDA Paciente: respuesta HTTP 200.
- Envío RDA Consulta Externa: respuesta HTTP 200, `Bundle` tipo `transaction-response`.
- **No implica certificación de contenido clínico ni aprobación para producción**.

## Ejecutar

1. Instalar Node.js compatible con `--use-system-ca`.
2. Copiar `.env.example` a `.env`, y **completar los valores privados directamente en tu equipo**.
3. Ejecutar `start-windows.bat` en Windows o `npm start` en una terminal.
4. Abrir `http://localhost:4002`, seleccionar Sandbox, obtener token y utilizar únicamente datos de prueba autorizados.

## Seguridad

- Este repositorio no contiene `.env`, secretos, llaves de suscripción ni tokens.
- No pegar credenciales reales en issues, pull requests, logs ni commits.
- La copia privada entregada para pruebas debe permanecer **fuera de GitHub**.
- El repositorio es público; antes de cualquier publicación adicional verificar protección de datos personales y secretos.
- Los valores de Tenant, Scope, Client ID, Client Secret y Subscription Key se leen de la configuración local.
- Producción no ha sido probada ni validada.
- No realizar reintentos automáticos de POST cuando una respuesta agota su tiempo: puede haber sido procesada.

## Operaciones

La herramienta incluye soporte de pruebas y generación de JSON FHIR. El monitor de disponibilidad proporciona indicios de conectividad, no una confirmación oficial de caída general del Ministerio. Las advertencias locales sobre referencias y las reglas clínicas siguen en revisión.

Archivo original del proyecto: `server.js`, `public/`, scripts de inicio y colecciones de pruebas de ejemplo.
