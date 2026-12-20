# 32 Controller plan (2026-12-15)
Goal: the PS4 pad does everything, in flight and in every menu, and the game shows the layout.
1. Menu layer (`components/input/PadNav.tsx`, `lib/input/hub.ts`): D-pad (+ sticks on full-screen menus) moves focus, ✕ presses, ○ backs out, Options closes, right stick scrolls; sliders/selects change with left/right. While a menu is open the hub hides D-pad, ✕○□△, Options, Share and PS from flight, so ✕ never also fires. Sticks and triggers keep flying, so the Band works while you fly.
2. Open: L1+Options = Band, L1+Share or PS = Menu.
3. Elevator down: land on the home pad, press `Y` (pad: L1+□ in Earth flight); the lift rides down to the Vault. Up was already ✕ on the lift in the Vault.
4. Shooting (space): L1+○ (T) targets the nearest ship, aim until LOCK, R1 (F) fires. The old pad mapping sent `u` (wrong); fixed. Pressing fire without a lock now says what to do.
5. Vibration (`lib/fly/rumble.ts`): engine hum while thrusting, kick on fire, thump per hull hit scaled by damage, long heavy shake on crash/loss; Controls card has Test vibration and an on/off switch and says whether the browser sees a motor.
6. Controls card (`components/fly/ControlsCard.tsx`) beside the Menu: PS4 outline with every button labelled for the current scene when a pad is connected, otherwise a keyboard with the live keys lit.
Not done: pad labels for on-foot/Vault scenes are generic; Earth has no weapons; Terminal tabs and Ops panel are only reachable if they carry `data-padnav`/dialog role.
