# NexBit Brand and Design System

## Brand platform
- Company: NexBit AI Agency
- Brand interpretation: Next Generation of Binary Technology
- Tagline: Building Intelligent Technology
- Positioning: a technology agency building intelligent software, AI systems, automation and secure digital products for local and international organizations.

## Approved primary identity
The founder approved the new geometric NexBit identity direction on 2 January 2027. The identity uses an original angular N-inspired symbol with digital pixel accents, a horizontal NexBit wordmark, an AI AGENCY descriptor and the tagline. It is informed by the visual qualities of the supplied Behance reference, but is an independently drawn NexBit asset rather than a copy of that designer's artwork.
- `assets/nexbit-logo.svg`: primary horizontal logo and tagline.
- `assets/nexbit-mark.svg`: compact symbol for favicons and small brand placements.

Maintain clear space around the logo equal to at least the width of the monogram's inner stroke. Do not stretch, recolor, rotate, add effects to, or place the logo on low-contrast backgrounds. Use the compact mark when the horizontal logo would be too small. The horizontal logo is designed for dark graphite surfaces; use a dark-text variant on white backgrounds only after it is separately designed and approved.

## Color tokens
| Token | Value | Role |
|---|---|---|
| NexBit Emerald | `#087F5B` | Primary brand and action color |
| Intelligent Green | `#16C784` | Accent, active states and highlights |
| Deep Graphite | `#101820` | Main dark canvas |
| Panel Graphite | `#19252E` | Elevated surfaces |
| White | `#FFFFFF` | Primary text on dark surfaces |
| Muted Slate | `#AAB7BF` | Secondary text |
| Soft Gold | `#D6A84F` | Rare premium/status accent only |

Maintain WCAG AA contrast for text and controls. Never rely on color alone to communicate status.

## Typography and layout
- Preferred typeface: Inter; use Arial or system sans-serif as resilient fallbacks.
- Use clear type hierarchy, restrained letter spacing and readable line lengths.
- Use a consistent spacing scale based on 4px increments.
- Use rounded corners sparingly and consistently; avoid excessive gradients, shadows and decorative effects.
- Use responsive layouts that work on narrow Android screens, tablets and desktop displays.
- Provide visible focus states, keyboard-accessible controls, descriptive labels and meaningful image alternative text.

## Product experience
- Public website: communicate services, credibility, product direction and clear contact paths.
- Admin and Agency HQ: information-dense but calm workspace with clear navigation, summary metrics and consistent components.
- CRM: operational workflow for organizations, contacts, leads, opportunities and follow-ups. Keep private operational data behind authenticated admin access and Supabase RLS.
- Use the same logo, color tokens, typography, navigation patterns and interaction states across every project surface.

## Engineering conventions
- Keep shared brand assets in `assets/` and durable product/architecture documentation in `docs/`.
- Keep public-site, admin, dashboard and CRM responsibilities separated.
- Keep secrets out of browser code; only Supabase publishable credentials may be used client-side.
- Validate responsive behavior, accessibility, JavaScript syntax, security checks and workflow tests before release.
- A successful CI run does not constitute permission to deploy. Production release still requires the founder's explicit approval and verified hosting protections.
