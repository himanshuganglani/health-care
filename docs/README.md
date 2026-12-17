# SehatLink Product and Technical Documentation

## Problem and product context

Healthcare information in India is fragmented across hospitals, clinics, diagnostic laboratories, pharmacies, individual providers, paper reports, and disconnected digital systems. Patients may have to carry records or repeat their medical history at each visit. When previous diagnoses, prescriptions, allergies, or investigation results are unavailable, continuity of care can suffer and tests may be repeated.

Patients also need to know who can access their health information and for what purpose. Sensitive records require more careful sharing controls, while digital services must account for people with limited access to smartphones, email, reliable internet, or digital tools.

**SehatLink — Your health records. Wherever you go.**

SehatLink is a patient-controlled healthcare record-sharing prototype. It explores bringing consultations, prescriptions, diagnoses, and diagnostic reports into a patient timeline, then allowing providers to request access for a stated purpose and duration. Patients can approve or reject requests and choose the exact records to share. The intended approach is provider-specific, purpose-based, time-limited access, with additional protection for sensitive information and traceable clinical record versions.

The product vision is for a patient's medical history to remain accessible to them wherever they receive care, without requiring providers to abandon their existing systems. Interoperability with existing healthcare systems and India's ABDM ecosystem is a future direction, not a claim of current integration.

**Prototype status:** This project explores the problem and its technical feasibility. Real-world adoption, clinical impact, and integration requirements still require validation with patients and healthcare providers. The implementation and its limitations are described in the technical documentation below.

New to SehatLink? Read the [plain-language project guide](START-HERE.md) or the [project README](../README.md).

For the repository-grounded, expanded architecture package—including implementation statuses and source traceability—start with [Architecture documentation](architecture/00-index.md).

Use the architecture package as the current implementation-status reference. The legacy design documents below are retained for continuity and may describe target designs rather than runnable behavior.

- [Product requirements](01-product-requirements.md)
- [System design](02-system-design.md)
- [High-level architecture](03-high-level-architecture.md)
- [Low-level design](04-low-level-design.md)
- [Service boundaries](05-service-boundaries.md)
- [Database design](06-database-design.md)
- [API specification](07-api-specification.md)
- [Kafka event design](08-kafka-event-design.md)
- [Consent and security](09-consent-and-security-design.md)
- [ABDM integration](10-abdm-integration-design.md)
- [Infrastructure](11-infrastructure-and-deployment.md)
- [Observability](12-observability-and-reliability.md)
- [Failure scenarios](13-failure-scenarios.md)
- [Testing](14-testing-strategy.md)
- [Architecture decisions](15-architecture-decisions.md)
- [Roadmap](16-roadmap-and-limitations.md)
- [Demo runbook](18-demo-runbook.md)

Status labels: **Implemented** means present and executable; **Partial** means interface or scaffold exists; **Simulated** means demo-only behavior; **External** means credentials or a third-party service are required.
