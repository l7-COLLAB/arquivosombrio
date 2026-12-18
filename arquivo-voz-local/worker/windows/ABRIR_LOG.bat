@echo off
if exist "%LOCALAPPDATA%\Arquivo Voz Local\audio-engine.log" (start "" notepad.exe "%LOCALAPPDATA%\Arquivo Voz Local\audio-engine.log") else (echo Nenhum log foi criado ainda. & pause)
