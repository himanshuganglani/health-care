# Low-Level Design

## Implemented code organization

| Path | Responsibility | Status |
|---|---|---|
| `app/page.tsx` | Username/password demo login and role navigation | IMPLEMENTED; not OTP UI |
| `app/patient/page.tsx` | Patient timeline, request review, approval/rejection/revoke | IMPLEMENTED; fixed demo identity |
| `app/doctor/page.tsx` | Patient lookup, request, shared records and demo record creation | IMPLEMENTED; several actions use hard-coded provider values |
| `app/clinic/page.tsx` | Minimal patient registration form | IMPLEMENTED; form values and metrics are demo |
| `app/lab/page.tsx` | Text report submission | IMPLEMENTED; no file upload/authentication |
| `server/main.ts` | NestJS controller, in-memory store, bootstrap, Swagger, metrics | Single controller/application |
| `server/privacy.ts` | Pure consent read policy and correction helper | IMPLEMENTED; called by shared-record route |
| `server/patient-search.ts` | Exact ID/full-name matching; returns all exact name matches | IMPLEMENTED_AND_TESTED |
| `prisma/schema.prisma` | Proposed relational model | Not used by runtime |

## API controller and store

`SehatLinkController` holds a private `SehatLinkStore`. Store state uses arrays and `Map`; it is not injected as a durable repository. API routes are in [07 API documentation](07-api-documentation.md).

Authentication is not an HTTP guard or Passport strategy. Some routes look up `x-demo-user-id` using `store.actor()`. Other routes accept caller-supplied identity fields or have no actor check. Browser requests do not validate the token returned by login.

## Consent read sequence

```mermaid
sequenceDiagram
  participant D as Doctor UI
  participant C as Controller.shared
  participant S as In-memory store
  participant P as authorizeRecordRead
  D->>C: GET /shared-records/:consentId + demo user + purpose
  C->>S: Resolve request, actor, patient records
  loop Each patient record
    C->>P: actor, request-as-consent, record, purpose
    P-->>C: allow/deny
  end
  C->>S: Audit denied records; Map.set result
  C-->>D: Authorized records or 403
```

`authorizeRecordRead()` checks actor presence/role, clinic membership flag, active grant, patient, requester, clinic, grant date, purpose, exact record/category scope, and explicit IDs for sensitive categories. In this caller, `membershipActive` and `consentServiceAvailable` are passed as `true`; no external membership or consent service is contacted. A missing `x-purpose` header falls back to the request's stored purpose.

## Correction sequence

`POST /records/:id/correction-request` resolves the actor from the demo header, checks doctor/lab role and `originalAuthorId`, requires a reason, marks the existing record `SUPERSEDED`, appends a new copy with incremented version, and records an in-memory correction and audit row. It does not call `correctClinicalRecord()` in `server/privacy.ts`; that helper has separate unit coverage.

## Validation and error handling

Controller inputs are inline TypeScript shapes. No class-validator DTOs or global validation pipe were found. Most routes throw `HttpException`; frontend handling is inconsistent and many fetches use hard-coded payloads. Catch-and-notify behavior appears in doctor search only. There is no central exception-to-audit pipeline.

## Dependencies and runtime

NestJS/Express, Helmet, Swagger, Prometheus client, `crypto`, and in-memory state are used in API startup. Prisma, Redis, KafkaJS, and MinIO packages are in the manifest but are not instantiated in source. Next.js serves all portals. See [implementation traceability](IMPLEMENTATION-TRACEABILITY.md).
