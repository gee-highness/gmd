// src/components/fly/HoloStyles.tsx
'use client';

import React from 'react';

/**
 * The hologram look for every 2D panel in /fly: a translucent cyan projection with a glowing edge, corner brackets, scanlines, a slow
 * sweep and a faint flicker. Apply with className="holo" (panels) or "holo-text" (headings). Motion is dropped under reduced-motion;
 * text keeps full contrast (the effects sit behind it and stay faint) so readability never suffers.
 */
export default function HoloStyles() {
  return (
    <style>{`
.holo{position:relative;color:#e2fcff!important;background:linear-gradient(180deg,rgba(8,52,72,.46),rgba(3,16,32,.7))!important;border:1px solid rgba(96,232,255,.5)!important;
 box-shadow:0 0 22px rgba(60,220,255,.22),inset 0 0 26px rgba(60,220,255,.1)!important;backdrop-filter:blur(7px) saturate(1.3);overflow:hidden;animation:holoFlicker 7s infinite}
.holo::before{content:"";position:absolute;inset:0;pointer-events:none;z-index:0;background:repeating-linear-gradient(0deg,rgba(120,240,255,.07) 0 1px,transparent 1px 3px);mix-blend-mode:screen}
.holo::after{content:"";position:absolute;left:0;right:0;height:38%;top:-40%;pointer-events:none;z-index:0;background:linear-gradient(180deg,transparent,rgba(120,240,255,.12),transparent);animation:holoSweep 6.5s linear infinite}
.holo>*{position:relative;z-index:1}
.holo-corners{position:absolute!important;inset:0;pointer-events:none;z-index:2;--c:rgba(150,245,255,.95);
 background:linear-gradient(var(--c),var(--c)) top left/14px 2px no-repeat,linear-gradient(var(--c),var(--c)) top left/2px 14px no-repeat,linear-gradient(var(--c),var(--c)) top right/14px 2px no-repeat,linear-gradient(var(--c),var(--c)) top right/2px 14px no-repeat,
 linear-gradient(var(--c),var(--c)) bottom left/14px 2px no-repeat,linear-gradient(var(--c),var(--c)) bottom left/2px 14px no-repeat,linear-gradient(var(--c),var(--c)) bottom right/14px 2px no-repeat,linear-gradient(var(--c),var(--c)) bottom right/2px 14px no-repeat}
.holo-text{color:#bdf7ff;text-shadow:0 0 8px rgba(80,225,255,.75),0 0 18px rgba(80,225,255,.35);letter-spacing:.04em}
.holo button:not(:disabled):hover{box-shadow:0 0 14px rgba(80,225,255,.6)}
.holo-btn{background:rgba(40,200,240,.16)!important;border:1px solid rgba(110,235,255,.6)!important;color:#dffcff!important}
.holo-btn:hover:not(:disabled){background:rgba(40,200,240,.32)!important;box-shadow:0 0 14px rgba(80,225,255,.55)}
.holo-btn:disabled{opacity:.45}
@keyframes holoFlicker{0%,93%,100%{opacity:1}94%{opacity:.93}95%{opacity:1}97%{opacity:.95}}
@keyframes holoSweep{from{top:-40%}to{top:110%}}
@media (prefers-reduced-motion:reduce){.holo,.holo::after{animation:none!important}}
`}</style>
  );
}
