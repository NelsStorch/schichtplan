# Kubernetes / K3s Deployment (Vorlage)

Dieser Ordner enthält generische Manifeste, um den Schichtplan mit den vorgefertigten Container-Images aus der GitHub Container Registry (`ghcr.io/nelsstorch/schichtplan-*`) auf einem eigenen Kubernetes- oder K3s-Cluster zu betreiben.

Für ein klassisches Einzelserver-Setup ohne Kubernetes steht weiterhin `docker-compose.yml` inkl. `deploy.ps1` bereit.

## Wie funktionieren Secrets im Cluster?

Secrets müssen **nicht** manuell auf jeden einzelnen Server kopiert werden.
In Kubernetes liegen alle `Secret`-Objekte zentral im Cluster (`etcd`, bei K3s mit `--secrets-encryption` verschlüsselt at-rest). Sobald ein Pod auf einem beliebigen Node startet, injiziert Kubernetes das Secret automatisch als Umgebungsvariablen in den Container.

Das Secret wird also **einmalig im Ziel-Namespace** angelegt (und niemals ins Git eingecheckt).

## Erst-Installation

### 1. Namespace anlegen

```bash
kubectl create namespace schichtplan
```

### 2. Backend-Secret einmalig anlegen

Vorlage kopieren, Werte ausfüllen (Datei `k8s/secret.env` steht in `.gitignore`) und als Kubernetes-Secret einspielen:

```bash
cp k8s/secret.example.env k8s/secret.env
# k8s/secret.env mit eigenen Werten (DATABASE_URL, JWT_SECRET, SMTP, OAuth) ausfuellen

kubectl -n schichtplan create secret generic schichtplan-backend-env \
  --from-env-file=k8s/secret.env
```

Spätere Änderungen an den Secrets werden ebenfalls zentral an dieser einen Stelle eingespielt:

```bash
kubectl -n schichtplan create secret generic schichtplan-backend-env \
  --from-env-file=k8s/secret.env --dry-run=client -o yaml | kubectl apply -f -
kubectl -n schichtplan rollout restart deployment/backend
```

### 3. Workloads & Ingress einspielen

In `k8s/ingress.yaml` zuerst `schichtplan.example.org` und den gewünschten `cert-manager.io/cluster-issuer` (bzw. `tls.secretName`) auf deine eigene Domain anpassen, dann anwenden:

```bash
kubectl apply -f k8s/workloads.yaml
kubectl apply -f k8s/ingress.yaml
```

### 4. Datenbank-Migrationen ausführen

```bash
./deploy-k8s.sh prod --latest
# oder unter Windows (PowerShell):
.\deploy-k8s.ps1 prod -UseLatest
```

## Laufende Updates & Rollback

Für reguläre Updates über die automatischen GHCR-Builds:

```powershell
# Vorlage einmalig kopieren und anpassen (gitignored):
Copy-Item deploy.config.example.ps1 deploy.config.ps1

# Deploy auf Dev oder Prod (wartet optional mit -Wait auf laufende CI/GHCR-Builds):
.\deploy-k8s.ps1 dev -Wait
.\deploy-k8s.ps1 prod -Wait
```

Unter Linux/macOS:

```bash
cp deploy.config.example.sh deploy.config.sh
./deploy-k8s.sh dev
./deploy-k8s.sh prod
```

Rollback auf die vorherige Image-Revision:

```bash
kubectl -n schichtplan rollout undo deployment/backend deployment/web deployment/landing deployment/login deployment/admin deployment/hilfe
```
