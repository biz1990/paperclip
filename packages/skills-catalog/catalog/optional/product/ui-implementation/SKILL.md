---
name: ui-implementation
description: Build or review a user interface that matches the design and works for every user. Layout from the design, responsive breakpoints, states (loading, empty, error), accessibility to WCAG 2.2 AA, and Vietnamese or other text that fits.
key: paperclipai/optional/product/ui-implementation
recommendedForRoles:
  - designer
  - engineer
  - qa
tags:
  - ui
  - frontend
  - accessibility
  - responsive
---

# UI Implementation

A screen is done when it looks like the design, works on the client's devices, and every user can use it, including with a keyboard or a screen reader.

## When to use

- A task builds or changes a screen, a form, or a component.
- The UX team reviews a build before UAT.

## Before you build

- Get the design or wireframe and the client's description. List each screen, its states, and the breakpoints (for example 390 px phone, 768 px tablet, 1366 px laptop).
- Reuse the project's components and design tokens (colors, spacing, type sizes). Do not add new colors or sizes by hand.

## Every screen has all its states

- **Loading:** a skeleton or spinner, and no layout jump when data arrives.
- **Empty:** says what goes here and how to add the first item.
- **Error:** says what failed and what to do, with a retry where it helps. Never a raw error code alone.
- **Success and partial:** confirms the action; long lists paginate or scroll.

## Forms

- Each field has a visible label (not only a placeholder) and a hint for the format.
- Validate on submit and on leaving a field. Errors sit next to the field and say how to fix them.
- Disable the submit button while sending and prevent double submit.

## Accessibility (WCAG 2.2 AA)

- Text contrast at least 4.5:1 (3:1 for large text and icons).
- Everything works with the keyboard in a logical order, with a visible focus ring.
- Images have alt text; icon buttons have an accessible name.
- Touch targets at least 24 × 24 px. Nothing depends on color alone.

## Text and language

- Vietnamese text is longer than English and has diacritics: check that labels do not overflow or clip, and that the font renders every character.
- Dates, numbers, and currency use the client's locale (for example `28/11/2026`, `1.250.000 ₫`).

## Check before hand-off

Open each screen at every breakpoint, tab through it with the keyboard, and try each state. Attach screenshots of each breakpoint to the pull request.
