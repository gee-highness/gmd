@echo off
rem Generates every NPC line with the edge voices (ONLINE: about 15 MB of data in total, once). Skips lines that already exist, so it can be stopped and resumed.
rem High performance while running, back to Power saver afterwards (owner rule).
powercfg /setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c
set PY=D:\Code\studio-data\voice\venv\Scripts\python.exe
"%PY%" -c "import edge_tts" 2>nul || "%PY%" -m pip install edge-tts
copy /y "%~dp0manifest.json" "%~dp0..\..\..\public\fly\manifest.json" >nul
pushd "%~dp0..\..\..\public\fly"
"%PY%" "%~dp0generate.py"
del manifest.json
popd
powercfg /setactive a1841308-3541-4fab-bc81-f71556f20b4a
