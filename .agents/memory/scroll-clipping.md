---
name: Scroll clipping fix
description: Pattern for fixing content clipped by overflow-hidden on flex panels.
---

## Problem
The right panel in home.tsx had `overflow-hidden` on the outer glass panel div. On desktop (2-column grid), grid equalizes cell heights. The slides container uses `flex-1 overflow-hidden` to contain the slide animation. The outer `overflow-hidden` was clipping the nav buttons (Diet Tips / Results) at the bottom of the panel when the panel height was grid-constrained.

## Fix
Remove `overflow-hidden` from the **outer** panel div. Keep `overflow-hidden` only on the **slides container** (the `flex-1 overflow-hidden relative` div). The border-radius works without `overflow-hidden` in modern browsers.

**Why:** The outer `overflow-hidden` clipped flex children when height was equalized by the CSS grid. The slides container's own `overflow-hidden` is sufficient to contain the horizontal slide animation.

## Page bottom padding
Changed all pages from `pb-32 p-4` pattern to explicit `px-4 sm:px-8 pt-N pb-40` to avoid `p-4` potentially overriding `pb-32` in Tailwind v4 cascade. Use `pb-40` (10rem = 160px) to comfortably clear the 60px bottom nav.
