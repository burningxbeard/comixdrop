# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # Start dev server at localhost:4321 (use background mode per AGENTS.md)
npm run build      # Build production site to ./dist/
npm run preview    # Preview production build locally
npm run astro check  # Type-check .astro files
```

Per AGENTS.md, start the dev server in background mode:
```bash
astro dev --background
astro dev stop / astro dev status / astro dev logs
```

No test runner is configured. TypeScript strict mode is enabled — `npm run astro check` is the primary verification step.

## Architecture

This is an early-stage **Astro** project (v7, `type: module`) with **Tailwind CSS v4** integrated via the Vite plugin (`@tailwindcss/vite`). There is no framework component integration yet (no React/Vue/Svelte).

Tailwind is loaded globally: `src/styles/global.css` contains only `@import "tailwindcss"`. That file must be imported wherever global styles are needed.

Astro routing is file-based under `src/pages/`. Each `.astro` page composes a `Layout` (from `src/layouts/`) with page-specific content. The single `Layout.astro` owns the HTML shell (`<head>`, `<body>`).

TypeScript uses `astro/tsconfigs/strict` with no path aliases configured.

# Project Architecture & Design System

## Tech Stack
- **Framework:** Astro (static-first, zero client JS unless explicitly interactive)
- **Styling:** Tailwind CSS v4 (`@import "tailwindcss";` and `@theme` tokens in `src/styles/global.css`)
- **Structure:** Keep UI modular inside `src/components/`, page shells in `src/layouts/`, and routes in `src/pages/`.

---

## Visual Direction: Editorial Catalog & Archival Grid
Design every page like a curated print catalog or collector's index—not a generic SaaS dashboard. Prioritize crisp information hierarchy, high-contrast typography, and disciplined grid alignment over decorative fluff.

### Color System (Semantic Tokens)
Define and use custom tokens in `src/styles/global.css` via `@theme`:
- **Background Primary:** Warm archival paper (`#F6F5F0`) or deep ink charcoal (`#111113`) — never pure `#FFFFFF` or `#000000` for large surfaces.
- **Surface / Card:** Subtle tonal shift (`#EFECE6` on light / `#18181B` on dark) separated by `1px` crisp structural borders (`#D6D3CB` / `#27272A`).
- **Text Primary:** High-contrast ink (`#141413` / `#F4F4F5`).
- **Text Secondary / Metadata:** Muted slate (`#57534E` / `#A1A1AA`).
- **Accent:** Single intentional editorial accent (e.g., Vermilion `#D9381E` or Cobalt `#1D4ED8`) used strictly for active states, release badges, and primary links.

### Typography Rules
- **Display / Headings:** High-character editorial serif or bold geometric sans-serif with tight tracking (`tracking-tight`, `leading-[1.05]`).
- **Body Copy:** Clean grotesque sans-serif with comfortable measure (`max-w-[65ch]`).
- **Metadata / Dates / Issue Numbers:** Monospace font (`font-mono`), uppercase, small scale (`text-xs tracking-wider`) for dates, prices, publishers, and catalog tags.
- **Ban Default Fonts:** Never fall back to unstyled `Inter` or generic system stacks without intentional pairing.

### Layout & Spatial Rhythm
- **Asymmetry & Proportion:** Avoid repetitive 3-column equal-height card grids for everything. Vary visual density using editorial headers, structured index tables, and responsive aspect-ratio cover grids (`aspect-[2/3]` for vertical covers/posters).
- **Borders Over Shadows:** Use `1px` hairline borders and subtle background shifts to separate sections. Never use blurry drop shadows (`shadow-md`, `shadow-lg`, `shadow-xl`).
- **Sharp or Minimal Radius:** Use `rounded-none` or `rounded-xs` (`2px`) for an authentic print/catalog feel. Avoid bubbly `rounded-2xl` containers.
- **Generous Whitespace:** Use intentional vertical rhythm (`py-16` to `py-24` between major sections) rather than cramming boxes together.

---

## Strict Anti-Cliché Rules (NEVER DO THIS)
1. **No AI Gradients:** Never use purple-to-blue gradients, mesh backgrounds, or glowing radial blobs.
2. **No Generic Hero Sections:** Do not build centered H1 + subtitle + two pill buttons + floating mockup screenshot heroes. Open directly with strong typography, current issue/release highlights, or a functional catalog filter bar.
3. **No Marketing Fluff:** Never invent fake testimonials, star ratings, "Trusted by" logo bars, or generic feature cards with stock Lucide icons in colored circles.
4. **No Layout Shift:** Always declare explicit aspect ratios (`aspect-[2/3]`, `aspect-square`) and `object-cover` on cover art and thumbnails.

---

## Astro & Code Standards
- **Zero Unnecessary JavaScript:** Use pure HTML, CSS, and Astro components by default. Only add `<script>` tags or framework islands when state genuinely requires it.
- **Semantic HTML:** Use `<header>`, `<nav>`, `<main>`, `<article>`, `<section>`, and `<time datetime="...">` properly.
- **Accessibility:** Maintain WCAG AA contrast ratios, visible `:focus-visible` outlines, and descriptive `alt` text on all artwork.
- **Workflow:** Before building a new page or major component, briefly output the layout hierarchy and spacing structure first, then write clean, self-contained `.astro` code.
