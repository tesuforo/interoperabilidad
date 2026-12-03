# IHCE V2.5 — Base funcional V2.3 + pruebas de paciente V2.4

- Se recupera la implementación de `professionalTest()` de V2.3, que el usuario reportó exitosa con HTTP 200. Se mantiene el mismo `Parameters.identifier` (type/value), POST y ruta Practitioner.
- HTTP 200 significa que el servidor atendió la solicitud; revisar `data` FHIR para determinar si se encontró el profesional.
- Se conservan las funciones de paciente exacto y similar de V2.4; no se incluyen datos de pacientes reales ni se inventan registros de prueba.
- Se conserva la clasificación del error ASP.NET 500.30, con texto válido para cualquier operación (Practitioner, Patient o Composition).
- Puerto por defecto 4002. Ejecutar `node server.js` o `npm run dev` desde esta carpeta.
- Las credenciales deben ingresarse por interfaz o archivo `.env` local; el ZIP no incluye secretos.

## Validación local
Se verificó sintaxis de JavaScript con `node --check` y estructura del paquete. Las respuestas del servidor remoto no se pueden garantizar desde este entorno.
