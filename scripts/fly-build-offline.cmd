@echo off
set NEXT_TELEMETRY_DISABLED=1
set FLY_DIST=.next-desktop
set NEXT_FONT_GOOGLE_MOCKED_RESPONSES=D:\Claude\gmd\scripts\offline-fonts.cjs
node node_modules/next/dist/bin/next build
echo BUILD-FINISHED
