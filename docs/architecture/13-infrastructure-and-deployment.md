# Infrastructure and Deployment

## Local development

From the repository root:

```bash
npm install
npm run dev
```

`npm run dev` starts `tsx watch server/main.ts` with `DEMO_EMAIL_INBOX=true` and Next.js on port 3000. The API defaults to port 4000. Next rewrites `/api/*` to `127.0.0.1:4000`. Open `http://localhost:3000`; Swagger is at `http://localhost:4000/docs`.

The API uses in-memory data. Restarting it resets demo changes. Use only fictional demo data.

## Environment variables

| Variable | Example/default | Actual use |
|---|---|---|
| `API_PORT` | 4000 | API listen port |
| `DEMO_EMAIL_INBOX` | `true` in npm dev | Enables fixed demo login OTP response |
| `OTP_HMAC_PEPPER` | replace-me example | HMAC pepper; source has demo fallback |
| `DATABASE_URL` | local PostgreSQL URL | Present in example/Prisma schema; not consumed by API |
| `REDIS_URL` | local Redis URL | Example only; no client use |
| `KAFKA_BROKER` | localhost:9092 | Example only; no client use |
| `MINIO_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` | local values | Example only; no client use |
| `DEMO_SMS_INBOX` | false/Compose true | No SMS delivery implementation |
| `AI_API_KEY` | empty | Only used to set a boolean fallback in a static response; no AI request |
| `NEXT_PUBLIC_API_URL` | localhost:4000 in Compose | Set by Compose but not referenced by `next.config.mjs` |

## Docker Compose

`docker-compose.yml` declares PostgreSQL 16, Redis 7, Kafka 3.8, MinIO, API, web, Prometheus, and Grafana. Compose startup does not run Prisma migrations. `depends_on` does not wait for service health. The API does not connect to these dependencies.

The web Next.js rewrite targets `127.0.0.1:4000`; inside the web container this is the web container, not the API service. Consequently, the current Compose configuration is not verified as an end-to-end working deployment. Compose also does not configure a functioning email/SMS delivery adapter.

### Deployment topology in repository

```mermaid
flowchart TB
  subgraph Local["Local npm run dev"]
    Browser1[Browser] --> Next1[Next.js :3000]
    Next1 -->|rewrite to 127.0.0.1:4000| API1[NestJS :4000]
    API1 --> Memory1[(Process memory)]
  end
  subgraph Compose["Docker Compose scaffold"]
    Browser2[Browser] --> Web[Web container :3000]
    Web -. 127.0.0.1 resolves inside web container .-> API2[API container :4000]
    API2 --> Memory2[(Process memory)]
    API2 -. not connected .-> DB[(PostgreSQL)]
    API2 -. not connected .-> Redis[(Redis)]
    API2 -. not connected .-> Kafka[(Kafka)]
    API2 -. not connected .-> MinIO[(MinIO)]
  end
  subgraph Kubernetes["Kubernetes manifest"]
    Ingress --> Service[API service]
    Service --> ReplicaA[API replica A]
    Service --> ReplicaB[API replica B]
    ReplicaA --> MemoryA[(Private memory A)]
    ReplicaB --> MemoryB[(Private memory B)]
  end
```

## Containers and Kubernetes

`Dockerfile.api` compiles the API and runs `dist-server/server/main.js`. `Dockerfile.web` builds and runs Next. The Kubernetes manifest deploys two API replicas, a service, and an ingress; it has probes and CPU/memory requests/limits but no web deployment, database, cache, broker, object storage, PVC, TLS, or Secret resource. Ingress sends all paths to the API service.

The two API replicas have isolated in-memory state and therefore cannot provide consistent requests/consent. Kubernetes manifests are scaffolding, not production readiness.

## Operations that remain to be designed

Secure environment-specific configuration, secrets injection, migrations, TLS and network policy, durable database, backup/restore drills, private object storage, deployment rollback, resource sizing, readiness checks against actual dependencies, and disaster recovery are not implemented.
