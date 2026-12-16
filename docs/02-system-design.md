# System Design

The implementation currently uses a Next.js frontend and a NestJS modular core. Logical service boundaries are represented in controllers, contracts and documentation. This is a deliberately simpler local deployment of a modular monolith, with a migration path to independent services.

```mermaid
C4Container
  title SehatLink containers
  Person(patient,"Patient")
  Person(doctor,"Doctor")
  System_Boundary(sehatlink,"SehatLink"){
    Container(web,"Next.js","TypeScript","Role portals")
    Container(api,"NestJS core","TypeScript","Identity, patient, clinical, consent and notification workflows")
    ContainerDb(postgres,"PostgreSQL","Relational","Prisma service-owned schema")
    Container(redis,"Redis","Cache","Rate limits and temporary state")
    Container(kafka,"Kafka","Messaging","Domain events")
    Container(minio,"Minio","Object storage","Private documents")
  }
  Rel(patient,web,"Uses")
  Rel(doctor,web,"Uses")
  Rel(web,api,"REST")
  Rel(api,postgres,"Prisma")
  Rel(api,redis,"Cache")
  Rel(api,kafka,"Events")
  Rel(api,minio,"Presigned/private objects")
```
