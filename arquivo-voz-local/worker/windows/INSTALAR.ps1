# Run from the extracted folder. Uses the exact runtime already prepared by L7 Kokoro Studio.
$ErrorActionPreference = "Stop"
$root = Join-Path $env:LOCALAPPDATA "L7 Kokoro Studio\runtime"
$dest = Join-Path $env:LOCALAPPDATA "Arquivo Voz Local"
$taskName = "Arquivo Sombrio - Audio Engine"
$python = $null
if (Test-Path $root) {
    $candidates = Get-ChildItem $root -Directory | Sort-Object Name -Descending
    foreach ($d in $candidates) {
        $p = Join-Path $d.FullName "Scripts\python.exe"
        if (Test-Path $p) {
            & $p -I -c "import numpy,lameenc; from kokoro_onnx import Kokoro" 2>$null
            if ($LASTEXITCODE -eq 0) { $python = $p; break }
        }
    }
}
if (-not $python) {
    throw "O runtime do L7 Kokoro Studio nao foi encontrado. Abra o Studio, confirme que ele gera audio e tente novamente."
}
$studioConfig = Join-Path $env:LOCALAPPDATA "L7 Kokoro Studio\config.json"
if (-not (Test-Path $studioConfig)) { throw "Abra o L7 Kokoro Studio e salve seu modelo e vozes antes de instalar." }
New-Item -ItemType Directory -Force -Path $dest | Out-Null
$worker = Join-Path $dest "audio_engine.py"
$existing = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
if ($existing -and $existing.State -eq "Running") { throw "Pare o Audio Engine pelo Agendador de Tarefas antes de atualizar." }
Copy-Item (Join-Path $PSScriptRoot "audio_engine.py") $worker -Force
Write-Host "O programa reutilizara o Kokoro e nao instalara outro Python."
Write-Host "Versao piloto 2 - leitura automatica da area de transferencia."
Write-Host "Copie o token em Arquivo Voz no painel do site. Nao cole nesta janela."
Read-Host "Com o token copiado, pressione ENTER para continuar" | Out-Null
$token = $null
try {
    $token = [string](Get-Clipboard -Raw -ErrorAction Stop)
    $token = $token.Trim()
    if ($token -cnotmatch '^[0-9a-f]{64}$') {
        throw "A area de transferencia nao contem um token valido de 64 caracteres. Copie o token no painel e tente novamente."
    }
    Write-Host "Token identificado. Validando conexao sem exibir a credencial..."
    $token | & $python -I $worker --configure
    if ($LASTEXITCODE -ne 0) { throw "Nao foi possivel conectar. O Agendador nao foi alterado." }
} finally {
    $token = $null
}
$pythonw = Join-Path (Split-Path $python) "pythonw.exe"
if (!(Test-Path $pythonw)) { throw "pythonw.exe nao encontrado. Nada foi ativado." }
$confirm = Read-Host "Ativar o piloto e iniciar automaticamente ao entrar no Windows? Digite SIM"
if ($confirm -ne "SIM") { Write-Host "Conexao configurada, mas tarefa nao ativada."; exit 0 }
$user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute $pythonw -Argument ('-I "' + $worker + '"') -WorkingDirectory $dest
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 2) -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Start-ScheduledTask -TaskName $taskName
Write-Host "Tarefa registrada. Consulte a conexao no painel; o log fica em $dest\audio-engine.log."
