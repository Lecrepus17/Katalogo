const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const assetsDir = path.join(root, 'assets');
const publicDir = path.join(root, 'public');
const masterPath = path.join(assetsDir, 'logo-master.jpg');

if (!fs.existsSync(masterPath)) {
  console.error(
    `[generate_brand_assets] Arquivo mestre não encontrado: ${masterPath}\n` +
      'Salve a imagem mestre em assets/logo-master.jpg antes de executar npm run assets:brand.'
  );
  process.exit(1);
}

fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(publicDir, { recursive: true });

function psEscape(str) {
  return str.replace(/'/g, "''");
}

const icon1024Path = path.join(assetsDir, 'icon.png');
const adaptive1024Path = path.join(assetsDir, 'adaptive-icon.png');
const splash512Path = path.join(assetsDir, 'splash-icon.png');
const favicon192Path = path.join(assetsDir, 'favicon.png');

const publicIcon1024Path = path.join(publicDir, 'icon.png');
const publicIcon512Path = path.join(publicDir, 'icon-512.png');
const publicFavicon192Path = path.join(publicDir, 'favicon.png');

const psScript = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

function New-ConfiguredGraphics {
  param([System.Drawing.Bitmap]$Bitmap)
  $g = [System.Drawing.Graphics]::FromImage($Bitmap)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  return $g
}

function Save-ResizedPng {
  param(
    [System.Drawing.Image]$Source,
    [int]$TargetSize,
    [double]$CropRatio,
    [double]$ContentScale,
    [string]$BackgroundHex,
    [string]$OutPath
  )

  $bmp = New-Object System.Drawing.Bitmap($TargetSize, $TargetSize, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = $null
  $imgAttr = $null
  try {
    $g = New-ConfiguredGraphics -Bitmap $bmp
    if ($BackgroundHex) {
      $bgColor = [System.Drawing.ColorTranslator]::FromHtml($BackgroundHex)
      $g.Clear($bgColor)
    }

    $imgAttr = New-Object System.Drawing.Imaging.ImageAttributes
    $imgAttr.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)

    $srcW = $Source.Width
    $srcH = $Source.Height
    $cropW = [int][Math]::Round($srcW * $CropRatio)
    $cropH = [int][Math]::Round($srcH * $CropRatio)
    $cropX = [int][Math]::Round(($srcW - $cropW) / 2.0)
    $cropY = [int][Math]::Round(($srcH - $cropH) / 2.0)

    $destSize = [int][Math]::Round($TargetSize * $ContentScale)
    $destOffset = [int][Math]::Round(($TargetSize - $destSize) / 2.0)
    $destRect = New-Object System.Drawing.Rectangle($destOffset, $destOffset, $destSize, $destSize)

    $g.DrawImage(
      $Source,
      $destRect,
      $cropX,
      $cropY,
      $cropW,
      $cropH,
      [System.Drawing.GraphicsUnit]::Pixel,
      $imgAttr
    )

    $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
  } finally {
    if ($imgAttr -ne $null) { $imgAttr.Dispose() }
    if ($g -ne $null) { $g.Dispose() }
    $bmp.Dispose()
  }
}

$src = [System.Drawing.Image]::FromFile('${psEscape(masterPath)}')
try {
  # Icones principais e favicon: recorte central de 84% para destacar a vitrine 2x2 e o halo neon
  Save-ResizedPng -Source $src -TargetSize 1024 -CropRatio 0.84 -ContentScale 1.0 -BackgroundHex '#0B0B17' -OutPath '${psEscape(icon1024Path)}'
  Save-ResizedPng -Source $src -TargetSize 192  -CropRatio 0.84 -ContentScale 1.0 -BackgroundHex '#0B0B17' -OutPath '${psEscape(favicon192Path)}'

  # Android adaptive icon: imagem completa reduzida para 82% centralizada sobre #0B0B17 (zona segura circular)
  Save-ResizedPng -Source $src -TargetSize 1024 -CropRatio 1.0 -ContentScale 0.8203125 -BackgroundHex '#0B0B17' -OutPath '${psEscape(adaptive1024Path)}'

  # Splash e icone PWA 512px: imagem completa redimensionada com nitidez
  Save-ResizedPng -Source $src -TargetSize 512 -CropRatio 1.0 -ContentScale 1.0 -BackgroundHex '#0B0B17' -OutPath '${psEscape(splash512Path)}'
} finally {
  $src.Dispose()
}
`;

const encodedCommand = Buffer.from(psScript, 'utf16le').toString('base64');

execFileSync(
  'powershell.exe',
  ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodedCommand],
  { stdio: 'inherit' }
);

fs.copyFileSync(icon1024Path, publicIcon1024Path);
fs.copyFileSync(splash512Path, publicIcon512Path);
fs.copyFileSync(favicon192Path, publicFavicon192Path);

console.log(
  'Generated Katalogo brand PNG assets from assets/logo-master.jpg (1024x1024, 512x512, 192x192) in assets/ and public/.'
);
