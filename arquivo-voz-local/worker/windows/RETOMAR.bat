@echo off
powershell.exe -NoProfile -Command "$n='Arquivo Sombrio - Audio Engine'; Enable-ScheduledTask -TaskName $n; Start-ScheduledTask -TaskName $n"
pause
