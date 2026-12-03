# Base técnica usada

Esta V2 toma como referencia las operaciones de la colección Postman de prestadores entregada en los materiales del proyecto.

Operaciones principales incluidas:

- POST /Practitioner/$consultar-profesional-salud
- POST /Patient/$consultar-paciente-exacto
- POST /Patient/$consultar-paciente-similar
- POST /Composition/$consultar-rda-paciente
- POST /Composition/$consultar-rda-encuentros-clinicos
- GET /Composition/{id}/$document
- POST /Composition/$enviar-rda-paciente
- POST /Composition/$enviar-rda-hospitalizacion
- POST /Composition/$enviar-rda-urgencias
- POST /Composition/$enviar-rda-consulta
- POST /Immunization/$consultar-inmunizacion
- POST /Organization/$consultar-organizacion
- POST /Organization/$consultar-eapb
- POST /MedicationDispense/$consultar-dispensacion-paciente
- Terminologías CodeSystem y DocumentReference.

Los headers FHIR se envían desde el backend Node.js. Ocp-Apim-Subscription-Key es opcional en la interfaz porque las credenciales entregadas para Medellín lo reportan sin valor, aunque la colección Postman de referencia incluye ese header.
