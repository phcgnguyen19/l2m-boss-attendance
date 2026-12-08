# Đồng bộ code từ extension/ sang docs/ (GitHub Pages Web App + PWA) và đóng gói lại các file .zip
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$extDir = Join-Path $root 'extension'
$docsDir = Join-Path $root 'docs'
$launcherDir = Join-Path $root 'launcher-extension'
$parentDir = Split-Path -Parent $root

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

# 1. Đọc version hiện tại từ extension/manifest.json
$manifestObj = [System.IO.File]::ReadAllText((Join-Path $extDir 'manifest.json'), [System.Text.Encoding]::UTF8) | ConvertFrom-Json
$ver = $manifestObj.version

# 2. Tạo thư mục con trong docs/
foreach ($sub in @('data', 'utils', 'icons')) {
  New-Item -ItemType Directory -Force -Path (Join-Path $docsDir $sub) | Out-Null
}

# 3. Copy CSS, JS, data, utils, icons sang docs/ (không copy drop-reference.png 320KB không cần thiết)
Copy-Item -Force (Join-Path $extDir 'sidepanel.css') (Join-Path $docsDir 'sidepanel.css')
Copy-Item -Force (Join-Path $extDir 'sidepanel.js') (Join-Path $docsDir 'sidepanel.js')
foreach ($f in @('bosses.js', 'drop-templates.js', 'apps-script-template.js')) {
  Copy-Item -Force (Join-Path $extDir "data\$f") (Join-Path $docsDir "data\$f")
}
Copy-Item -Force (Join-Path $extDir 'utils\*.js') (Join-Path $docsDir 'utils')
Copy-Item -Force (Join-Path $extDir 'icons\*.png') (Join-Path $docsDir 'icons')

# 4. Tạo docs/index.html từ extension/sidepanel.html kèm thẻ PWA + đăng ký Service Worker
$html = [System.IO.File]::ReadAllText((Join-Path $extDir 'sidepanel.html'), [System.Text.Encoding]::UTF8)
$pwaHead = @"
  <link rel="manifest" href="./manifest.webmanifest?v=$ver" />
  <link rel="icon" type="image/png" href="./icons/icon128.png?v=$ver" />
  <meta name="theme-color" content="#111827" />
  <link rel="stylesheet" href="sidepanel.css" />
"@
$html = $html.Replace('  <link rel="stylesheet" href="sidepanel.css" />', $pwaHead)
$swSnippet = @"
  <script type="module" src="sidepanel.js"></script>
  <script>
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => {}); });
    }
  </script>
"@
$html = $html.Replace('  <script type="module" src="sidepanel.js"></script>', $swSnippet)
[System.IO.File]::WriteAllText((Join-Path $docsDir 'index.html'), $html, $utf8NoBom)

# 5. Cập nhật docs/version.json khớp version (giữ lại ghi chú notes nếu đã có)
$verPath = Join-Path $docsDir 'version.json'
$existingNotes = ''
if (Test-Path $verPath) {
  try {
    $oldVerObj = [System.IO.File]::ReadAllText($verPath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
    if ($oldVerObj.notes) { $existingNotes = [string]$oldVerObj.notes }
  } catch {}
}
$verMap = [ordered]@{
  version = $ver
  updatedAt = (Get-Date -Format 'yyyy-MM-dd')
}
if ($existingNotes) { $verMap.notes = $existingNotes }
$verJson = $verMap | ConvertTo-Json
[System.IO.File]::WriteAllText($verPath, $verJson, $utf8NoBom)

# 6. Đóng gói lại file .zip bản đầy đủ & bản Launcher vỏ mỏng
Add-Type -AssemblyName System.IO.Compression.FileSystem
$fullZip = Join-Path $parentDir "l2m-boss-attendance-v$ver.zip"
if (Test-Path $fullZip) { Remove-Item -Force $fullZip }
[System.IO.Compression.ZipFile]::CreateFromDirectory($extDir, $fullZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)

if (Test-Path $launcherDir) {
  $lManifest = [System.IO.File]::ReadAllText((Join-Path $launcherDir 'manifest.json'), [System.Text.Encoding]::UTF8) | ConvertFrom-Json
  $lVer = $lManifest.version
  $launcherZip = Join-Path $parentDir "l2m-launcher-v$lVer.zip"
  if (Test-Path $launcherZip) { Remove-Item -Force $launcherZip }
  [System.IO.Compression.ZipFile]::CreateFromDirectory($launcherDir, $launcherZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)
}

Write-Output "Synced docs/ (v$ver) and packaged ZIP archives successfully!"
