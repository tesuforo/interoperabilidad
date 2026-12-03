# IHCE 3.6
- MPI-004: validación local CC paciente (4–11 dígitos, no cero inicial), bloquea envío del laboratorio incluso experimental.
- Importación en memoria de consulta exacta Patient y Practitioner, solo coincidencia inequívoca de identificador y confirmación humana. No certifica autorización. No importa diagnósticos ni genera datos clínicos.
- Sincronización de IDs y referencias conocidas, preserva estilo original; advertencias FHIR siguen pendientes.
- NIT candidato Medellín 901862344, confirmar RUT y formato. REPS 0500124424. Producción bloqueada.
- Historial incluye códigos y mensajes remotos; tratar exportación como confidencial.
- Pruebas: sintaxis Node e integridad ZIP; no prueba navegador ni Sandbox.
