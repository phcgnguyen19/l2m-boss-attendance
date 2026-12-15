# Đồng bộ code từ extension/ sang docs/ (GitHub Pages Web App + PWA) kèm cache-busting ?v=$ver cho toàn bộ CSS/JS module và đóng gói lại các file .zip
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

# 3. Copy CSS, JS, data, utils, icons sang docs/
Copy-Item -Force (Join-Path $extDir 'sidepanel.css') (Join-Path $docsDir 'sidepanel.css')
Copy-Item -Force (Join-Path $extDir 'sidepanel.js') (Join-Path $docsDir 'sidepanel.js')
foreach ($f in @('bosses.js', 'drop-templates.js', 'apps-script-template.js')) {
  Copy-Item -Force (Join-Path $extDir "data\$f") (Join-Path $docsDir "data\$f")
}
Copy-Item -Force (Join-Path $extDir 'utils\*.js') (Join-Path $docsDir 'utils')
Copy-Item -Force (Join-Path $extDir 'icons\*.png') (Join-Path $docsDir 'icons')

# 3b. Gắn ?v=$ver vào toàn bộ câu lệnh import ES module nội bộ trong docs/ để trình duyệt KHÔNG BAO GIỜ bị lệch cache giữa các file JS!
$jsToStamp = @(Join-Path $docsDir 'sidepanel.js') + (Get-ChildItem (Join-Path $docsDir 'utils') -Filter '*.js' | ForEach-Object { $_.FullName })
foreach ($jsPath in $jsToStamp) {
  $jsContent = [System.IO.File]::ReadAllText($jsPath, [System.Text.Encoding]::UTF8)
  $stamped = [regex]::Replace($jsContent, "(from\s+['""])(\.\.?/[^'""]+?\.js)(?:\?v=[^'""]+)?(['""])", "`$1`$2?v=$ver`$3")
  [System.IO.File]::WriteAllText($jsPath, $stamped, $utf8NoBom)
}

# 4. Tạo docs/index.html từ extension/sidepanel.html kèm thẻ PWA, cache-busting ?v=$ver cho CSS/JS/icons & đăng ký Service Worker
$html = [System.IO.File]::ReadAllText((Join-Path $extDir 'sidepanel.html'), [System.Text.Encoding]::UTF8)
$pwaHead = @"
  <link rel="manifest" href="./manifest.webmanifest?v=$ver" />
  <link rel="icon" type="image/png" href="./icons/icon128.png?v=$ver" />
  <meta name="theme-color" content="#111827" />
  <link rel="stylesheet" href="sidepanel.css?v=$ver" />
"@
$html = $html.Replace('  <link rel="stylesheet" href="sidepanel.css" />', $pwaHead)
$html = $html.Replace('src="icons/icon48.png"', "src=`"icons/icon48.png?v=$ver`"")
$swSnippet = @"
  <script type="module" src="sidepanel.js?v=$ver"></script>
  <script>
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js?v=$ver').catch(() => {}); });
    }
  </script>
"@
$html = $html.Replace('  <script type="module" src="sidepanel.js"></script>', $swSnippet)
[System.IO.File]::WriteAllText((Join-Path $docsDir 'index.html'), $html, $utf8NoBom)

# 4b. Đồng bộ CACHE_NAME trong docs/sw.js khớp version hiện tại
$swPath = Join-Path $docsDir 'sw.js'
if (Test-Path $swPath) {
  $swContent = [System.IO.File]::ReadAllText($swPath, [System.Text.Encoding]::UTF8)
  $swContent = [regex]::Replace($swContent, "const\s+CACHE_NAME\s*=\s*'l2m-boss-pwa-v[^']+';", "const CACHE_NAME = 'l2m-boss-pwa-v$ver';")
  [System.IO.File]::WriteAllText($swPath, $swContent, $utf8NoBom)
}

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

Write-Output "Synced docs/ (v$ver) with full asset cache-busting and packaged ZIP archives successfully!"
