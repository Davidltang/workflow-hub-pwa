# Registers the scheduled task "Workflow Hub Sync": runs sync_to_hub.py every 30 minutes while you are signed in.
# Run once in PowerShell (no administrator rights needed):
#   powershell -ExecutionPolicy Bypass -File .\install_windows.ps1
# Remove it again:
#   Unregister-ScheduledTask -TaskName "Workflow Hub Sync"
$ErrorActionPreference = "Stop"
$script = Join-Path $PSScriptRoot "sync_to_hub.py"

# Ask Python itself where it lives: the Microsoft Store stub in WindowsApps fails this check.
$python = $null
foreach ($cmd in @(@("py", "-3"), @("python"), @("python3"))) {
    if (-not (Get-Command $cmd[0] -ErrorAction SilentlyContinue)) { continue }
    $rest = @($cmd | Select-Object -Skip 1) + @("-c", "import sys; assert sys.version_info >= (3, 9); print(sys.executable)")
    try { $found = & $cmd[0] @rest 2>$null } catch { continue }
    if ($LASTEXITCODE -eq 0 -and $found) { $python = "$found".Trim(); break }
}
if (-not $python) { throw "Python 3.9+ not found. Install it from python.org, then run this again." }

# pythonw.exe runs without a console window.
$pythonw = Join-Path (Split-Path $python) "pythonw.exe"
if (-not (Test-Path $pythonw)) { $pythonw = $python }

$action = New-ScheduledTaskAction -Execute $pythonw -Argument "`"$script`"" -WorkingDirectory $PSScriptRoot
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 30)
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 10)
Register-ScheduledTask -TaskName "Workflow Hub Sync" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null

Write-Host "Python:  $pythonw"
Write-Host "Task:    Workflow Hub Sync (every 30 minutes)"
Write-Host "Log:     $(Join-Path $PSScriptRoot 'sync.log')"
