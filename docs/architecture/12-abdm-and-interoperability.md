# ABDM and Interoperability

## Current implementation

`GET /abdm/status` returns `demoAdapter: "enabled"` and `sandboxAdapter: "not_connected"` with a reason that credentials/onboarding are not configured. No ABHA authentication, Health Information Exchange Gateway callback, Consent Manager integration, HIP/HIU protocol, FHIR resource, terminology service, or external ABDM client was found.

`Patient.abhaId` in Prisma is a schema field only. The runtime seed sets `abha: null`; this is not ABHA linkage. The repository has no production or sandbox ABDM integration.

## Conceptual ecosystem mapping (proposed)

| Concept | Potential SehatLink responsibility | Status |
|---|---|---|
| ABHA | Patient-controlled identity reference | Schema placeholder only |
| HIP | Provider that holds clinical information | No registered HIP adapter |
| HIU | Provider requesting information for care | Local doctor demo only |
| Health Information Exchange | Route consented records between participants | No HIE protocol |
| ABDM Consent Manager | Official consent lifecycle and artifacts | Not connected; local request model is separate |
| FHIR | Interoperable clinical resource representation | No FHIR package/resource schema |

The local SehatLink consent request is a demo application workflow. It must not be described as official ABDM consent or as a substitute for Consent Manager flows.

## Proposed integration sequence

Before any integration: complete ABDM onboarding and sandbox conformance, establish authenticated callbacks and certificate/key management, map local record categories to a reviewed FHIR profile, define consent artifacts and purpose codes, validate participant identities, implement replay protection, and pass interoperability testing. This is future work, not an available feature.

## Mapping risks

Patient identity reconciliation, terminology mapping, provenance, resource versioning, purpose limitation, attachment formats, consent status synchronization, and correction propagation require explicit design. No mapping or compatibility claim is made from the current code.
