# IHCE V2 · Centro de Diagnóstico

Aplicación local en Node.js para probar autenticación OAuth2 e interoperabilidad IHCE/RDA con HL7 FHIR R4.

## Ejecutar en Windows

1. Instala Node.js 18 o superior.
2. Descomprime la carpeta.
3. Haz doble clic en `start-windows.bat`.
4. Se abrirá el navegador en `http://localhost:4002`.

También puedes abrir una terminal dentro de la carpeta y ejecutar:

```bash
npm start
```

## Qué prueba

- Obtención de token OAuth2 (Client Credentials).
- Conectividad con el API Gateway IHCE.
- `Practitioner/$consultar-profesional-salud` para validación de profesional.
- Consulta exacta/similar de paciente.
- Consulta de RDA por paciente.
- Operaciones de envío/consulta tomadas de la colección Postman de prestadores incluida en los materiales de trabajo.
- Visualización de HTTP, tiempo de respuesta, OperationOutcome y JSON completo.

## Seguridad

- El proyecto NO incluye Client Secret real.
- El token se guarda solo en memoria del proceso Node y no se devuelve al navegador.
- El Client Secret enviado desde la pantalla se usa para obtener el token y no se conserva en el historial.
- El historial no contiene token, Client Secret ni Subscription Key.
- Producción bloquea operaciones de escritura hasta que se marque una confirmación explícita.

## Opcional: .env

Copia `.env.example` como `.env` y completa los valores si prefieres no pegarlos en la pantalla.

## Importante

La validación del profesional se realiza mediante la operación IHCE para Practitioner. Esta aplicación no hace login directo en RETHUS; IHCE es quien ejecuta la validación según sus servicios y permisos disponibles.

## Diagnóstico de errores V2.1
Cada prueba muestra ahora un diagnóstico humano con cuatro niveles: qué pasó, causa probable, qué revisar y detalle técnico. La app diferencia errores locales de configuración, OAuth2/Microsoft Entra ID, APIM/autorización, HTTP, FHIR/OperationOutcome y fallas de red/DNS/TLS.

Las credenciales nuevas de Medellín incluyen una `Ocp-Apim-Subscription-Key` por ambiente. Por seguridad no se incluye ninguna llave ni Client Secret dentro del ZIP. Pégala en la pantalla Conexión o configúrala en `.env` como `IHCE_SUBSCRIPTION_KEY`.

Puerto por defecto: `4001`.


## V2.3 - Respuesta de error para soporte
- Diagnóstico específico de AADSTS7000215.
- Genera una respuesta lista para copiar y enviar a soporte.
- No incluye Client Secret ni Ocp-Apim-Subscription-Key en el texto generado.
- Mantiene el detalle técnico JSON para trazabilidad.
