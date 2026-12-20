@echo off
rem High performance while generating, back to Power saver afterwards (owner rule).
powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c
"D:\Code\studio-data\voice\kokoro-venv\Scripts\python.exe" "%~dp0generate_offline.py"
powercfg /setactive a1841308-3541-4fab-bc81-f71556f20b4a
