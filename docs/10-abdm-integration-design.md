# ABDM Integration Design

The API exposes `GET /abdm/status`, clearly reporting demo enabled and sandbox not connected.

The sandbox adapter must remain external until official credentials, onboarding and the current protocol specification are available. SehatLink consent remains separate from ABDM consent protocols. No invented endpoints or callbacks are advertised.

Required future abstractions:
- HIP and HIU care-context linking.
- HIP/HIU transfer requests.
- Official ABDM authorization and callback handling.
- FHIR mapping and verification.
