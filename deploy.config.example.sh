# Vorlage fuer deploy.config.sh (gitignored): Serverdetails gehoeren nicht ins Repo.
#   cp deploy.config.example.sh deploy.config.sh

# Optional: Discord-Webhook fuer Deploy-Benachrichtigungen
DISCORD_WEBHOOK_URL=""

# Variante A: Lokales kubectl mit Kubeconfig-Kontext (leer lassen fuer aktuellen Kontext)
KUBE_CONTEXT=""
# Variante B: Remote-Kubectl ueber SSH (z. B. "root@<k3s-control-plane-ip>"). Wenn gesetzt, wird kubectl per SSH ausgefuehrt.
K8S_SSH_HOST=""

# Ziel-Namespaces im Cluster
K8S_NAMESPACE_PROD="schichtplan"
K8S_NAMESPACE_DEV="schichtplan-dev"

# Container-Registry-Praefix (ohne abschliessenden Slash)
K8S_IMAGE_REGISTRY="ghcr.io/nelsstorch"

# Name des Kubernetes-Secrets mit den Backend-Umgebungsvariablen
K8S_BACKEND_SECRET_PROD="schichtplan-backend-env"
K8S_BACKEND_SECRET_DEV="schichtplan-dev-backend-env"

# Domains fuer den abschliessenden Health-Check (Leerzeichen-getrennt, erste Domain ist Haupt-Domain)
K8S_DOMAINS_PROD="schichtplan.example.org"
K8S_DOMAINS_DEV="dev.schichtplan.example.org"
