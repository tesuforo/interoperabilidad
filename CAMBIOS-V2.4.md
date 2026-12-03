# IHCE V2.4 — Diagnóstico de profesionales y paciente

- Puerto por defecto 4002; `npm run dev` compatible con Windows.
- Profesional: POST Practitioner/$consultar-profesional-salud con Parameters.identifier (type, value) según Manual de operaciones IHCE V1.4. Este payload ya era igual en V2.1 y V2.3; no hay evidencia de que el HTTP 500.30 se origine en el cuerpo de la petición.
- HTTP 500.30: diagnóstico específico del servidor remoto.
- Paciente exacto: identifier y humanuser; nombre opcional.
- Paciente similar: identifier, name, gender, humanuser; se validan campos obligatorios antes de enviar.
- No se incorporan pacientes ficticios ni credenciales al código.
- Esta versión no garantiza corregir un error 500.30 del servidor IHCE.

## Arranque en PowerShell
`node server.js`
Abrir http://localhost:4002

## Fuente
Manual_de_operaciones_interoperabilidad_IHCE_V_1_4.pdf, operaciones 5, 6 y 11, del archivo INTEROPERABILIDAD RDA(3).zip proporcionado por el usuario.
