param (
    [ValidateSet('prod', 'dev')]
    [string]$Environment = 'prod',

    # Kurzformen: .\deploy-k8s.ps1 -Dev oder .\deploy-k8s.ps1 -Prod
    [switch]$Dev,
    [switch]$Prod,

    # Expliziter Image-Tag (Standard: 12-stelliger Git-SHA von HEAD)
    [string]$Tag = '',

    # Statt Git-SHA das Tag :latest verwenden (loest rollout restart aus)
    [switch]$UseLatest,

    # Nur fuer Dev: baut Images direkt auf dem Cluster-Host aus lokalem Code (inkl. uncommitteter Dateien)
    # Wird bei dev automatisch aktiviert, sobald uncommittete oder nicht gepushte Aenderungen vorliegen.
    [switch]$LocalBuild,

    # Optional: Nur bestimmte Dienste deployen (z. B. -Services backend,admin)
    [string[]]$Services = @('backend', 'web', 'landing', 'login', 'admin', 'hilfe'),

    # Wartet auf laufende GitHub-Actions-Laeufe (CI + Build & Publish Images)
    [switch]$Wait,

    # Ueberspringt den Prisma-Migrations-Job vor dem Rollout
    [switch]$SkipMigrate,

    # Ueberspringt die abschliessende HTTP-Pruefung der Domains
    [switch]$SkipCheck,

    # Notfall-Option: CI-/Image-/Dev-Pruefung fuer Prod ueberspringen
    [switch]$Force,

    # Nur mit GitOps (Argo CD): zeigt die Aenderung am infra-Repo, ohne zu bauen, zu pushen oder zu deployen
    [switch]$DryRun
)

if ($Dev)  { $Environment = 'dev' }
if ($Prod) { $Environment = 'prod' }

# Komma-getrennte Liste in -Services ebenfalls erlauben (z. B. -Services "backend,admin")
$Services = @($Services | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ })

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
# UTF-8 ohne BOM: PowerShell 5.1 stellt sonst beim Pipen an ssh/kubectl eine BOM voran (bricht z. B. "set -euo pipefail")
$OutputEncoding = New-Object System.Text.UTF8Encoding $false

$IconRocket = [char]::ConvertFromUtf32(0x1F680)
$IconCross  = [char]::ConvertFromUtf32(0x274C)
$Dot        = [char]0x00B7

# Deployt den Schichtplan auf ein Kubernetes/K3s-Cluster:
#   - Prod: ausschliesslich ueber fertige GHCR-Images nach gruener CI + vorherigem Dev-Deploy
#   - Dev:  zieht fertige GHCR-Images ODER baut bei uncommitteten/lokalen Aenderungen automatisch
#           per podman direkt auf dem Cluster-Host, damit Aenderungen vor dem Commit testbar sind.
#
# Mit $K8sGitOpsRepo (deploy.config.ps1) laeuft der Rollout ueber Argo CD: Das Skript schreibt den Image-Tag in das
# GitOps-Repo und wartet, bis Argo CD ihn ausgerollt hat. Direkte Aenderungen im Cluster setzt Argo CD (selfHeal)
# sofort zurueck. Ohne $K8sGitOpsRepo setzt das Skript die Images direkt per kubectl (Cluster ohne Argo CD).

$ConfigFile = Join-Path $PSScriptRoot "deploy.config.ps1"
if (-not (Test-Path $ConfigFile)) {
    Write-Host "deploy.config.ps1 fehlt: Vorlage deploy.config.example.ps1 kopieren und ausfuellen." -ForegroundColor Red
    exit 1
}
. $ConfigFile

if (-not $K8sNamespaceProd)     { $K8sNamespaceProd     = "schichtplan" }
if (-not $K8sNamespaceDev)      { $K8sNamespaceDev      = "schichtplan-dev" }
if (-not $K8sImageRegistry)     { $K8sImageRegistry     = "ghcr.io/nelsstorch" }
if (-not $K8sBackendSecretProd) { $K8sBackendSecretProd = "schichtplan-backend-env" }
if (-not $K8sBackendSecretDev)  { $K8sBackendSecretDev  = "schichtplan-dev-backend-env" }

if (-not $K8sGitOpsPathProd)    { $K8sGitOpsPathProd    = "k8s/schichtplan" }
if (-not $K8sGitOpsPathDev)     { $K8sGitOpsPathDev     = "k8s/schichtplan-dev" }
if (-not $K8sArgoAppProd)       { $K8sArgoAppProd       = "app-schichtplan" }
if (-not $K8sArgoAppDev)        { $K8sArgoAppDev        = "app-schichtplan-dev" }
$UseGitOps     = [bool]$K8sGitOpsRepo
$GitOpsPath    = if ($Environment -eq 'dev') { $K8sGitOpsPathDev } else { $K8sGitOpsPathProd }
$ArgoApp       = if ($Environment -eq 'dev') { $K8sArgoAppDev } else { $K8sArgoAppProd }
$GitOpsClone   = Join-Path ([System.IO.Path]::GetTempPath()) "schichtplan-gitops-$PID"

$Namespace     = if ($Environment -eq 'dev') { $K8sNamespaceDev } else { $K8sNamespaceProd }
$BackendSecret = if ($Environment -eq 'dev') { $K8sBackendSecretDev } else { $K8sBackendSecretProd }
$Domains       = if ($Environment -eq 'dev') { @($K8sDomainsDev) } else { @($K8sDomainsProd) }
$StartTime     = Get-Date
$script:CurrentStep = "Vorbereitung"
$RollbackHint  = ""

$Dockerfiles = @{
    backend = "apps/backend/Dockerfile"
    web     = "apps/web/Dockerfile"
    landing = "apps/landing/Dockerfile"
    login   = "apps/login/Dockerfile"
    admin   = "apps/admin/Dockerfile"
    hilfe   = "hilfe/Dockerfile"
}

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
    if (-not $webhook -or $DryRun) { return }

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
    Remove-Item (Join-Path $PSScriptRoot "deploy-k8s-dev.tar.gz") -ErrorAction SilentlyContinue
    Remove-GitOpsClone
    exit 1
}

function Remove-GitOpsClone {
    if (Test-Path $GitOpsClone) { Remove-Item $GitOpsClone -Recurse -Force -ErrorAction SilentlyContinue }
}

# Schreibt den Image-Tag der gewaehlten Dienste in die Manifeste des GitOps-Repos und pusht auf main.
# Arbeitet in einem eigenen temporaeren Klon: ein lokaler Checkout des Repos bleibt unberuehrt.
# Ergebnis: $script:GitOpsCommit (voller SHA), $script:PreviousTags (bisherige Tags pro Dienst)
function Publish-GitOpsTag {
    Remove-GitOpsClone
    git -c core.autocrlf=false clone --quiet --depth 1 --branch main --config core.autocrlf=false $K8sGitOpsRepo $GitOpsClone
    if ($LASTEXITCODE -ne 0) { Stop-Deploy "GitOps-Repo konnte nicht geklont werden (Zugriff pruefen)." }

    $utf8 = New-Object System.Text.UTF8Encoding $false
    $label = if ($Services.Count -eq $AllServices.Count) { "" } else { " ($($Services -join ', '))" }
    for ($try = 1; $try -le 5; $try++) {
        $manifestDir = Join-Path $GitOpsClone $GitOpsPath
        if (-not (Test-Path $manifestDir)) { Stop-Deploy "Ordner '$GitOpsPath' fehlt im GitOps-Repo." }
        $script:PreviousTags = [ordered]@{}
        foreach ($file in Get-ChildItem $manifestDir -Filter *.yaml -File) {
            $src = [System.IO.File]::ReadAllText($file.FullName, $utf8)
            $new = $src
            foreach ($svc in $Services) {
                $pattern = "(?<=image:\s*)" + [regex]::Escape("$ImagePrefix/schichtplan-$svc") + ":(?<tag>[A-Za-z0-9._-]+)"
                $m = [regex]::Match($new, $pattern)
                if ($m.Success) {
                    if (-not $script:PreviousTags.Contains($svc)) { $script:PreviousTags[$svc] = $m.Groups['tag'].Value }
                    $new = [regex]::Replace($new, $pattern, "$ImagePrefix/schichtplan-${svc}:$ImageTag")
                }
            }
            if ($new -cne $src) { [System.IO.File]::WriteAllText($file.FullName, $new, $utf8) }
        }
        $missing = @($Services | Where-Object { -not $script:PreviousTags.Contains($_) })
        if ($missing.Count -gt 0) {
            Stop-Deploy "Kein Image '$ImagePrefix/schichtplan-<dienst>' in '$GitOpsPath' gefunden fuer: $($missing -join ', ')"
        }

        git -C $GitOpsClone --no-pager diff --quiet
        if ($LASTEXITCODE -eq 0) {
            Write-Host "GitOps-Repo steht bereits auf $ImageTag, kein Commit noetig." -ForegroundColor Yellow
            $script:GitOpsCommit = "$(git -C $GitOpsClone rev-parse HEAD)".Trim()
            return
        }
        git -C $GitOpsClone --no-pager diff --unified=0 | Where-Object { $_ -match '^[-+]\s+(- )?image:' } | ForEach-Object { Write-Host "  $_" }
        if ($DryRun) { return }

        git -C $GitOpsClone commit --quiet -a -m "chore(gitops): manueller Deploy ${Namespace}:$ImageTag$label"
        if ($LASTEXITCODE -ne 0) { Stop-Deploy "Commit im GitOps-Repo fehlgeschlagen." }
        git -C $GitOpsClone push --quiet origin HEAD:main
        if ($LASTEXITCODE -eq 0) {
            $script:GitOpsCommit = "$(git -C $GitOpsClone rev-parse HEAD)".Trim()
            Write-Host "Gepusht: $($script:GitOpsCommit.Substring(0, 12))" -ForegroundColor Green
            return
        }
        # Jemand war schneller (z. B. die CI): neuesten Stand holen und die Aenderung darauf neu anwenden
        Write-Host "Push abgelehnt, neuer Versuch auf aktuellem Stand ($try/5)..." -ForegroundColor Yellow
        git -C $GitOpsClone fetch --quiet --depth 1 origin main
        git -C $GitOpsClone reset --quiet --hard FETCH_HEAD
        Start-Sleep -Seconds 2
    }
    Stop-Deploy "Push ins GitOps-Repo ist fuenfmal fehlgeschlagen. Am Cluster wurde nichts veraendert."
}

# Wartet, bis alle Dienste im Cluster wirklich mit dem neuen Image laufen. "rollout status" allein genuegt nicht:
# Es meldet auch dann Erfolg, wenn Argo CD noch nichts uebernommen oder das Image wieder zurueckgesetzt hat.
function Wait-GitOpsRollout([int]$TimeoutMinutes = 25) {
    # Argo CD sofort nachsehen lassen (sonst bis zu einige Minuten Verzoegerung)
    Invoke-Kubectl "-n argocd annotate application $ArgoApp argocd.argoproj.io/refresh=normal --overwrite" | Out-Null
    $columns = "custom-columns=N:.metadata.name,I:.spec.template.spec.containers[0].image,G:.metadata.generation,O:.status.observedGeneration,W:.spec.replicas,U:.status.updatedReplicas,A:.status.availableReplicas,T:.status.replicas"
    $deadline = (Get-Date).AddMinutes($TimeoutMinutes)
    $lastText = ""; $badPolls = 0
    while ((Get-Date) -lt $deadline) {
        $ready = @()
        foreach ($line in @(Invoke-Kubectl "-n $Namespace get deployments --no-headers -o '$columns'")) {
            $c = @("$line".Trim() -split '\s+')
            if ($c.Count -lt 8 -or $Services -notcontains $c[0]) { continue }
            $rolledOut = $c[2] -eq $c[3] -and $c[4] -eq $c[5] -and $c[4] -eq $c[6] -and $c[4] -eq $c[7]
            if ($c[1] -ceq "$ImagePrefix/schichtplan-$($c[0]):$ImageTag" -and $rolledOut) { $ready += $c[0] }
        }
        $open = @($Services | Where-Object { $ready -notcontains $_ })
        if ($open.Count -eq 0) {
            Write-Host "  Alle Dienste laufen auf $ImageTag" -ForegroundColor Green
            return
        }
        $text = "  Bereit: $($ready.Count)/$($Services.Count), ausstehend: $($open -join ', ')"
        if ($text -ne $lastText) { Write-Host $text; $lastText = $text }

        # Fehlgeschlagener Sync, z. B. weil der Migrations-Job (PreSync) scheitert
        $op = @("$(Invoke-Kubectl "-n argocd get application $ArgoApp --no-headers -o 'custom-columns=P:.status.operationState.phase,R:.status.operationState.syncResult.revision'")".Trim() -split '\s+')
        if ($op.Count -ge 2 -and $op[0] -in @('Failed', 'Error') -and $op[1] -eq $script:GitOpsCommit) {
            Stop-Deploy "Argo CD konnte den Stand nicht ausrollen (Sync $($op[0])). Details: kubectl -n argocd describe application $ArgoApp"
        }

        # Pods mit dem neuen Image, die nicht starten: nach drei Abfragen in Folge aufgeben
        $podColumns = "custom-columns=N:.metadata.name,I:.spec.containers[0].image,R:.status.containerStatuses[*].state.waiting.reason,X:.status.initContainerStatuses[*].state.waiting.reason"
        $broken = @(Invoke-Kubectl "-n $Namespace get pods --no-headers -o '$podColumns'" |
            Where-Object { $_ -match "/schichtplan-($($Services -join '|')):$([regex]::Escape($ImageTag))\s" -and $_ -match 'CrashLoopBackOff|ImagePullBackOff|ErrImage|InvalidImageName|CreateContainerConfigError' })
        $badPolls = if ($broken.Count -gt 0) { $badPolls + 1 } else { 0 }
        if ($badPolls -ge 3) {
            $broken | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
            Stop-Deploy "Neue Pods starten nicht: $(($broken | ForEach-Object { ($_ -split '\s+')[0] }) -join ', '). $RollbackHint"
        }
        Start-Sleep -Seconds 10
    }
    Invoke-Kubectl "-n $Namespace get events --field-selector type=Warning --sort-by=.lastTimestamp" | Select-Object -Last 5 | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
    Stop-Deploy "Nach $TimeoutMinutes Minuten laufen noch nicht alle Dienste auf $ImageTag (ausstehend: $($open -join ', ')). $RollbackHint"
}

Set-Location $PSScriptRoot
$dirty        = @(git status --porcelain 2>$null | Where-Object { $_ -notmatch 'next-env\.d\.ts$' })
$commit       = git log --oneline -1 2>$null
$revisionFull = git rev-parse HEAD 2>$null
$sha12        = if ($revisionFull -and $revisionFull.Length -ge 12) { $revisionFull.Substring(0, 12) } else { "" }
$DeployedBy   = git config user.name 2>$null
if (-not $DeployedBy) { $DeployedBy = $env:USERNAME }

# Bei dev automatisch auf LocalBuild wechseln, wenn lokale/uncommittete Aenderungen vorliegen
$UseLocalBuild = $false
if ($Environment -eq 'dev' -and -not $UseLatest -and -not $Tag) {
    $remoteHead = git rev-parse origin/main 2>$null
    if ($LocalBuild -or $dirty.Count -gt 0 -or ($remoteHead -and $remoteHead -ne $revisionFull)) {
        $UseLocalBuild = $true
    }
} elseif ($Environment -eq 'prod' -and $LocalBuild) {
    Stop-Deploy "-LocalBuild ist nur fuer dev erlaubt. Prod verwendet immer geprüfte GHCR-Images."
}

# Bei LocalBuild ohne explizites -Services nur die betroffenen Dienste bauen (spart viel Zeit)
$AllServices = @('backend', 'web', 'landing', 'login', 'admin', 'hilfe')
if ($UseLocalBuild -and -not $PSBoundParameters.ContainsKey('Services')) {
    $changed = @($dirty | ForEach-Object { ($_.Substring(3) -split ' -> ')[-1].Trim('"') })
    if ($remoteHead -and $remoteHead -ne $revisionFull) {
        $changed += @(git diff --name-only "origin/main...HEAD" 2>$null)
    }
    $affected = New-Object System.Collections.Generic.HashSet[string]
    foreach ($f in ($changed | Where-Object { $_ } | Sort-Object -Unique)) {
        $f = $f -replace '\\', '/'
        switch -Regex ($f) {
            '^apps/(backend|web|landing|login|admin)/'                        { [void]$affected.Add($Matches[1]); break }
            '^hilfe/'                                                         { [void]$affected.Add('hilfe'); break }
            '^packages/ui/'                                                   { 'web', 'landing', 'login', 'admin' | ForEach-Object { [void]$affected.Add($_) }; break }
            '^packages/shared/src/(constants|organizations)\.ts$'            { $AllServices | ForEach-Object { [void]$affected.Add($_) }; break }
            '^packages/(shared|i18n)/'                                        { 'backend', 'web', 'landing', 'login', 'admin' | ForEach-Object { [void]$affected.Add($_) }; break }
            '^(package\.json|package-lock\.json|tsconfig[^/]*\.json)$'        { $AllServices | ForEach-Object { [void]$affected.Add($_) }; break }
            '^(docs|k8s|\.github|scripts|e2e|tests?)/|^deploy|\.md$|^\.[^/]+$' { break }
            '^(biome\.json|biome-plugins/|cevi-schichtplan\.ch\.zone)'        { break }
            default                                                           { $AllServices | ForEach-Object { [void]$affected.Add($_) } }
        }
    }
    $Services = @($AllServices | Where-Object { $affected.Contains($_) })
    if ($Services.Count -eq 0) {
        Write-Host "Keine Aenderungen an Diensten erkannt, nichts zu bauen. Alles erzwingen: -Services $($AllServices -join ',')" -ForegroundColor Yellow
        exit 0
    }
    Write-Host "Automatisch erkannte Dienste: $($Services -join ', ') (alle bauen: -Services $($AllServices -join ','))" -ForegroundColor Yellow
}

if ($UseLocalBuild) {
    # Mit GitOps denselben Image-Namen wie die GHCR-Images: So findet die CI die Zeile beim naechsten Deploy wieder.
    # Das Image wird nicht hochgeladen, es liegt nur auf dem Build-Node (imagePullPolicy: IfNotPresent).
    $ImagePrefix = if ($UseGitOps) { $K8sImageRegistry } else { "docker.io/library" }
    $ImageTag    = "dev-$(Get-Date -Format yyyyMMdd-HHmmss)"
    $PullPolicy  = "IfNotPresent"
} else {
    $ImagePrefix = $K8sImageRegistry
    $ImageTag    = if ($Tag) { $Tag } elseif ($UseLatest -or -not $sha12) { "latest" } else { $sha12 }
    $PullPolicy  = "Always"
}

Write-Host "Kubernetes-Deploy nach $Environment (Namespace: $Namespace, Modus: $(if ($UseLocalBuild) { 'LocalBuild -> K3s' } else { 'GHCR' }), Tag: $ImageTag)" -ForegroundColor Cyan
Write-Host "Dienste: $($Services -join ', ')"
if ($commit) { Write-Host "Stand: $commit" }
if ($dirty.Count -gt 0) {
    Write-Host "Lokale Aenderungen: $($dirty.Count) Datei(en) werden mitgebaut." -ForegroundColor Yellow
}

if ($UseGitOps) {
    Write-Host "Rollout: ueber Argo CD ($ArgoApp, $GitOpsPath)$(if ($DryRun) { ' - PROBELAUF, es wird nichts veraendert' })"
    if ($ImageTag -eq 'latest') { Stop-Deploy "Mit Argo CD braucht es einen festen Tag: -UseLatest wird nicht unterstuetzt, stattdessen -Tag <sha> verwenden." }
    if ($SkipMigrate) { Write-Host "Hinweis: -SkipMigrate wirkt mit Argo CD nicht, die Migration steckt in den Manifesten." -ForegroundColor Yellow }
} elseif ($DryRun) {
    Stop-Deploy "-DryRun gibt es nur mit GitOps (`$K8sGitOpsRepo in deploy.config.ps1)."
}
# Lokal gebaute Images liegen nur auf dem Build-Node und sind ungeprueft: nie auf Prod, auch nicht mit -Force
if ($Environment -eq 'prod' -and $ImageTag -match '^dev-') { Stop-Deploy "'$ImageTag' ist ein lokaler Dev-Build und darf nicht auf Prod." }

# 1. Voraussetzungen pruefen (Prod: strikt CI + GHCR + Dev-Sperre; Dev-GHCR: CI + GHCR)
# Dev mit explizitem -Tag (z. B. Zurueckwechseln) braucht keine CI-Pruefung des aktuellen Commits
if (-not $UseLocalBuild -and -not $Force -and $ImageTag -ne 'latest' -and -not ($Environment -eq 'dev' -and $Tag)) {
    Step "1. Voraussetzungen pruefen (Git, CI, GHCR-Images, Dev-Stand)"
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

    if ($Environment -eq 'prod') {
        $devHistory = @(Invoke-Kubectl "-n $K8sNamespaceDev get configmap schichtplan-deploy-history -o jsonpath='{.data.revisions}'" 2>$null) -join "`n"
        $devRevs = @($devHistory -split '\r?\n' | ForEach-Object { $_.Trim() } | Where-Object { $_ })
        $devCurrentImg = "$(Invoke-Kubectl "-n $K8sNamespaceDev get deployment backend -o jsonpath='{.spec.template.spec.containers[0].image}'" 2>$null)".Trim()
        $onDev = ($devRevs -contains $ImageTag) -or ($devCurrentImg -match ":$([regex]::Escape($ImageTag))$")
        if (-not $onDev) {
            Stop-Deploy "Dieser Stand ($ImageTag) lief noch nie auf Dev ($K8sNamespaceDev). Zuerst .\deploy-k8s.ps1 -dev ausfuehren und dort pruefen. (Notfall: -Force)"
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

$ManagedBy = "$(Invoke-Kubectl "-n $Namespace get deployment $($Services[0]) --no-headers -o 'custom-columns=A:.metadata.annotations.argocd\.argoproj\.io/tracking-id'")".Trim()
$ManagedByArgo = $ManagedBy -and $ManagedBy -ne '<none>'
if ($ManagedByArgo -and -not $UseGitOps) {
    Stop-Deploy "Argo CD verwaltet '$Namespace' und wuerde direkte Aenderungen sofort zuruecksetzen. `$K8sGitOpsRepo in deploy.config.ps1 setzen (siehe deploy.config.example.ps1)."
}
if ($UseGitOps -and -not $ManagedByArgo) {
    Stop-Deploy "`$K8sGitOpsRepo ist gesetzt, aber '$Namespace' wird nicht von Argo CD verwaltet."
}

if ($DryRun) {
    Step "Probelauf: Aenderungen im GitOps-Repo"
    Publish-GitOpsTag
    Remove-GitOpsClone
    Write-Host "`nProbelauf beendet, nichts veraendert." -ForegroundColor Green
    exit 0
}

# LocalBuild-Images liegen nur auf dem Build-Node: Pods muessen dort laufen
$BuildNodeName = if ($UseLocalBuild -and $K8sSshHost) { "$(ssh -n $K8sSshHost "hostname" 2>$null)".Trim() } else { "" }
if ($UseGitOps -and $UseLocalBuild) {
    $pinned = @(Invoke-Kubectl "-n $Namespace get deployments --no-headers -o 'custom-columns=N:.metadata.name,H:.spec.template.spec.nodeSelector.kubernetes\.io/hostname'")
    foreach ($svc in $Services) {
        if (-not ($pinned | Where-Object { $_ -match "^$svc\s+$([regex]::Escape($BuildNodeName))\s*$" })) {
            Stop-Deploy "deployment/$svc ist im GitOps-Repo nicht auf den Build-Node '$BuildNodeName' festgelegt (nodeSelector). Ein lokaler Build waere dort nicht verfuegbar."
        }
    }
}

# 2b. Optionaler LocalBuild fuer Dev direkt auf dem K3s-Host (mit podman -> k3s ctr)
if ($UseLocalBuild) {
    if (-not $K8sSshHost) {
        Stop-Deploy "Fuer LocalBuild muss `$K8sSshHost in deploy.config.ps1 gesetzt sein."
    }
    Step "2b. Lokalen Stand packen, auf K3s-Host bauen und importieren"
    $ArchivePath = Join-Path $PSScriptRoot "deploy-k8s-dev.tar.gz"
    # Fester Pfad: aus Git Bash gestartet laege sonst GNU tar zuerst im PATH, das keine Laufwerkspfade (C:\) versteht
    & "$env:SystemRoot\System32\tar.exe" --exclude="node_modules" --exclude=".git" --exclude="dist" --exclude="out" --exclude=".next" --exclude=".env*" --exclude="backups" --exclude="*.dump" --exclude="*.sql.gz" --exclude="test-results" --exclude="playwright-report" --exclude=".turbo" --exclude="coverage" --exclude=".claude" --exclude="deploy.config.ps1" --exclude="deploy.config.sh" --exclude="deploy-k8s-dev.tar.gz" --exclude="deploy.tar.gz" -czf $ArchivePath .
    if ($LASTEXITCODE -ne 0) { Stop-Deploy "Archiv konnte nicht erstellt werden." }

    ssh -n $K8sSshHost "rm -rf /tmp/schichtplan-dev-build && mkdir -p /tmp/schichtplan-dev-build"
    scp -q $ArchivePath "${K8sSshHost}:/tmp/schichtplan-dev-build/src.tar.gz"
    Remove-Item $ArchivePath -ErrorAction SilentlyContinue
    if ($LASTEXITCODE -ne 0) { Stop-Deploy "Upload auf $K8sSshHost fehlgeschlagen." }

    $svcPairs = ($Services | ForEach-Object { "${_}:$($Dockerfiles[$_])" }) -join " "
    $parallel = if ($K8sLocalBuildParallel) { [int]$K8sLocalBuildParallel } else { 3 }
    # Bis zu $parallel Dienste gleichzeitig bauen; Logs pro Dienst, ausfuehrlich nur bei Fehlern.
    # nice + ionice best-effort (nicht idle), damit Prod Vorrang hat, der Build aber nicht verhungert.
    $buildScript = @'
set -euo pipefail
B=/tmp/schichtplan-dev-build
trap 'rm -rf "$B"' EXIT
cd "$B"
tar --warning=no-unknown-keyword -xzf src.tar.gz
rm -f src.tar.gz
mkdir -p "$B/.logs"
TAG='__TAG__'
MAX=__MAX__

build_one() {
  local svc="$1" df="$2" img="__PREFIX__/schichtplan-$1:__TAG__" start=$SECONDS rc=0
  echo "  -> $svc: Build gestartet"
  {
    nice -n 10 ionice -c 2 -n 7 podman build --format docker -f "$df" --build-arg "APP_REVISION=$TAG" -t "$img" . &&
    podman save "$img" | nice -n 10 ionice -c 2 -n 7 k3s ctr images import --no-unpack - >/dev/null
  } > "$B/.logs/$svc.log" 2>&1 && rc=0 || rc=$?
  podman rmi "$img" >/dev/null 2>&1 || true
  echo "$rc" > "$B/.logs/$svc.rc"
  if [ "$rc" -eq 0 ]; then
    echo "  OK $svc gebaut und importiert ($((SECONDS - start)) s)"
  else
    echo "  FEHLER $svc (Exit $rc, $((SECONDS - start)) s)"
  fi
}

for pair in __PAIRS__; do
  while [ "$(jobs -rp | wc -l)" -ge "$MAX" ]; do sleep 2; done
  build_one "${pair%%:*}" "${pair#*:}" &
done
wait

failed=0
for pair in __PAIRS__; do
  svc="${pair%%:*}"
  if [ "$(cat "$B/.logs/$svc.rc" 2>/dev/null || echo 1)" != "0" ]; then
    failed=1
    echo "===== Build-Log $svc (letzte 80 Zeilen) ====="
    tail -n 80 "$B/.logs/$svc.log" 2>/dev/null || true
  fi
done
# Alte, unbenutzte Zwischen-Images aufraeumen (Build-Cache der letzten 7 Tage bleibt)
podman image prune -f --filter until=168h >/dev/null 2>&1 || true
exit $failed
'@
    $buildScript = $buildScript.Replace('__TAG__', $ImageTag).Replace('__PREFIX__', $ImagePrefix).Replace('__MAX__', "$parallel").Replace('__PAIRS__', $svcPairs)
    Write-Host "Baue $($Services.Count) Dienst(e), bis zu $parallel parallel..."
    ($buildScript -replace "`r`n", "`n") | ssh $K8sSshHost "tr -d '\r' | sed 's/\xEF\xBB\xBF//g' | bash -s"
    if ($LASTEXITCODE -ne 0) { Stop-Deploy "Podman-Build/Import auf $K8sSshHost fehlgeschlagen." }
}

# 3. Prisma-Migrationen vor dem Rollout ausfuehren (nur wenn backend dabei ist)
$BackendImage = "${ImagePrefix}/schichtplan-backend:${ImageTag}"
$JobNodeSelector = if ($BuildNodeName) { "`n      nodeSelector:`n        kubernetes.io/hostname: $BuildNodeName" } else { "" }
if ($UseGitOps) {
    # Migrationen laufen ueber die Manifeste (Dev: initContainer im Backend, Prod: PreSync-Job).
    # Scheitern sie, bleiben die bisherigen Pods in Betrieb.
} elseif (-not $SkipMigrate -and ($Services -contains 'backend')) {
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
  activeDeadlineSeconds: 300
  ttlSecondsAfterFinished: 300
  template:
    spec:
      restartPolicy: Never$JobNodeSelector
      containers:
        - name: migrate
          image: $BackendImage
          imagePullPolicy: $PullPolicy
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
    Write-Host "Prisma-Migrationen uebersprungen." -ForegroundColor Yellow
}

# 4. Deployments aktualisieren und ausrollen
if ($UseGitOps) {
    Step "4. Image-Tag ins GitOps-Repo schreiben ($ImageTag)"
    Publish-GitOpsTag
    Remove-GitOpsClone
    $prev = @($PreviousTags.Values | Where-Object { $_ -ne $ImageTag } | Sort-Object -Unique)
    if ($prev.Count -eq 1) {
        $RollbackHint = "Zuruecksetzen: .\deploy-k8s.ps1 -$Environment -Tag $($prev[0]) -Services $($Services -join ',')$(if ($Environment -eq 'prod') { ' -Force' })"
    } elseif ($prev.Count -gt 1) {
        $RollbackHint = "Zuruecksetzen: Commit $($GitOpsCommit.Substring(0, 12)) im GitOps-Repo mit git revert rueckgaengig machen"
    }

    Step "5. Warte auf Argo CD und Rollout"
    Wait-GitOpsRollout

    # Der Freigabe-PR der CI fuer denselben Stand ist damit erledigt
    if ($Environment -eq 'prod' -and $Services.Count -eq $AllServices.Count -and $K8sGitOpsRepo -match 'github\.com[:/](.+?)(\.git)?$' -and (Get-Command gh -ErrorAction SilentlyContinue)) {
        $infraRepo = $Matches[1]
        $prJson = gh pr list -R $infraRepo --head promote/schichtplan-prod --state open --json number,title 2>$null
        $pr = if ($prJson) { @($prJson | ConvertFrom-Json) | Where-Object { $_.title -match [regex]::Escape("($ImageTag)") } | Select-Object -First 1 }
        if ($pr) { gh pr close $pr.number -R $infraRepo --comment "Bereits manuell ausgerollt mit deploy-k8s.ps1 ($GitOpsCommit)." 2>$null | Out-Null }
    }
} else {
    Step "4. Deployments in '$Namespace' aktualisieren ($ImageTag)"
    foreach ($svc in $Services) {
        $img = "${ImagePrefix}/schichtplan-${svc}:${ImageTag}"
        Write-Host "  -> $svc = $img"
        Invoke-Kubectl "-n $Namespace set image deployment/$svc $svc=$img" | Out-Null
        if ($LASTEXITCODE -ne 0) { Stop-Deploy "Image-Update fuer deployment/$svc fehlgeschlagen." }
        if ($BuildNodeName) {
            $nsPatch = "{`"spec`":{`"template`":{`"spec`":{`"nodeSelector`":{`"kubernetes.io/hostname`":`"$BuildNodeName`"}}}}}"
            $nsB64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($nsPatch))
            Invoke-Kubectl "-n $Namespace patch deployment/$svc --type=strategic -p `"`$(echo $nsB64 | base64 -d)`"" | Out-Null
        }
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
}

# Deployte Revision in ConfigMap schichtplan-deploy-history festhalten (nur bei echten Commit-Tags fuer Dev-Sperre)
if (-not $UseLocalBuild) {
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
}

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
    @{ name = "Rollback";  value = $(if ($UseGitOps) { $RollbackHint } else { "``kubectl -n $Namespace rollout undo deployment/backend deployment/web deployment/landing deployment/login deployment/admin deployment/hilfe``" }); inline = $false }
)
if ($Warnings.Count -gt 0) {
    $fields += @{ name = "Warnungen"; value = ($Warnings -join "`n"); inline = $false }
}
$color = if ($Warnings.Count -gt 0) { 15105570 } else { 3066993 }
Send-DiscordNotification -title "$IconRocket K8s-Deployment erfolgreich ($Environment)" -description "**Stand:** ``$commit``$(if ($dirty.Count -gt 0) { "`n**Hinweis:** $($dirty.Count) uncommittete Datei(en) (LocalBuild)" })" -color $color -fields $fields
