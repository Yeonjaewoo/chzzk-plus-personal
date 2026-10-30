<#
.SYNOPSIS
치즈 플러스(Cheese Plus)의 최신 릴리스 zip을 내려받아 Chrome/Edge/Whale에
로드된 압축해제 확장 폴더를 갱신한다.

.DESCRIPTION
- latest 릴리스의 chzzk-plus-extension.zip 을 GitHub CLI 또는 GitHub API로 받는다.
- 브라우저 Preferences 에서 location=4(압축해제) 확장 폴더를 찾는다.
- 기존 폴더를 백업한 뒤 새 빌드로 미러링하고 build-info.json/manifest.json 을 검증한다.
- 2.1.0 이상이 이미 실행 중이면 확장이 1분 이내에 스스로 다시 로드한다.
- 2.0.9 에서 처음 올리는 경우에는 chrome://extensions 에서 한 번 새로고침해야 한다.

.EXAMPLE
.\update-extension.cmd

.EXAMPLE
.\update-extension.ps1 -ExtensionPath "C:\CheesePlus\dist"

.EXAMPLE
.\update-extension.ps1 -ArchivePath "C:\Downloads\chzzk-plus-extension.zip"

.EXAMPLE
.\update-extension.ps1 -AllProfiles
#>
[CmdletBinding()]
param(
    [string]$ExtensionPath = '',
    [string]$ArchivePath = '',
    [string]$Token = '',
    [switch]$AllProfiles,
    [switch]$NoBackup,
    [switch]$Force
)

$ErrorActionPreference = 'Stop'

try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    $OutputEncoding = [System.Text.Encoding]::UTF8
} catch {
    # 콘솔 인코딩을 바꿀 수 없어도 업데이트 자체는 계속한다.
}

try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
} catch {
    # TLS 1.2 를 강제할 수 없는 환경은 운영체제 기본값을 따른다.
}

$Repo = 'Yeonjaewoo/chzzk-plus-personal'
$AssetName = 'chzzk-plus-extension.zip'
$NamePattern = '치즈 플러스|Cheese Plus'
$TempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('cheese-plus-update-' + [Guid]::NewGuid().ToString('N'))
$BackupBase = $env:LOCALAPPDATA
if ([string]::IsNullOrWhiteSpace($BackupBase)) {
    $BackupBase = [System.IO.Path]::GetTempPath()
}
$BackupRoot = Join-Path $BackupBase 'CheesePlusUpdater\backups'

function Write-Step {
    param([string]$Message)
    Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Ok {
    param([string]$Message)
    Write-Host "[OK] $Message" -ForegroundColor Green
}

function Write-Warn {
    param([string]$Message)
    Write-Host "[!] $Message" -ForegroundColor Yellow
}

function Read-JsonFile {
    param([string]$Path)
    $text = [System.IO.File]::ReadAllText($Path, [System.Text.Encoding]::UTF8)
    return ($text | ConvertFrom-Json)
}

function Read-JsonSafe {
    param([string]$Path)
    if ([string]::IsNullOrWhiteSpace($Path) -or -not (Test-Path -LiteralPath $Path)) {
        return $null
    }

    try {
        $stream = [System.IO.File]::Open(
            $Path,
            [System.IO.FileMode]::Open,
            [System.IO.FileAccess]::Read,
            [System.IO.FileShare]::ReadWrite
        )
        try {
            $reader = New-Object System.IO.StreamReader -ArgumentList $stream, ([System.Text.Encoding]::UTF8)
            try {
                $text = $reader.ReadToEnd()
            } finally {
                $reader.Dispose()
            }
        } finally {
            $stream.Dispose()
        }

        if ([string]::IsNullOrWhiteSpace($text)) {
            return $null
        }
        return ($text | ConvertFrom-Json)
    } catch {
        return $null
    }
}

function Normalize-TargetPath {
    param([string]$Path)
    if ([string]::IsNullOrWhiteSpace($Path)) {
        return ''
    }

    $value = [Environment]::ExpandEnvironmentVariables($Path.Trim())
    $value = $value -replace '/', '\'
    if ($value.StartsWith('\\?\')) {
        $value = $value.Substring(4)
    }

    try {
        $value = [System.IO.Path]::GetFullPath($value)
    } catch {
        # 이미 절대 경로가 아니면 아래에서 그대로 사용한다.
    }

    if ($value.Length -gt 3) {
        $value = $value.TrimEnd('\')
    }
    return $value
}

function Get-ExtensionSettingsFromFile {
    param(
        [string]$Path,
        [string]$Browser,
        [string]$Profile
    )

    $preferences = Read-JsonSafe -Path $Path
    if ($null -eq $preferences -or $null -eq $preferences.extensions -or $null -eq $preferences.extensions.settings) {
        return @()
    }

    $items = @()
    foreach ($property in $preferences.extensions.settings.PSObject.Properties) {
        $setting = $property.Value
        if ($null -eq $setting) {
            continue
        }

        $location = 0
        try {
            $location = [int]$setting.location
        } catch {
            $location = 0
        }
        if ($location -ne 4) {
            continue
        }

        $pathValue = [string]$setting.path
        if ([string]::IsNullOrWhiteSpace($pathValue)) {
            continue
        }

        $name = ''
        $version = ''
        if ($null -ne $setting.manifest) {
            if ($null -ne $setting.manifest.name) {
                $name = [string]$setting.manifest.name
            }
            if ($null -ne $setting.manifest.version) {
                $version = [string]$setting.manifest.version
            }
        }

        $items += [PSCustomObject]@{
            Browser = $Browser
            Profile = $Profile
            Id      = $property.Name
            Name    = $name
            Version = $version
            Path    = (Normalize-TargetPath $pathValue)
        }
    }

    return $items
}

function Get-CheesePlusInstallations {
    $roots = @(
        [PSCustomObject]@{ Browser = 'Chrome'; Path = (Join-Path $env:LOCALAPPDATA 'Google\Chrome\User Data') },
        [PSCustomObject]@{ Browser = 'Edge'; Path = (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data') },
        [PSCustomObject]@{ Browser = 'Whale'; Path = (Join-Path $env:LOCALAPPDATA 'Naver\Naver Whale\User Data') }
    )

    $results = @()
    foreach ($root in $roots) {
        if (-not (Test-Path -LiteralPath $root.Path)) {
            continue
        }

        $profiles = @(Get-ChildItem -LiteralPath $root.Path -Directory -ErrorAction SilentlyContinue)
        foreach ($profile in $profiles) {
            foreach ($fileName in @('Preferences', 'Secure Preferences')) {
                $preferencesPath = Join-Path $profile.FullName $fileName
                if (-not (Test-Path -LiteralPath $preferencesPath)) {
                    continue
                }
                $results += @(Get-ExtensionSettingsFromFile -Path $preferencesPath -Browser $root.Browser -Profile $profile.Name)
            }
        }
    }

    return $results
}

function Get-InstalledBuildId {
    param([string]$Path)
    $infoPath = Join-Path $Path 'build-info.json'
    if (-not (Test-Path -LiteralPath $infoPath)) {
        return ''
    }

    try {
        $info = Read-JsonFile -Path $infoPath
        return [string]$info.buildId
    } catch {
        return ''
    }
}

function Assert-ExtensionTarget {
    param([string]$Path)

    if ([string]::IsNullOrWhiteSpace($Path) -or -not (Test-Path -LiteralPath $Path -PathType Container)) {
        throw "확장 폴더를 찾을 수 없습니다: $Path"
    }

    $manifestPath = Join-Path $Path 'manifest.json'
    if (-not (Test-Path -LiteralPath $manifestPath)) {
        throw "manifest.json 이 없습니다: $Path"
    }

    $manifest = Read-JsonFile -Path $manifestPath
    if ([string]$manifest.name -notmatch $NamePattern) {
        throw "치즈 플러스 확장 폴더가 아닙니다: $Path (name=$($manifest.name))"
    }

    if ((Test-Path -LiteralPath (Join-Path $Path '.git')) -or (Test-Path -LiteralPath (Join-Path $Path 'src'))) {
        throw "소스 저장소 폴더로 보입니다. chrome://extensions 에 로드한 dist 폴더를 -ExtensionPath 로 지정하세요: $Path"
    }

    return $manifest
}

function Assert-UpdaterOutsideTarget {
    param([string]$Target)

    if ([string]::IsNullOrWhiteSpace($PSCommandPath)) {
        return
    }

    $targetFull = [System.IO.Path]::GetFullPath($Target).TrimEnd('\') + '\'
    $scriptFull = [System.IO.Path]::GetFullPath($PSCommandPath)
    if ($scriptFull.StartsWith($targetFull, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "업데이터 스크립트가 확장 폴더 안에 있습니다. update-extension.cmd/.ps1 을 다른 폴더로 옮긴 뒤 실행하세요: $scriptFull"
    }
}

function Select-Targets {
    param(
        [object[]]$Items,
        [switch]$All
    )

    if ($Items.Count -eq 0) {
        throw '설치된 치즈 플러스 확장을 찾지 못했습니다.'
    }
    if ($Items.Count -eq 1) {
        return @($Items[0])
    }

    Write-Host '여러 프로필에서 치즈 플러스를 찾았습니다.'
    for ($index = 0; $index -lt $Items.Count; $index++) {
        Write-Host ("  [{0}] {1} / {2} - {3} (v{4})" -f ($index + 1), $Items[$index].Browser, $Items[$index].Profile, $Items[$index].Path, $Items[$index].Version)
    }

    if ($All) {
        return $Items
    }

    $answer = Read-Host '업데이트할 번호를 입력하세요 (기본 1, 전체는 A)'
    if ([string]::IsNullOrWhiteSpace($answer)) {
        return @($Items[0])
    }
    if ($answer -match '^[aA]$') {
        return $Items
    }

    $selected = 0
    if ([int]::TryParse($answer, [ref]$selected) -and $selected -ge 1 -and $selected -le $Items.Count) {
        return @($Items[$selected - 1])
    }
    throw "잘못된 선택입니다: $answer"
}

function Invoke-Robocopy {
    param(
        [string]$Source,
        [string]$Destination,
        [switch]$Mirror
    )

    $arguments = @($Source, $Destination, '/E', '/R:1', '/W:1', '/COPY:DAT', '/NFL', '/NDL', '/NJH', '/NJS', '/NP')
    if ($Mirror) {
        $arguments = @($Source, $Destination, '/MIR', '/R:1', '/W:1', '/COPY:DAT', '/NFL', '/NDL', '/NJH', '/NJS', '/NP')
    }

    & robocopy @arguments | Out-Null
    return $LASTEXITCODE
}

function Install-Release {
    param(
        [string]$Staging,
        [string]$Target,
        [string]$BackupDirectory,
        [switch]$SkipBackup,
        [object]$ExpectedBuildInfo
    )

    $backupPath = ''
    if (-not $SkipBackup) {
        $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
        $suffix = [Guid]::NewGuid().ToString('N').Substring(0, 6)
        $backupPath = Join-Path $BackupDirectory ("{0}-{1}" -f $stamp, $suffix)
        New-Item -ItemType Directory -Path $backupPath -Force | Out-Null

        Write-Step "기존 빌드 백업: $backupPath"
        $backupCode = Invoke-Robocopy -Source $Target -Destination $backupPath -Mirror
        if ($backupCode -ge 8) {
            throw "백업 실패 (robocopy $backupCode)"
        }
    }

    try {
        Write-Step "새 빌드 파일 복사: $Target"
        $copyCode = Invoke-Robocopy -Source $Staging -Destination $Target -Mirror
        if ($copyCode -ge 8) {
            throw "파일 복사 실패 (robocopy $copyCode)"
        }

        $installedInfo = Read-JsonFile -Path (Join-Path $Target 'build-info.json')
        $installedManifest = Read-JsonFile -Path (Join-Path $Target 'manifest.json')
        if ([string]$installedInfo.buildId -ne [string]$ExpectedBuildInfo.buildId) {
            throw 'build-info.json 검증에 실패했습니다.'
        }
        if ([string]$installedManifest.version -ne [string]$ExpectedBuildInfo.version) {
            throw 'manifest.json 버전 검증에 실패했습니다.'
        }

        Write-Ok "설치 검증 완료: v$($ExpectedBuildInfo.version) / $($ExpectedBuildInfo.buildId)"
        return $backupPath
    } catch {
        if (-not [string]::IsNullOrWhiteSpace($backupPath) -and (Test-Path -LiteralPath $backupPath)) {
            Write-Warn '업데이트 실패. 백업에서 복원합니다...'
            $restoreCode = Invoke-Robocopy -Source $backupPath -Destination $Target -Mirror
            if ($restoreCode -ge 8) {
                Write-Warn "복원도 실패했습니다. 백업을 직접 복사하세요: $backupPath"
            } else {
                Write-Warn '복원 완료.'
            }
        }
        throw
    }
}

function Remove-OldBackups {
    param(
        [string]$Root,
        [int]$Keep = 5
    )

    if (-not (Test-Path -LiteralPath $Root)) {
        return
    }

    $directories = @(Get-ChildItem -LiteralPath $Root -Directory -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending)
    if ($directories.Count -le $Keep) {
        return
    }

    $directories | Select-Object -Skip $Keep | ForEach-Object {
        Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction SilentlyContinue
    }
}

function Download-ReleaseArchive {
    param(
        [string]$Destination,
        [string]$ApiToken
    )

    New-Item -ItemType Directory -Path $Destination -Force | Out-Null
    $assetPath = Join-Path $Destination $AssetName

    $gh = Get-Command gh -ErrorAction SilentlyContinue
    if ($null -ne $gh) {
        Write-Step 'GitHub CLI 로 최신 릴리스 다운로드'
        try {
            & $gh.Source release download -R $Repo -p $AssetName -D $Destination --clobber
            if ($LASTEXITCODE -eq 0 -and (Test-Path -LiteralPath $assetPath)) {
                return $assetPath
            }
        } catch {
            # 아래 latest 태그 경로로 재시도
        }
        try {
            & $gh.Source release download latest -R $Repo -p $AssetName -D $Destination --clobber
            if ($LASTEXITCODE -eq 0 -and (Test-Path -LiteralPath $assetPath)) {
                return $assetPath
            }
        } catch {
            # 아래 GitHub API 경로로 재시도한다.
        }
        Write-Warn 'gh 다운로드에 실패해 GitHub API 로 재시도합니다.'
    }

    $authToken = $ApiToken
    if ([string]::IsNullOrWhiteSpace($authToken)) {
        $authToken = $env:GH_TOKEN
    }
    if ([string]::IsNullOrWhiteSpace($authToken)) {
        $authToken = $env:GITHUB_TOKEN
    }
    if ([string]::IsNullOrWhiteSpace($authToken)) {
        throw "GitHub 인증이 필요합니다. 'gh auth login' 을 실행하거나 GH_TOKEN 환경 변수를 설정하세요."
    }

    $headers = @{
        Authorization = "Bearer $authToken"
        Accept        = 'application/vnd.github+json'
        'User-Agent'  = 'cheese-plus-updater'
    }

    Write-Step 'GitHub API 로 최신 릴리스 조회'
    try {
        $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest" -Headers $headers -UseBasicParsing
    } catch {
        $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/tags/latest" -Headers $headers -UseBasicParsing
    }
    $asset = @($release.assets) | Where-Object { $_.name -eq $AssetName } | Select-Object -First 1
    if ($null -eq $asset) {
        throw "릴리스에서 $AssetName 을 찾지 못했습니다."
    }

    Write-Step '릴리스 zip 다운로드'
    $downloadHeaders = @{
        Authorization = "Bearer $authToken"
        Accept        = 'application/octet-stream'
        'User-Agent'  = 'cheese-plus-updater'
    }

    try {
        Invoke-WebRequest -Uri $asset.url -Headers $downloadHeaders -OutFile $assetPath -UseBasicParsing
    } catch {
        Write-Warn 'Invoke-WebRequest 실패. curl.exe 로 재시도합니다.'
        & curl.exe -fL -H "Authorization: Bearer $authToken" -H 'Accept: application/octet-stream' -o $assetPath $asset.url
        if ($LASTEXITCODE -ne 0) {
            throw 'zip 다운로드에 실패했습니다.'
        }
    }

    if (-not (Test-Path -LiteralPath $assetPath)) {
        throw 'zip 다운로드 결과가 없습니다.'
    }
    return $assetPath
}

function Expand-ReleaseArchive {
    param(
        [string]$Archive,
        [string]$Destination
    )

    New-Item -ItemType Directory -Path $Destination -Force | Out-Null
    try {
        Add-Type -AssemblyName System.IO.Compression.FileSystem
        [System.IO.Compression.ZipFile]::ExtractToDirectory($Archive, $Destination)
    } catch {
        throw "zip 압축 해제에 실패했습니다: $($_.Exception.Message)"
    }

    if (Test-Path -LiteralPath (Join-Path $Destination 'manifest.json')) {
        return $Destination
    }

    $directories = @(Get-ChildItem -LiteralPath $Destination -Directory -ErrorAction SilentlyContinue)
    if ($directories.Count -eq 1 -and (Test-Path -LiteralPath (Join-Path $directories[0].FullName 'manifest.json'))) {
        return $directories[0].FullName
    }

    throw 'zip 안에 manifest.json 이 없습니다.'
}

function Get-ReleaseBuildInfo {
    param([string]$Staging)

    $manifest = Read-JsonFile -Path (Join-Path $Staging 'manifest.json')
    if ([string]$manifest.name -notmatch $NamePattern) {
        throw "릴리스 manifest 이름이 다릅니다: $($manifest.name)"
    }

    $buildInfoPath = Join-Path $Staging 'build-info.json'
    if (-not (Test-Path -LiteralPath $buildInfoPath)) {
        throw '릴리스에 build-info.json 이 없습니다. 2.1.0 이상 릴리스인지 확인하세요.'
    }

    $buildInfo = Read-JsonFile -Path $buildInfoPath
    if ([string]::IsNullOrWhiteSpace([string]$buildInfo.buildId)) {
        throw '릴리스 build-info.json 에 buildId 가 없습니다.'
    }
    if ([string]$buildInfo.version -ne [string]$manifest.version) {
        throw "릴리스 버전이 맞지 않습니다: manifest=$($manifest.version), build-info=$($buildInfo.version)"
    }

    return [PSCustomObject]@{
        Manifest  = $manifest
        BuildInfo = $buildInfo
    }
}

New-Item -ItemType Directory -Path $TempRoot -Force | Out-Null

try {
    Write-Host ''
    Write-Host '치즈 플러스 자동 업데이터' -ForegroundColor Cyan
    Write-Host ''

    if (-not (Get-Command robocopy -ErrorAction SilentlyContinue)) {
        throw 'robocopy 를 찾지 못했습니다. Windows 기본 도구가 있는지 확인하세요.'
    }

    if ([string]::IsNullOrWhiteSpace($ArchivePath)) {
        $archive = Download-ReleaseArchive -Destination (Join-Path $TempRoot 'download') -ApiToken $Token
    } else {
        $archive = Normalize-TargetPath $ArchivePath
        if (-not (Test-Path -LiteralPath $archive)) {
            throw "지정한 zip 파일이 없습니다: $archive"
        }
    }

    $staging = Expand-ReleaseArchive -Archive $archive -Destination (Join-Path $TempRoot 'staging')
    $release = Get-ReleaseBuildInfo -Staging $staging
    Write-Ok "릴리스 확인: v$($release.BuildInfo.version) / $($release.BuildInfo.buildId)"

    if (-not [string]::IsNullOrWhiteSpace($ExtensionPath)) {
        $targets = @(
            [PSCustomObject]@{
                Browser = 'manual'
                Profile = 'manual'
                Path    = (Normalize-TargetPath $ExtensionPath)
                Version = ''
            }
        )
    } else {
        Write-Step '브라우저 프로필에서 설치된 확장 검색'
        $all = @(Get-CheesePlusInstallations)
        $exact = @($all | Where-Object { $_.Name -eq '치즈 플러스 (Cheese Plus)' })
        if ($exact.Count -gt 0) {
            $candidates = $exact
        } else {
            $named = @($all | Where-Object { $_.Name -match $NamePattern })
            if ($named.Count -gt 0) {
                $candidates = $named
            } else {
                $candidates = @($all | Where-Object { $_.Path -match 'chzzk-plus|cheese-plus' })
            }
        }

        $candidates = @(
            $candidates | Where-Object {
                (Test-Path -LiteralPath $_.Path) -and (Test-Path -LiteralPath (Join-Path $_.Path 'manifest.json'))
            }
        )

        $unique = @()
        $seen = @{}
        foreach ($candidate in $candidates) {
            $key = $candidate.Path.ToLowerInvariant()
            if (-not $seen.ContainsKey($key)) {
                $seen[$key] = $true
                $unique += $candidate
            }
        }

        if ($unique.Count -eq 0) {
            throw '설치된 치즈 플러스를 찾지 못했습니다. chrome://extensions 에서 2.1.0을 한 번 수동 설치한 뒤 다시 실행하거나 -ExtensionPath 로 dist 폴더를 지정하세요.'
        }

        Write-Ok "$($unique.Count)개 설치 경로를 찾았습니다."
        $targets = @(Select-Targets -Items $unique -All:$AllProfiles)
    }

    $updated = 0
    $skipped = 0
    $firstAutomaticUpdate = $false

    foreach ($target in $targets) {
        $currentManifest = Assert-ExtensionTarget -Path $target.Path
        Assert-UpdaterOutsideTarget -Target $target.Path
        $currentBuildId = Get-InstalledBuildId -Path $target.Path
        $alreadyLatest = (
            $currentBuildId -eq [string]$release.BuildInfo.buildId -and
            [string]$currentManifest.version -eq [string]$release.BuildInfo.version
        )

        if ($alreadyLatest -and -not $Force) {
            Write-Ok "이미 최신 빌드입니다: $($target.Path)"
            $skipped++
            continue
        }

        if ([string]::IsNullOrWhiteSpace($currentBuildId)) {
            $firstAutomaticUpdate = $true
        }

        Write-Host ''
        Write-Step "업데이트 대상: $($target.Browser) / $($target.Profile)"
        Write-Host "  $($target.Path) (현재 v$($currentManifest.version))"

        $backupPath = Install-Release `
            -Staging $staging `
            -Target $target.Path `
            -BackupDirectory $BackupRoot `
            -SkipBackup:$NoBackup `
            -ExpectedBuildInfo $release.BuildInfo

        if (-not [string]::IsNullOrWhiteSpace($backupPath)) {
            Write-Host "  백업: $backupPath"
        }
        $updated++
    }

    Remove-OldBackups -Root $BackupRoot -Keep 5

    Write-Host ''
    Write-Host "  변경 사항: https://github.com/$Repo/releases/tag/v$($release.BuildInfo.version)"
    if ($updated -eq 0) {
        Write-Ok '모든 대상이 이미 최신 빌드입니다.'
    } else {
        Write-Ok "업데이트 파일 적용 완료 ($updated 개 대상)"
        if ($firstAutomaticUpdate) {
            Write-Warn '2.1.0 자동 업데이트의 첫 적용입니다.'
            Write-Host '  chrome://extensions 에서 치즈 플러스 카드의 새로고침(↻)을 한 번 눌러 주세요.'
            Write-Host '  그다음 치지직 탭을 새로고침(Ctrl+Shift+R)하세요.'
        } else {
            Write-Host '  실행 중인 확장이 1분 이내에 새 빌드를 감지해 스스로 다시 로드합니다.'
            Write-Host '  확장 아이콘에 ↑ 배지가 뜨면 치지직 탭을 새로고침(Ctrl+Shift+R)하세요.'
            Write-Host '  배지가 1분 넘게 뜨지 않으면 chrome://extensions 에서 새로고침(↻)을 눌러 주세요.'
        }
        Write-Host ''
        Write-Host "  백업 위치: $BackupRoot"
    }
} catch {
    Write-Host ''
    Write-Host "[X] $($_.Exception.Message)" -ForegroundColor Red
    exit 1
} finally {
    if (Test-Path -LiteralPath $TempRoot) {
        Remove-Item -LiteralPath $TempRoot -Recurse -Force -ErrorAction SilentlyContinue
    }
}
