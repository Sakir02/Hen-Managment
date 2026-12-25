# Backup script for Hen Business Management System (MySQL + Uploaded Media)
param(
    [string]$BackupDir = "backups",
    [string]$MysqlHost = "127.0.0.1",
    [string]$MysqlUser = "root",
    [string]$MysqlDatabase = "hen_business_db",
    [string]$MysqldumpPath = "mysqldump"
)

$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$TargetDir = Join-Path $BackupDir $Timestamp
New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null

$SqlOut = Join-Path $TargetDir "${MysqlDatabase}_${Timestamp}.sql"
Write-Host "Backing up MySQL database '$MysqlDatabase' to $SqlOut..."
& $MysqldumpPath -h $MysqlHost -u $MysqlUser --single-transaction --routines --triggers $MysqlDatabase | Out-File -FilePath $SqlOut -Encoding utf8

$MediaSrc = "backend\media"
if (Test-Path $MediaSrc) {
    $MediaZip = Join-Path $TargetDir "media_${Timestamp}.zip"
    Write-Host "Backing up uploaded photos & chat media to $MediaZip..."
    Compress-Archive -Path "$MediaSrc\*" -DestinationPath $MediaZip -Force
} else {
    Write-Host "No backend\media directory found yet; skipping media archive."
}

Write-Host "Backup complete: $TargetDir"
