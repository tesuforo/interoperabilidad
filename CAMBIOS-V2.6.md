# IHCE V2.6 — Profesional, paciente, RDA y red

- Puerto 4002 por defecto; `npm run dev` funciona en Windows.
- Se conserva el cuerpo `Parameters.identifier` de profesional de V2.3 y la implementación de paciente/RDA de V2.5.
- Cliente HTTP nativo: no agrega `Accept-Language` de `fetch`.
- Diagnóstico DNS `ENOTFOUND` / `EAI_AGAIN` y prueba local `GET /api/network-check`.
- Un reintento DNS corto exclusivamente en operaciones de consulta conocidas; **nunca** reintenta envíos RDA.
- Timeout de 15 segundos por llamada remota.
- Se conserva el diagnóstico remoto 500.30 sin atribuirlo incorrectamente a un error de Node.

## Verificación en Windows

```powershell
cd <carpeta del proyecto>
npm run dev
```

Abre http://localhost:4002 y, para DNS, http://localhost:4002/api/network-check.
Si DNS falla, verifica `Resolve-DnsName sandbox.ihcecol.gov.co`. La app no puede corregir un DNS externo no resoluble.

**Seguridad:** no incluir Client Secret ni APIM key en reportes; no se almacenan en el ZIP.
