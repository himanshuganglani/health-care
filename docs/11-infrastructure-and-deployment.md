# Infrastructure and Deployment

## Docker Compose
The compose stack provides PostgreSQL, Redis, Kafka, MinIO, API, web, Prometheus and Grafana.

## Kubernetes
`kubernetes/sehatlink.yaml` includes namespace, ConfigMap, API deployment, service and ingress examples with probes and resources.

Before cluster deployment, add secret resources for database credentials and AI/SMS credentials. Build ARM64-compatible images with Docker Buildx where needed.

## Apple Silicon
Use ARM64/`linux/arm64` images when available and keep the demo stack below 16 GB memory. Kafka and observability services can be stopped independently for lower resource use.
