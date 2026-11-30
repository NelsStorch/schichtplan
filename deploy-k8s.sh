#!/usr/bin/env bash
set -euo pipefail

# Deployt den Schichtplan ueber fertige GHCR-Images auf ein Kubernetes/K3s-Cluster.
# Nutzung:
#   ./deploy-k8s.sh [prod|dev] [--tag <tag>] [--latest] [--skip-migrate] [--skip-check] [--force]

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_NAME="prod"
IMAGE_TAG=""
USE_LATEST=0
SKIP_MIGRATE=0
SKIP_CHECK=0
FORCE=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    prod|dev) ENV_NAME="$1"; shift ;;
    --tag) IMAGE_TAG="$2"; shift 2 ;;
    --latest) USE_LATEST=1; shift ;;
    --skip-migrate) SKIP_MIGRATE=1; shift ;;
    --skip-check) SKIP_CHECK=1; shift ;;
    --force) FORCE=1; shift ;;
    -h|--help)
      echo "Nutzung: $0 [prod|dev] [--tag <tag>] [--latest] [--skip-migrate] [--skip-check] [--force]"
      exit 0
      ;;
    *) echo "Unbekannte Option: $1" >&2; exit 1 ;;
  esac
done

if [[ -f "$SCRIPT_DIR/deploy.config.sh" ]]; then
  # shellcheck disable=SC1091
  source "$SCRIPT_DIR/deploy.config.sh"
fi

KUBE_CONTEXT="${KUBE_CONTEXT:-}"
K8S_SSH_HOST="${K8S_SSH_HOST:-}"
K8S_IMAGE_REGISTRY="${K8S_IMAGE_REGISTRY:-ghcr.io/nelsstorch}"

if [[ "$ENV_NAME" == "dev" ]]; then
  NAMESPACE="${K8S_NAMESPACE_DEV:-schichtplan-dev}"
  BACKEND_SECRET="${K8S_BACKEND_SECRET_DEV:-schichtplan-dev-backend-env}"
  DOMAINS="${K8S_DOMAINS_DEV:-}"
else
  NAMESPACE="${K8S_NAMESPACE_PROD:-schichtplan}"
  BACKEND_SECRET="${K8S_BACKEND_SECRET_PROD:-schichtplan-backend-env}"
  DOMAINS="${K8S_DOMAINS_PROD:-}"
fi

if [[ -z "$IMAGE_TAG" ]]; then
  if [[ "$USE_LATEST" -eq 1 ]]; then
    IMAGE_TAG="latest"
  else
    SHA12="$(git -C "$SCRIPT_DIR" rev-parse HEAD 2>/dev/null | cut -c1-12 || true)"
    IMAGE_TAG="${SHA12:-latest}"
  fi
fi

SERVICES=(backend web landing login admin hilfe)

kctl() {
  if [[ -n "$K8S_SSH_HOST" ]]; then
    ssh "$K8S_SSH_HOST" "kubectl $*"
  elif [[ -n "$KUBE_CONTEXT" ]]; then
    kubectl --context "$KUBE_CONTEXT" "$@"
  else
    kubectl "$@"
  fi
}

echo "Kubernetes-Deploy nach $ENV_NAME (Namespace: $NAMESPACE, Image-Tag: $IMAGE_TAG)"

echo "==> 1. Namespace '$NAMESPACE' pruefen"
kctl get namespace "$NAMESPACE" -o name >/dev/null

if [[ "$ENV_NAME" == "prod" && "$FORCE" -eq 0 && "$IMAGE_TAG" != "latest" ]]; then
  DEV_NS="${K8S_NAMESPACE_DEV:-schichtplan-dev}"
  DEV_HIST="$(kctl -n "$DEV_NS" get configmap schichtplan-deploy-history -o jsonpath='{.data.revisions}' 2>/dev/null || true)"
  DEV_CUR="$(kctl -n "$DEV_NS" get deployment backend -o jsonpath='{.spec.template.spec.containers[0].image}' 2>/dev/null || true)"
  if ! printf '%s\n' "$DEV_HIST" | grep -qxF "$IMAGE_TAG" && [[ "$DEV_CUR" != *":${IMAGE_TAG}" ]]; then
    echo "FEHLER: Stand '$IMAGE_TAG' lief noch nie auf Dev ($DEV_NS). Zuerst ./deploy-k8s.sh dev ausfuehren (Notfall: --force)." >&2
    exit 1
  fi
  echo "  OK   Auf Dev ($DEV_NS) verifiziert: $IMAGE_TAG"
fi

if [[ "$SKIP_MIGRATE" -eq 0 ]]; then
  echo "==> 2. Prisma-Migrationen ausfuehren"
  JOB_NAME="prisma-migrate-$(date +%Y%m%d-%H%M%S)"
  BACKEND_IMG="${K8S_IMAGE_REGISTRY}/schichtplan-backend:${IMAGE_TAG}"
  cat <<EOF | kctl apply -f -
apiVersion: batch/v1
kind: Job
metadata:
  name: ${JOB_NAME}
  namespace: ${NAMESPACE}
spec:
  backoffLimit: 0
  ttlSecondsAfterFinished: 300
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: ${BACKEND_IMG}
          imagePullPolicy: Always
          command: ["npx", "prisma", "migrate", "deploy"]
          envFrom:
            - secretRef:
                name: ${BACKEND_SECRET}
EOF
  if ! kctl -n "$NAMESPACE" wait --for=condition=complete "job/${JOB_NAME}" --timeout=180s; then
    echo "Migration fehlgeschlagen:" >&2
    kctl -n "$NAMESPACE" logs "job/${JOB_NAME}" >&2 || true
    exit 1
  fi
  kctl -n "$NAMESPACE" logs "job/${JOB_NAME}"
fi

echo "==> 3. Deployments aktualisieren"
for svc in "${SERVICES[@]}"; do
  img="${K8S_IMAGE_REGISTRY}/schichtplan-${svc}:${IMAGE_TAG}"
  echo "  -> $svc = $img"
  kctl -n "$NAMESPACE" set image "deployment/${svc}" "${svc}=${img}"
  if [[ "$IMAGE_TAG" == "latest" ]]; then
    kctl -n "$NAMESPACE" rollout restart "deployment/${svc}"
  fi
done

echo "==> 4. Warte auf Rollout"
for svc in "${SERVICES[@]}"; do
  kctl -n "$NAMESPACE" rollout status "deployment/${svc}" --timeout=180s
done

# Revision in ConfigMap schichtplan-deploy-history festhalten
OLD_HIST="$(kctl -n "$NAMESPACE" get configmap schichtplan-deploy-history -o jsonpath='{.data.revisions}' 2>/dev/null || true)"
NEW_HIST="$(printf '%s\n%s\n' "$OLD_HIST" "$IMAGE_TAG" | awk 'NF && !seen[$0]++' | tail -n 15)"
{
  echo "apiVersion: v1"
  echo "kind: ConfigMap"
  echo "metadata:"
  echo "  name: schichtplan-deploy-history"
  echo "  namespace: ${NAMESPACE}"
  echo "data:"
  echo "  current: \"${IMAGE_TAG}\""
  echo "  revisions: |"
  printf '%s\n' "$NEW_HIST" | sed 's/^/    /'
} | kctl apply -f - >/dev/null

if [[ "$SKIP_CHECK" -eq 0 && -n "$DOMAINS" ]]; then
  echo "==> 5. HTTP-Verifikation"
  PRIMARY_DOMAIN="$(echo "$DOMAINS" | awk '{print $1}')"
  for url in "https://${PRIMARY_DOMAIN}/api/health" "https://${PRIMARY_DOMAIN}/"; do
    code="$(curl -s -o /dev/null -m 10 -w '%{http_code}' "$url" || true)"
    if [[ "$code" != "200" ]]; then
      echo "FEHLER: $url antwortete mit HTTP $code" >&2
      exit 1
    fi
    echo "  OK   $url"
  done
fi

echo "K8s-Deploy nach $ENV_NAME erfolgreich abgeschlossen!"
