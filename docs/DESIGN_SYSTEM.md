# Design System Foundation

**Project:** Smart Campus Utility Hub  
**Owner:** Lakshmi G (CSBS)  
**Theme:** Original SaaS-style campus platform (white + soft lavender surfaces, deep purple primary accent, full light & dark mode).

## Color Tokens (`frontend/src/index.css`)

| Token                    | Light Mode | Dark Mode | Usage                                              |
| ------------------------ | ---------- | --------- | -------------------------------------------------- |
| `--color-brand-600`      | `#6D28D9`  | `#6D28D9` | Primary CTA buttons, brand mark, active highlights |
| `--color-brand-500`      | `#8B5CF6`  | `#8B5CF6` | Dark-mode primary actions, accents                 |
| `--color-canvas`         | `#F7F5FC`  | `#0F0C1A` | Page background canvas                             |
| `--color-surface`        | `#FFFFFF`  | `#171326` | Cards, sticky header, sidebar panels               |
| `--color-surface-subtle` | `#F1EDF9`  | `#211C36` | Secondary surfaces, skeletons, code pills          |
| `--color-line`           | `#E4DEF2`  | `#2F284B` | Hairline borders & dividers                        |
| `--color-ink`            | `#1A152E`  | `#F4F1FC` | Primary readable text                              |
| `--color-ink-muted`      | `#5D5578`  | `#A79EC4` | Labels, subtitles, helper copy                     |

## Typography

- **Display / Headings:** `Plus Jakarta Sans` (weights 500–800)
- **Body / UI:** `Inter` (weights 400–700)

## Reusable Primitives (`frontend/src/components/ui/`)

- `Button` (`primary`, `secondary`, `outline`, `ghost`; `sm`, `md`, `lg`)
- `Card` (rounded-2xl, subtle lavender-tinted shadow, optional `interactive` hover lift)
- `Badge` (`brand`, `success`, `warning`, `danger`, `neutral`)
- `Skeleton` (loading state placeholder)
- `ThemeToggle` (persists preference in `localStorage` under `scuh-theme` and respects system preference)
