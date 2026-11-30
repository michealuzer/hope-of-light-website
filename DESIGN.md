---
name: Hope of Light International Foundation
description: A textile-inspired editorial system for practical relief communicated with dignity.
colors:
  ink: "#122a2c"
  linen: "#f5f1e7"
  paper: "#fffdf8"
  madder: "#b83f31"
  indigo: "#24576f"
  leaf: "#456f47"
  sun: "#edb957"
  giving: "#008242"
  giving-dark: "#073125"
  giving-mint: "#b0ddc8"
  giving-soft: "#dae9e2"
  thread: "#d5c6a8"
  canvas: "#e9dec5"
  white: "#ffffff"
  line: "rgba(18, 42, 44, 0.2)"
typography:
  display:
    fontFamily: "Barlow Condensed, Arial, sans-serif"
    fontSize: "clamp(4.1rem, 7vw, 6rem)"
    fontWeight: 600
    lineHeight: 0.9
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Barlow Condensed, Arial, sans-serif"
    fontSize: "clamp(3.6rem, 5.8vw, 6rem)"
    fontWeight: 600
    lineHeight: 0.9
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Barlow Condensed, Arial, sans-serif"
    fontSize: "clamp(1.9rem, 3.2vw, 2.7rem)"
    fontWeight: 600
    lineHeight: 0.95
    letterSpacing: "-0.025em"
  body:
    fontFamily: "Figtree, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "normal"
  label:
    fontFamily: "Figtree, Arial, sans-serif"
    fontSize: "0.8rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "0.08em"
rounded:
  square: "0px"
  circle: "50%"
spacing:
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.5rem"
  xl: "2.5rem"
  section: "7rem"
  section-mobile: "4.5rem"
components:
  button-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    typography: "{typography.body}"
    rounded: "{rounded.square}"
    padding: "0.95rem 1.15rem"
  button-light:
    backgroundColor: "{colors.sun}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.square}"
    padding: "0.95rem 1.15rem"
  amount-choice:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.square}"
    padding: "1rem 0.6rem"
  amount-choice-selected:
    backgroundColor: "{colors.madder}"
    textColor: "{colors.white}"
    rounded: "{rounded.square}"
    padding: "1rem 0.6rem"
  input:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.square}"
    padding: "0.85rem 0.8rem"
  donation-card:
    backgroundColor: "{colors.linen}"
    textColor: "{colors.ink}"
    rounded: "{rounded.square}"
    padding: "2.2rem"
---

# Design System: Hope of Light International Foundation

## Overview

**Creative North Star: "The Woven Relief Ledger"**

Hope of Light uses the visual language of a carefully kept field ledger: sturdy, human, and made to document practical work clearly. Warm textile-like grounds, stitched and dashed details, slightly rotated frames, and documentary photography create tactility without nostalgia or ornament for its own sake. Oversized condensed headings carry urgency; calm body copy, explicit captions, and disciplined information rows keep that urgency grounded in evidence.

The system should feel hopeful, grounded, collaborative, and clear. Its dignity comes from treating families, volunteers, gifts, and limitations with the same visual seriousness. Color is earthy and useful rather than sentimental; photography is framed as representative context rather than proof of undocumented outcomes; components are direct, square, and dependable.

**Key Characteristics:**

- Textile-inspired warm surfaces with thread, stitch, and frame details.
- Sturdy editorial typography with compressed uppercase headlines and highly readable body copy.
- Documentary photography that is visibly captioned, bordered, and treated as evidence.
- Strong color-block sections that create rhythm without glossy effects.
- Practical, square controls with clear focus, selected, loading, success, and disabled states.
- Explicit language and hierarchy that communicate dignity without generic charity sentiment.

## Colors

The palette combines deep green-black ink and warm paper neutrals with madder red, field indigo, leaf green, and sun yellow accents drawn from practical materials rather than polished corporate branding.

### Primary

- **Ledger Ink:** The default text color, primary control fill, dark section ground, footer ground, and structural anchor.
- **Linen Ground:** The principal page background and the warm neutral used inside the donation card.
- **Madder Thread:** The principal emphasis color for highlighted headline words, active amount choices, navigation underlines, and small identity details.

### Secondary

- **Field Indigo:** A major section ground for giving and a supporting accent in thread and mark details.
- **Harvest Sun:** A warm high-visibility accent for calls to action, emphasized words on dark fields, and keyboard focus rings.
- **Leaf Green:** A quiet supporting accent for program marks and confirmed success states.
- **Giving Emerald:** The fundraiser's accessible donation-action color, paired with white labels.
- **Giving Forest:** The fundraiser's title, sharing action, and secure-information ground.
- **Giving Mint:** The fundraiser's secondary sharing control, with Giving Forest text.
- **Giving Soft:** The fundraiser's progress-track and donor-avatar tint.

### Neutral

- **Clean Paper:** A brighter reading surface used to separate explanatory sections from the linen page.
- **Woven Canvas:** A darker warm neutral for priority and privacy fields.
- **Binding Thread:** A tan framing and decorative-thread color.
- **White:** High-contrast text on dark grounds and the clean fill for amount choices and form fields.
- **Ledger Line:** The translucent ink rule used for borders, dividers, and field edges.

### Named Rules

**The Worked-Material Rule.** Warm neutrals should read as linen, paper, canvas, or binding material; do not turn them into sterile gray application chrome.

**The Accent-with-a-Job Rule.** Madder, indigo, leaf, and sun must identify emphasis, region, state, or structure. Avoid scattering them as decoration without meaning.

**The No-Charity-Pastel Rule.** Do not soften the palette into sugary, generic nonprofit sentiment. Maintain earthy saturation and sufficient contrast.

## Typography

**Display Font:** Barlow Condensed (with Arial and sans-serif fallback)

**Body Font:** Figtree (with Arial and sans-serif fallback)

**Character:** Barlow Condensed supplies a compact, poster-like editorial voice that can state urgent truths without theatrical flourishes. Figtree keeps explanations, disclosures, labels, and actions open, modern, and easy to scan.

### Hierarchy

- **Display** (600, fluid 4.1rem–6rem, 0.9 line-height): Hero statements only; uppercase, tightly tracked, and balanced into short declarative lines.
- **Headline** (600, fluid 3.6rem–6rem, 0.9 line-height): Major section openings; uppercase and usually constrained to roughly 8–9 characters per line for a block-like silhouette.
- **Title** (600, fluid 1.9rem–2.7rem, 0.95 line-height): Program names and regional headings; uppercase with slightly looser tracking than display type.
- **Body** (400, 1rem, 1.55 line-height): Explanations and operational detail; keep most reading measures between approximately 34ch and 66ch.
- **Label** (700, 0.8rem, 0.08em tracking): Form legends, status headings, and other compact metadata; uppercase and concise.

### Named Rules

**The Statement-and-Evidence Rule.** Condensed type makes the statement; Figtree supplies the evidence, conditions, and next action. Do not set explanatory paragraphs in the display face.

**The Honest Emphasis Rule.** Highlighted words may switch to madder or sun, but should not become italic, script, or ornamental. Emphasis stays sturdy and direct.

## Layout

The system uses generous editorial fields rather than a dense application grid. Primary content aligns to a 1,220px content measure within broader 1,320px header and hero bounds. Major sections typically use two asymmetric columns, a 4–6rem gap, and 7rem vertical padding. Alternating full-width color grounds create chapter-like rhythm; bordered lists and definition rows organize evidence inside those fields.

At 800px and below, two-column sections collapse to one column, page gutters reduce to 1.25rem, and section padding reduces to 4.5rem. The mobile sequence may deliberately reorder imagery before copy when that preserves context, as in the transparency section. At 530px and below, amount choices become a 2×2 grid and complex fact rows become single-column. Display type remains large enough to preserve the editorial voice rather than shrinking into ordinary mobile headings.

Whitespace is active: large open areas around headings let the words feel consequential, while compact 0.75–1.5rem internal intervals keep controls and factual rows practical. Do not fill every field with cards.

**The Chapter-Field Rule.** Each major section should read as one clear material and narrative field. Use a strong ground, image, or rule structure rather than several nested panels.

## Elevation & Depth

Depth is selective and physical. Most sections are flat color fields separated tonally. Shadows appear on objects that plausibly sit above those fields: framed photographs, the donation card, mobile navigation, buttons on hover, and compact status notes. The shadows are broad, warm, and low-contrast rather than glossy or glass-like.

### Shadow Vocabulary

- **Raised Action** (`0 10px 24px rgba(18, 42, 44, 0.18)`): Appears only when a button lifts on hover.
- **Framed Photograph** (`18px 22px 34px rgba(18, 42, 44, 0.14)`): Gives the hero photograph a physical mounted-print presence.
- **Working Card** (`18px 22px 34px rgba(18, 42, 44, 0.30)`): Separates the donation form from the indigo field.
- **Status Slip** (`0 14px 30px rgba(18, 42, 44, 0.10)`): A restrained lift for a compact informational note.

### Named Rules

**The Physical-Object Rule.** Apply elevation only when an element behaves like a mounted photograph, paper card, temporary menu, or lifted control.

**The No-Gloss Rule.** Do not use glassmorphism, blurred translucent panels, luminous gradients, or chrome-like highlights.

## Shapes

The form language is predominantly square and framed. Buttons, inputs, amount choices, cards, and section containers use square corners. Circular geometry is reserved for the identity mark, priority markers, status icon, and large dashed thread motifs. Photographs use visible borders, inset dashed lines, captions, slight rotation, and offset shadows to resemble mounted documentary prints.

Lines are meaningful construction details: thin ink rules divide facts and program rows; dashed lines suggest thread, stitching, routes, and hand assembly. The slight irregularity belongs to decorative frames and marks, never to form alignment or reading structure.

**The Square-Tool, Round-Mark Rule.** Interactive tools remain square and dependable; circles belong to marks, indicators, and stitched motifs.

## Components

### Buttons

Buttons feel like sturdy labels attached to practical work.

- **Shape:** Square corners with an inline-flex layout, strong weight, and a wide gap between label and arrow.
- **Primary:** Ledger Ink fill with white text and compact rectangular padding; used for the main relief action on light grounds.
- **Light:** Harvest Sun fill with Ledger Ink text; used for the checkout action on dark or neutral grounds.
- **Hover / Focus:** Hover lifts the button by 3px with the Raised Action shadow. Keyboard focus uses a 3px Harvest Sun outline offset by 4px. Reduced-motion preferences remove transitions and transforms.
- **Disabled / Loading:** Disabled controls remain legible but lower to 68% opacity, use a wait cursor where appropriate, and do not lift. The checkout arrow may pulse horizontally while loading.

### Chips

Amount choices are square, bordered selection controls rather than rounded pills.

- **Style:** White fill, centered bold text, square corners, and a 2px Ledger Line border.
- **State:** The selected choice switches to Madder Thread with white text and a matching border. Focus uses a visible Harvest Sun outline.

### Cards / Containers

- **Corner Style:** Square throughout.
- **Background:** Linen Ground for working forms and Clean Paper for small informational slips.
- **Shadow Strategy:** Use the Working Card or Status Slip shadow only when the element is physically separated from its field.
- **Border:** Prefer structural rules and outlines to generic card borders.
- **Internal Padding:** 2.2rem for the donation card, 1.5rem for compact status notes; reduce carefully on narrow screens.

### Inputs / Fields

- **Style:** White field, square corners, a 2px Ledger Line container, and dark readable input text.
- **Focus:** Shift the border to Field Indigo and add a broad translucent Harvest Sun outline. Never rely on color alone to indicate keyboard focus.
- **Disabled:** Lower the input content opacity while retaining its structural border and label.
- **Error / Success:** Error text uses a deep madder tone; success text uses a deep leaf tone and may add a 4px Leaf Green outline to the containing form.

### Provider-Owned Payment Selection

The amount step leads to Stripe’s hosted Checkout page. Never draw decorative or imitation payment-method badges before checkout; describe the handoff clearly with a prominent **Donate securely** action.

Stripe’s hosted Checkout presents the methods eligible for the current device, browser, region, currency, and Stripe account configuration. Never promise a wallet universally, and never add Venmo while PayPal services are out of scope. Keep the amount-selection page in the Woven Relief Ledger system, then let Stripe own the payment-entry experience.

### Navigation

Desktop navigation is a quiet row of compact semibold links. Hover draws a 2px Madder Thread underline from left to right over 350ms using the established ease-out curve. At 800px and below, navigation becomes a white, vertically stacked paper menu positioned below the header with a low shadow; the square menu trigger remains visible in the header.

### Documentary Frames

Photography must be framed and captioned. Use cropped documentary compositions, a warm mount, a visible outline or inset dashed rule, and a plain representative-photograph caption. Slight rotation is acceptable for mounted prints, but never imply that representative licensed photography documents Hope of Light's actual program activity.

### Priority Rows

Program priorities appear as ruled editorial rows, not standalone cards. Each row pairs a simple geometric mark with an uppercase condensed title and short body statement. Marks may vary by program color and geometry while keeping the same compact scale and construction weight.

## Do's and Don'ts

### Do:

- **Do** use warm textile-inspired grounds, visible rules, dashed thread details, and mounted-print framing to create practical tactility.
- **Do** pair large condensed statements with calm, specific Figtree explanations and visible caveats.
- **Do** caption representative photography clearly and frame it as context rather than proof.
- **Do** use square, high-contrast controls with complete hover, focus, selected, disabled, loading, error, and success states.
- **Do** preserve strong mobile typography, generous breathing room, and a single clear narrative order.
- **Do** communicate practical dignity through specificity, restraint, and honest evidence boundaries.

### Don't:

- **Don't** use generic charity sentiment, heart motifs, pity-led copy, or sentimental visual shorthand.
- **Don't** use exploitative imagery, distress close-ups, savior narratives, or photographs presented as undocumented program evidence.
- **Don't** introduce glossy corporate styling, glass panels, default SaaS gradients, pill-shaped controls, or decorative 3D effects.
- **Don't** add claims, impact totals, locations, testimonials, donation conversions, or tax-status language that are not supported by verified evidence.
- **Don't** turn every content group into a floating card; preserve the broad editorial fields and ruled rows.
- **Don't** scatter accent colors, shadows, rotation, or stitched details without a structural purpose.
