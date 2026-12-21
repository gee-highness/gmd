// src/components/fly/HoloStyles.tsx
'use client';

import React from 'react';
import { cssVars } from '@/lib/fly/ui/style';

/**
 * The hologram look for every 2D panel in /fly: "Emberglass": a warm amber-lit projection over twilight indigo with a glowing edge (docs/fly/22-visual-style-guide.md), corner brackets, scanlines, a slow
 * sweep and a faint flicker. Apply with className="holo" (panels) or "holo-text" (headings). Motion is dropped under reduced-motion;
 * text keeps full contrast (the effects sit behind it and stay faint) so readability never suffers.
 */
export default function HoloStyles() {
  return (
    <style>{`
:root{${cssVars()}}
body{font-family:var(--fly-font)}
.holo{position:relative;color:var(--fly-text)!important;background:var(--fly-grad-glass),rgba(18,14,38,.62)!important;border:1px solid rgba(255,196,120,.42)!important;border-radius:var(--fly-r-md);
 box-shadow:0 0 26px rgba(255,170,90,.16),inset 0 0 28px rgba(255,190,120,.07)!important;backdrop-filter:blur(9px) saturate(1.25);overflow:hidden;animation:holoBreathe 8s ease-in-out infinite}
.holo::before{content:"";position:absolute;inset:0;pointer-events:none;z-index:0;background:repeating-linear-gradient(0deg,rgba(255,214,160,.045) 0 1px,transparent 1px 4px);mix-blend-mode:screen}
.holo::after{content:"";position:absolute;left:0;right:0;height:34%;top:-40%;pointer-events:none;z-index:0;background:linear-gradient(180deg,transparent,rgba(255,200,130,.09),transparent);animation:holoSweep 9s linear infinite}
.holo>*{position:relative;z-index:1}
/* slow graphics chip: the blur behind each panel is re-worked every frame over the moving 3D picture, which costs a third of the frame on a laptop part. The panels keep their glass colour (a little deeper, so text stays as clear) but lose the blur, the scan lines' blending and the endless glow animation. */
:root[data-lite] .holo{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;animation:none!important;background:var(--fly-grad-glass),rgba(18,14,38,.8)!important}
:root[data-lite] .holo::before{mix-blend-mode:normal}
:root[data-lite] .holo::after{animation:none!important;display:none}
.holo-corners{position:absolute!important;inset:0;pointer-events:none;z-index:2;--c:rgba(255,217,138,.95);
 background:linear-gradient(var(--c),var(--c)) top left/14px 2px no-repeat,linear-gradient(var(--c),var(--c)) top left/2px 14px no-repeat,linear-gradient(var(--c),var(--c)) top right/14px 2px no-repeat,linear-gradient(var(--c),var(--c)) top right/2px 14px no-repeat,
 linear-gradient(var(--c),var(--c)) bottom left/14px 2px no-repeat,linear-gradient(var(--c),var(--c)) bottom left/2px 14px no-repeat,linear-gradient(var(--c),var(--c)) bottom right/14px 2px no-repeat,linear-gradient(var(--c),var(--c)) bottom right/2px 14px no-repeat}
.holo-text{color:var(--fly-gold);font-family:var(--fly-display);text-shadow:0 0 10px rgba(255,170,90,.55),0 0 22px rgba(255,150,100,.25);letter-spacing:.05em}
.holo button:not(:disabled):hover{box-shadow:0 0 16px rgba(255,180,84,.5)}
.holo-btn{background:linear-gradient(rgba(255,180,84,.14),rgba(255,180,84,.14)),rgba(6,12,20,.72)!important;border:1px solid rgba(255,196,120,.6)!important;color:var(--fly-text)!important;transition:background var(--fly-fast) var(--fly-ease),box-shadow var(--fly-fast) var(--fly-ease),transform var(--fly-fast) var(--fly-ease)}
.holo-btn:hover:not(:disabled){background:rgba(255,180,84,.3)!important;box-shadow:0 0 16px rgba(255,180,84,.5);transform:translateY(-1px)}
.holo-btn[aria-pressed="true"]{background:var(--fly-grad-button)!important;color:var(--fly-void)!important;border-color:var(--fly-gold)!important}
.holo-btn:disabled{opacity:.45}
.holo-btn:focus-visible,.holo button:focus-visible,.holo select:focus-visible,.holo input:focus-visible{outline:2px solid var(--fly-focus);outline-offset:2px}
@keyframes holoBreathe{0%,100%{box-shadow:0 0 22px rgba(255,170,90,.14),inset 0 0 26px rgba(255,190,120,.06)}50%{box-shadow:0 0 34px rgba(255,170,90,.26),inset 0 0 30px rgba(255,190,120,.1)}}
@keyframes holoSweep{from{top:-40%}to{top:110%}}
@media (prefers-reduced-motion:reduce){.holo,.holo::after{animation:none!important}.holo-btn{transition:none}}
`}</style>
  );
}
