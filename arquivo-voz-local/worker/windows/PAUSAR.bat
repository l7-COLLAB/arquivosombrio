@echo off
powershell.exe -NoProfile -Command "$n='Arquivo Sombrio - Audio Engine'; Disable-ScheduledTask -TaskName $n; Stop-ScheduledTask -TaskName $n"
pause
