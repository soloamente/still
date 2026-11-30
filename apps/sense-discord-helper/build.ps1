# Builds Sense Discord Helper (a single Windows exe).
#
#   .\build.ps1                    # test + build dist\sense-discord-helper.exe
#   .\build.ps1 -InstallDev        # also install on this PC for the unpacked dev build
#   .\build.ps1 -Publish           # also copy to apps/web/public/downloads for sense.fans
#
# Chrome only starts the helper for extension ids in extension-ids.json (store
# builds). The unpacked dev build's id comes from its folder path, so -InstallDev
# passes it at install time instead of baking it into the release.
param(
	[string]$Version = "0.1.0",
	[switch]$InstallDev,
	[switch]$Publish,
	[string]$UnpackedPath = (Join-Path $PSScriptRoot "..\sense-companion\.output\chrome-mv3")
)
$ErrorActionPreference = "Stop"
$env:GOTOOLCHAIN = "local"

Push-Location $PSScriptRoot
try {
	go test ./...
	if ($LASTEXITCODE -ne 0) { throw "go test failed" }
	New-Item -ItemType Directory -Force -Path dist | Out-Null
	go build -trimpath -ldflags "-s -w -X main.version=$Version" -o dist\sense-discord-helper.exe .
	if ($LASTEXITCODE -ne 0) { throw "go build failed" }
} finally {
	Pop-Location
}
$exe = Join-Path $PSScriptRoot "dist\sense-discord-helper.exe"
$sizeKb = [math]::Round((Get-Item $exe).Length / 1KB)
Write-Output "Built $exe ($sizeKb KB, version $Version)"

# An unpacked extension without a manifest key gets its id from its folder:
# SHA-256 of the full path as UTF-16LE (drive letter uppercased), first 16
# bytes, each hex digit mapped to a-p.
function Get-UnpackedExtensionId([string]$folder) {
	$full = [System.IO.Path]::GetFullPath($folder).TrimEnd('\')
	if ($full -match '^[a-z]:') { $full = $full.Substring(0, 1).ToUpper() + $full.Substring(1) }
	$sha = [System.Security.Cryptography.SHA256]::Create()
	$hash = $sha.ComputeHash([System.Text.Encoding]::Unicode.GetBytes($full))
	$hex = -join ($hash[0..15] | ForEach-Object { $_.ToString("x2") })
	return -join ($hex.ToCharArray() | ForEach-Object { [char](97 + [Convert]::ToInt32([string]$_, 16)) })
}

if ($InstallDev) {
	if (-not (Test-Path $UnpackedPath)) { throw "No unpacked build at $UnpackedPath. Run bun run build in apps/sense-companion first." }
	$devId = Get-UnpackedExtensionId $UnpackedPath
	Write-Output "Installing for the unpacked build ($devId)"
	& $exe --install --quiet --extension-id $devId
	if ($LASTEXITCODE -ne 0) { throw "install failed" }
	Write-Output "Installed. Reload Sense Companion in chrome://extensions."
}

if ($Publish) {
	$ids = (Get-Content (Join-Path $PSScriptRoot "extension-ids.json") -Raw | ConvertFrom-Json).extensionIds
	if (-not $ids -or $ids.Count -eq 0) {
		throw "extension-ids.json lists no store ids, so the published helper would work for nobody."
	}
	$downloads = Join-Path $PSScriptRoot "..\web\public\downloads"
	New-Item -ItemType Directory -Force -Path $downloads | Out-Null
	Copy-Item $exe (Join-Path $downloads "sense-discord-helper.exe") -Force
	Write-Output "Published to $downloads"
}
