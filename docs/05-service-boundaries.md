# Service Boundaries

The prototype preserves logical modules and external interfaces:

| Boundary | Responsibility |
|---|---|
| API Gateway | Routing, CORS, security headers and Swagger |
| Identity | Login, users, roles and sessions |
| Patient | Registration and patient data |
| Provider | Clinics and professionals |
| Clinical | Consultations and prescriptions |
| Medical Record | Upload, versions and retrieval |
| Consent | OTP and authoritative consent policy |
| Notification | SMS delivery abstraction |
| ABDM | Demo and sandbox adapters |
| Audit | Consent and clinical audit history |
| AI Summary | Server-side summary fallback |

Status: the core boundary is an implemented modular monolith; independent deployment is the production roadmap.
