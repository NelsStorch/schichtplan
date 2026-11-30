param (
    [ValidateSet('prod', 'dev')]
    [string]$Environment = 'prod',

    # Expliziter Image-Tag (Standard: 12-stelliger Git-SHA von HEAD)
    [string]$Tag = '',

    # Statt Git-SHA das Tag :latest verwenden (loest rollout restart aus)
    [switch]$UseLatest,

    # Wartet auf laufende GitHub-Actions-Laeufe (CI + Build & Publish Images)
    [switch]$Wait,

    # Ueberspringt den Prisma-Migrations-Job vor dem Rollout
    [switch]$SkipMigrate,

    # Ueberspringt die abschliessende HTTP-Pruefung der Domains
    [switch]$SkipCheck,

    # Notfall-Option: CI-/Image-Pruefung ueberspringen
    [switch]$Force
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8

$IconRocket = [char]::ConvertFromUtf32(0x1F680)
$IconCross  = [char]::ConvertFromUtf32(0x274C)
$Dot        = [char]0x00B7

# Deployt den Schichtplan ueber fertige GHCR-Images auf ein Kubernetes/K3s-Cluster:
#   1. Prueft Git-Stand und bei prod: main, gepusht, gruene CI, gruener GHCR-Build und vorher auf Dev deployt
#   2. Fuehrt Prisma-Migrationen als einmaligen Kubernetes-Job im neuen Backend-Image aus
#   3. Aktualisiert alle 6 Deployments (backend, web, landing, login, admin, hilfe) unterbruchfrei
#   4. Wartet auf kubectl rollout status, protokolliert die Revision im Cluster und prueft die Domains (HTTP 200)
#   5. Sendet optional eine Discord-Benachrichtigung

$ConfigFile = Join-Path $PSScriptRoot "deploy.config.ps1"
if (-not (Test-Path $ConfigFile)) {
    Write-Host "deploy.config.ps1 fehlt: Vorlage deploy.config.example.ps1 kopieren und ausfuellen." -ForegroundColor Red
    exit 1
}
. $ConfigFile

# Defaults, falls alte deploy.config.ps1 noch keine K8s-Variablen hat
if (-not $K8sNamespaceProd)     { $K8sNamespaceProd     = "schichtplan" }
if (-not $K8sNamespaceDev)      { $K8sNamespaceDev      = "schichtplan-dev" }
if (-not $K8sImageRegistry)     { $K8sImageRegistry     = "ghcr.io/nelsstorch" }
if (-not $K8sBackendSecretProd) { $K8sBackendSecretProd = "schichtplan-backend-env" }
if (-not $K8sBackendSecretDev)  { $K8sBackendSecretDev  = "schichtplan-dev-backend-env" }

$Namespace     = if ($Environment -eq 'dev') { $K8sNamespaceDev } else { $K8sNamespaceProd }
$BackendSecret = if ($Environment -eq 'dev') { $K8sBackendSecretDev } else { $K8sBackendSecretProd }
$Domains       = if ($Environment -eq 'dev') { @($K8sDomainsDev) } else { @($K8sDomainsProd) }
$Services      = @('backend', 'web', 'landing', 'login', 'admin', 'hilfe')
$StartTime     = Get-Date
$script:CurrentStep = "Vorbereitung"

function Step($text) {
    $script:CurrentStep = $text
    Write-Host "`n$text" -ForegroundColor Cyan
}

function Limit-Text([string]$text, [int]$max) {
    if (-not $text) { return "" }
    if ($text.Length -le $max) { return $text }
    return $text.Substring(0, $max - 3) + "..."
}

function Send-DiscordNotification($title, $description, $color = 3066993, $fields = @(), $url = $null) {
    $webhook = if ($DiscordWebhookUrl) { $DiscordWebhookUrl } else { $env:DISCORD_WEBHOOK_URL }
    if (-not $webhook) { return }

    $embed = @{
        title       = $title
        description = (Limit-Text $description 4000)
        color       = $color
        timestamp   = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
        footer      = @{ text = "Schichtplan (K8s) $Dot $Environment" }
    }
    if ($url) { $embed.url = $url }
    $cleanFields = @($fields | Where-Object { $_ -and $_.value } | ForEach-Object {
        @{ name = $_.name; value = (Limit-Text ([string]$_.value) 1000); inline = [bool]$_.inline }
    })
    if ($cleanFields.Count -gt 0) { $embed.fields = $cleanFields }

    $payload = @{
        username = "Cevi Schichtplan Deploy"
        embeds   = @($embed)
    } | ConvertTo-Json -Depth 6

    try {
        $bodyBytes = [System.Text.Encoding]::UTF8.GetBytes($payload)
        Invoke-RestMethod -Uri $webhook -Method Post -Body $bodyBytes -ContentType "application/json; charset=utf-8" -TimeoutSec 5 | Out-Null
    } catch {
        # Discord-Fehler darf den Deploy nie abbrechen
    }
}

# Fuehrt kubectl entweder lokal (mit optionalem --context) oder per SSH auf $K8sSshHost aus
function Invoke-Kubectl([string]$KubectlArgs, [string]$StdinText = $null) {
    if ($K8sSshHost) {
        if ($null -ne $StdinText) {
            $StdinText | ssh $K8sSshHost "kubectl $KubectlArgs"
        } else {
            ssh -n $K8sSshHost "kubectl $KubectlArgs"
        }
    } else {
        $ctxArg = if ($KubeContext) { "--context $KubeContext " } else { "" }
        if ($null -ne $StdinText) {
            $StdinText | Invoke-Expression "kubectl $ctxArg$KubectlArgs"
        } else {
            Invoke-Expression "kubectl $ctxArg$KubectlArgs"
        }
    }
}

function Stop-Deploy($reason) {
    Write-Host "`nDEPLOY FEHLGESCHLAGEN: $reason" -ForegroundColor Red
    $info = "**Grund:** $reason`n**Schritt:** $($script:CurrentStep)`n**Namespace:** ``$Namespace``"
    if ($commit) { $info += "`n**Stand:** $commit" }
    Send-DiscordNotification -title "$IconCross K8s-Deployment fehlgeschlagen ($Environment)" -description $info -color 15158332
    exit 1
}

Set-Location $PSScriptRoot
$commit       = git log --oneline -1 2>$null
$revisionFull = git rev-parse HEAD 2>$null
$sha12        = if ($revisionFull -and $revisionFull.Length -ge 12) { $revisionFull.Substring(0, 12) } else { "" }
$ImageTag     = if ($Tag) { $Tag } elseif ($UseLatest -or -not $sha12) { "latest" } else { $sha12 }
$DeployedBy   = git config user.name 2>$null
if (-not $DeployedBy) { $DeployedBy = $env:USERNAME }

Write-Host "Kubernetes-Deploy nach $Environment (Namespace: $Namespace, Image-Tag: $ImageTag)" -ForegroundColor Cyan
if ($commit) { Write-Host "Stand: $commit" }

# 1. GitHub Actions CI, GHCR Image-Build und Dev-Sperre pruefen
if (-not $Force -and $ImageTag -ne 'latest') {
    Step "1. Voraussetzungen pruefen (Git, CI, GHCR-Images, Dev-Stand)"
    $dirty = @(git status --porcelain 2>$null | Where-Object { $_ -notmatch 'next-env\.d\.ts$' })
    if ($Environment -eq 'prod' -and $dirty.Count -gt 0) {
        Stop-Deploy "Es gibt nicht committete Dateien. Fuer Prod muss alles committet und gepusht sein. (Notfall: -Force)"
    }
    $branch = git rev-parse --abbrev-ref HEAD 2>$null
    if ($Environment -eq 'prod' -and $branch -ne 'main') {
        Stop-Deploy "Prod wird nur von main deployt (aktuell: $branch). Notfall: -Force"
    }
    if ($Environment -eq 'prod') {
        git fetch --quiet origin main 2>$null
        if ($LASTEXITCODE -ne 0) { Stop-Deploy "git fetch origin main ist fehlgeschlagen." }
        $remoteHead = git rev-parse origin/main 2>$null
        if ($remoteHead -ne $revisionFull) {
            Stop-Deploy "Der Stand ist nicht gepusht oder nicht aktuell mit origin/main. Zuerst git push ausfuehren."
        }
    }
    if (Get-Command gh -ErrorAction SilentlyContinue) {
        $ciJson = gh run list --workflow "CI" --commit $revisionFull --json databaseId,status,conclusion,url --limit 3 2>$null
        $ciRuns = if ($ciJson) { @($ciJson | ConvertFrom-Json) } else { @() }
        if ($ciRuns.Count -eq 0) {
            Stop-Deploy "Kein CI-Lauf fuer Commit $sha12 gefunden. Zuerst pushen oder -Force verwenden."
        }
        $ciRun = $ciRuns[0]
        if ($ciRun.status -ne 'completed') {
            if ($Wait) {
                Write-Host "Warte auf CI-Lauf $($ciRun.databaseId)..." -ForegroundColor Yellow
                gh run watch $ciRun.databaseId --exit-status
                if ($LASTEXITCODE -ne 0) { Stop-Deploy "CI-Lauf $($ciRun.databaseId) fehlgeschlagen." }
            } else {
                Stop-Deploy "CI laeuft noch ($($ciRun.url)). Mit -Wait warten."
            }
        } elseif ($ciRun.conclusion -ne 'success') {
            Stop-Deploy "CI ist nicht gruen ($($ciRun.conclusion), $($ciRun.url))."
        }
        Write-Host "CI gruen fuer $sha12" -ForegroundColor Green

        # GHCR Image-Build pruefen
        $imgJson = gh run list --workflow "Build & Publish Images (GHCR)" --json databaseId,status,conclusion,headSha,url --limit 10 2>$null
        $imgRuns = if ($imgJson) { @($imgJson | ConvertFrom-Json | Where-Object { $_.headSha -eq $revisionFull }) } else { @() }
        if ($imgRuns.Count -eq 0 -and $Wait) {
            Write-Host "Warte kurz, bis der GHCR-Build gestartet ist..." -ForegroundColor Yellow
            Start-Sleep -Seconds 10
            $imgJson = gh run list --workflow "Build & Publish Images (GHCR)" --json databaseId,status,conclusion,headSha,url --limit 10 2>$null
            $imgRuns = if ($imgJson) { @($imgJson | ConvertFrom-Json | Where-Object { $_.headSha -eq $revisionFull }) } else { @() }
        }
        if ($imgRuns.Count -eq 0) {
            Stop-Deploy "Kein GHCR-Image-Build fuer Commit $sha12 gefunden. Mit -Wait warten oder -UseLatest/-Force verwenden."
        }
        $imgRun = $imgRuns[0]
        if ($imgRun.status -ne 'completed') {
            if ($Wait) {
                Write-Host "Warte auf GHCR-Image-Build $($imgRun.databaseId)..." -ForegroundColor Yellow
                gh run watch $imgRun.databaseId --exit-status
                if ($LASTEXITCODE -ne 0) { Stop-Deploy "GHCR-Image-Build $($imgRun.databaseId) fehlgeschlagen." }
            } else {
                Stop-Deploy "GHCR-Image-Build laeuft noch ($($imgRun.url)). Mit -Wait warten."
            }
        } elseif ($imgRun.conclusion -ne 'success') {
            Stop-Deploy "GHCR-Image-Build ist fehlgeschlagen ($($imgRun.conclusion), $($imgRun.url))."
        }
        Write-Host "GHCR-Images bereit fuer $sha12" -ForegroundColor Green
    } else {
        if ($Environment -eq 'prod') {
            Stop-Deploy "GitHub CLI (gh) fehlt - CI-Pruefung fuer Prod nicht moeglich (Notfall: -Force)."
        }
        Write-Host "Hinweis: GitHub CLI (gh) nicht installiert - ueberspringe CI-Pruefung." -ForegroundColor Yellow
    }

    # Dev-Sperre fuer Prod: genau dieser Commit muss vorher schon auf Dev gelaufen sein
    if ($Environment -eq 'prod') {
        $devHistory = @(Invoke-Kubectl "-n $K8sNamespaceDev get configmap schichtplan-deploy-history -o jsonpath='{.data.revisions}'" 2>$null) -join "`n"
        $devRevs = @($devHistory -split '\r?\n' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
        $devCurrentImg = "$(Invoke-Kubectl "-n $K8sNamespaceDev get deployment backend -o jsonpath='{.spec.template.spec.containers[0].image}'" 2>$null)".Trim()
        $onDev = ($devRevs -contains $ImageTag) -or ($devCurrentImg -match ":$([regex]::Escape($ImageTag))$")
        if (-not $onDev) {
            Stop-Deploy "Dieser Stand ($ImageTag) lief noch nie auf Dev ($K8sNamespaceDev). Zuerst .\deploy-k8s.ps1 dev ausfuehren und dort pruefen. (Notfall: -Force)"
        }
        Write-Host "Auf Dev ($K8sNamespaceDev) verifiziert: $ImageTag" -ForegroundColor Green
    }
} elseif ($Environment -eq 'prod' -and $Force) {
    Write-Host "ACHTUNG -Force: Prod-Sperren (CI / GHCR / Dev) wurden uebersprungen." -ForegroundColor Yellow
    Send-DiscordNotification -title "K8s Prod-Deploy mit -Force" -description "**Stand:** ``$commit`` (Tag: ``$ImageTag``)" -color 15105570
}

# 2. Cluster-Verbindung pruefen
Step "2. Kubernetes-Namespace '$Namespace' pruefen"
Invoke-Kubectl "get namespace $Namespace -o name" | Out-Null
if ($LASTEXITCODE -ne 0) {
    Stop-Deploy "Namespace '$Namespace' nicht erreichbar (kubectl/SSH pruefen)."
}

# 3. Prisma-Migrationen vor dem Rollout ausfuehren
$BackendImage = "${K8sImageRegistry}/schichtplan-backend:${ImageTag}"
if (-not $SkipMigrate) {
    Step "3. Prisma-Migrationen ausfuehren ($BackendImage)"
    $JobName = "prisma-migrate-$(Get-Date -Format yyyyMMdd-HHmmss)"
    $JobYaml = @"
apiVersion: batch/v1
kind: Job
metadata:
  name: $JobName
  namespace: $Namespace
spec:
  backoffLimit: 0
  ttlSecondsAfterFinished: 300
  template:
    spec:
      restartPolicy: Never
      containers:
        - name: migrate
          image: $BackendImage
          imagePullPolicy: Always
          command: ["npx", "prisma", "migrate", "deploy"]
          envFrom:
            - secretRef:
                name: $BackendSecret
"@
    Invoke-Kubectl "apply -f -" $JobYaml | Out-Null
    if ($LASTEXITCODE -ne 0) { Stop-Deploy "Migrations-Job konnte nicht erstellt werden." }

    Invoke-Kubectl "-n $Namespace wait --for=condition=complete job/$JobName --timeout=180s"
    $migExit = $LASTEXITCODE
    Write-Host "--- Migrations-Log ---" -ForegroundColor DarkGray
    Invoke-Kubectl "-n $Namespace logs job/$JobName"
    if ($migExit -ne 0) {
        Stop-Deploy "Prisma-Migration fehlgeschlagen. Laufende Deployments wurden nicht veraendert."
    }
    Write-Host "Migrationen erfolgreich abgeschlossen." -ForegroundColor Green
} else {
    Write-Host "Prisma-Migrationen uebersprungen (-SkipMigrate)." -ForegroundColor Yellow
}

# 4. Alle 6 Deployments aktualisieren und ausrollen
Step "4. Deployments in '$Namespace' aktualisieren ($ImageTag)"
foreach ($svc in $Services) {
    $img = "${K8sImageRegistry}/schichtplan-${svc}:${ImageTag}"
    Write-Host "  -> $svc = $img"
    Invoke-Kubectl "-n $Namespace set image deployment/$svc $svc=$img" | Out-Null
    if ($LASTEXITCODE -ne 0) { Stop-Deploy "Image-Update fuer deployment/$svc fehlgeschlagen." }
    if ($ImageTag -eq 'latest') {
        Invoke-Kubectl "-n $Namespace rollout restart deployment/$svc" | Out-Null
    }
}

Step "5. Warte auf erfolgreichen Rollout"
foreach ($svc in $Services) {
    Invoke-Kubectl "-n $Namespace rollout status deployment/$svc --timeout=180s"
    if ($LASTEXITCODE -ne 0) {
        Stop-Deploy "Rollout von deployment/$svc fehlgeschlagen. Zuruecksetzen: kubectl -n $Namespace rollout undo deployment/$svc"
    }
}

# Deployte Revision in ConfigMap schichtplan-deploy-history festhalten (fuer Dev-Sperre bei Prod-Deploys)
$existingHist = @(Invoke-Kubectl "-n $Namespace get configmap schichtplan-deploy-history -o jsonpath='{.data.revisions}'" 2>$null) -join "`n"
$histLines = @($existingHist -split '\r?\n' | ForEach-Object { $_.Trim() } | Where-Object { $_ -and $_ -ne $ImageTag })
$histLines += $ImageTag
if ($histLines.Count -gt 15) { $histLines = $histLines[-15..-1] }
$histYaml = @"
apiVersion: v1
kind: ConfigMap
metadata:
  name: schichtplan-deploy-history
  namespace: $Namespace
data:
  current: "$ImageTag"
  revisions: |
$(($histLines | ForEach-Object { "    $_" }) -join "`n")
"@
Invoke-Kubectl "apply -f -" $histYaml | Out-Null

# 6. HTTP Health-Check
$Warnings = @()
if (-not $SkipCheck -and $Domains.Count -gt 0) {
    Step "6. HTTP-Verifikation"
    $PrimaryDomain = $Domains[0]
    $CheckUrls = @(
        "https://$PrimaryDomain/api/health",
        "https://$PrimaryDomain/",
        "https://login.$PrimaryDomain/",
        "https://admin.$PrimaryDomain/",
        "https://hilfe.$PrimaryDomain/"
    )
    foreach ($d in ($Domains | Select-Object -Skip 1)) {
        $CheckUrls += "https://$d/api/health"
        $CheckUrls += "https://$d/"
    }
    foreach ($u in $CheckUrls) {
        $ok = $false
        for ($i = 1; $i -le 10; $i++) {
            try {
                $resp = Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 8
                if ($resp.StatusCode -eq 200) {
                    Write-Host "  OK   $u" -ForegroundColor Green
                    $ok = $true
                    break
                }
            } catch {
                Start-Sleep -Seconds 2
            }
        }
        if (-not $ok) {
            if ($u -match '/api/health$' -or $u -eq "https://$PrimaryDomain/") {
                Stop-Deploy "Health-Check fehlgeschlagen fuer $u"
            } else {
                Write-Host "  WARN $u antwortet nicht mit 200" -ForegroundColor Yellow
                $Warnings += $u
            }
        }
    }
}

$duration = [Math]::Round(((Get-Date) - $StartTime).TotalSeconds)
$durationText = if ($duration -ge 60) { "{0} min {1} s" -f [Math]::Floor($duration / 60), ($duration % 60) } else { "$duration s" }
Write-Host "`nK8s-Deploy nach $Environment erfolgreich abgeschlossen ($durationText)!" -ForegroundColor Green

$fields = @(
    @{ name = "Namespace"; value = "``$Namespace``"; inline = $true }
    @{ name = "Image-Tag"; value = "``$ImageTag``"; inline = $true }
    @{ name = "Dauer";     value = $durationText; inline = $true }
    @{ name = "Durch";     value = $DeployedBy; inline = $true }
    @{ name = "Rollback";  value = "``kubectl -n $Namespace rollout undo deployment/backend deployment/web deployment/landing deployment/login deployment/admin deployment/hilfe``"; inline = $false }
)
if ($Warnings.Count -gt 0) {
    $fields += @{ name = "Warnungen"; value = ($Warnings -join "`n"); inline = $false }
}
$color = if ($Warnings.Count -gt 0) { 15105570 } else { 3066993 }
Send-DiscordNotification -title "$IconRocket K8s-Deployment erfolgreich ($Environment)" -description "**Stand:** ``$commit``" -color $color -fields $fields
