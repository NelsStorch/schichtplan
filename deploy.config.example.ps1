# Vorlage fuer deploy.config.ps1 (gitignored): Serverdetails gehoeren nicht ins Repo.
#   Copy-Item deploy.config.example.ps1 deploy.config.ps1

# --- Gemeinsame Einstellungen ---
# Optional: Discord-Webhook fuer Deploy-Benachrichtigungen
$DiscordWebhookUrl = ""

# --- Docker Compose Deploy (deploy.ps1) ---
$Server = "root@<server-ip>"
$RemoteBase = "/home/<benutzer>/projects"

# --- Kubernetes / K3s Deploy (deploy-k8s.ps1) ---
# Variante A: Lokales kubectl mit Kubeconfig-Kontext (leer lassen fuer aktuellen Kontext)
$KubeContext = ""
# Variante B: Remote-Kubectl ueber SSH (z. B. "root@<k3s-control-plane-ip>"). Wenn gesetzt, wird kubectl per SSH ausgefuehrt.
$K8sSshHost = ""

# Ziel-Namespaces im Cluster
$K8sNamespaceProd = "schichtplan"
$K8sNamespaceDev  = "schichtplan-dev"

# Container-Registry-Praefix (ohne abschliessenden Slash, z. B. "ghcr.io/nelsstorch")
$K8sImageRegistry = "ghcr.io/nelsstorch"

# Name des Kubernetes-Secrets mit den Backend-Umgebungsvariablen (muss im Ziel-Namespace existieren)
$K8sBackendSecretProd = "schichtplan-backend-env"
$K8sBackendSecretDev  = "schichtplan-dev-backend-env"

# Domains fuer den abschliessenden Health-Check (erste Domain ist Haupt-Domain)
$K8sDomainsProd = @("schichtplan.example.org")
$K8sDomainsDev  = @("dev.schichtplan.example.org")

# --- Optional: Rollout ueber Argo CD (GitOps) ---
# Verwaltet Argo CD die Namespaces, hier das Repo mit den Manifesten eintragen: deploy-k8s.ps1 schreibt den Image-Tag
# dorthin (Push auf main) und wartet auf Argo CD. Leer lassen, wenn der Cluster ohne Argo CD laeuft.
$K8sGitOpsRepo = ""
# Ordner der Manifeste im GitOps-Repo und Namen der Argo-CD-Applications
$K8sGitOpsPathProd = "k8s/schichtplan"
$K8sGitOpsPathDev  = "k8s/schichtplan-dev"
$K8sArgoAppProd = "app-schichtplan"
$K8sArgoAppDev  = "app-schichtplan-dev"
