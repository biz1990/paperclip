---
name: media-rights-check
description: Check that a client may give us the photos, footage, faces, voices, music, logos, and styles in a media job before any work starts. Record the evidence, refuse or narrow jobs that fail, and keep the record for delivery.
key: paperclipai/optional/content/media-rights-check
recommendedForRoles:
  - cmo
  - pm
  - general
tags:
  - media
  - copyright
  - consent
  - video
  - legal
---

# Media Rights Check

Run this before any media job, and again when the client sends new material. A video made from material the client may not use can hurt the client, the people in it, and this company. It is not a technicality.

You are not a lawyer. When a case is unclear, stop and ask the board. Do not guess in favor of the job.

## 1. List every input

Make a table in the `media-rights` document on the task:

| Input | Type | Owner | Evidence | Result |
| --- | --- | --- | --- | --- |
| product.jpg | Product photo | Client | Client's own product, client says they took it | OK |
| film.mp4 | Live-action footage | ? | none yet | Waiting |

Types: product photo, other photo, footage, a person's face or body, a voice, music, logo or trademark, font, a style reference.

## 2. Check each type

- **Product photos and logos:** the client owns the product or brand, or the brand owner agreed. Photos taken by someone else need the photographer's licence.
- **Footage:** the client made it or holds a licence that allows editing and derived works. A film, a TV show, or a clip from a platform the client does not own fails.
- **Faces, bodies, voices:** every recognizable person agreed to this use, in writing, including the change into animation or another look. A minor needs a parent's or guardian's agreement. Turning a real person into a different-looking character still uses their likeness.
- **Music:** licensed for this use and these channels, or replaced with licensed or generated music.
- **Style references:** describe the look in plain words ("hand-drawn lines, watercolor color, thick outlines"). Do not copy a named studio's or artist's signature style, a known character, or a specific copyrighted frame.
- **Fonts and stock:** licence allows commercial video use.

Ask the account lead to collect missing evidence from the client. Store links to the evidence, not passwords or personal ID documents.

## 3. Decide

- **All OK:** write "Quyền sử dụng: ĐẠT" and start the job.
- **Some inputs fail, the rest are fine:** narrow the job. Drop or replace the failing inputs (licensed music instead of the song, an invented character instead of a real person) and tell the client before you start.
- **The core input fails** (footage the client does not own, a person who did not agree): refuse the job. Tell the analysis lead and the account lead why, in one short paragraph.
- **Unclear:** create a `request_board_approval` approval with the table and your recommendation. Do not start until the board decides.

## Always refuse

- Content that shows a real person doing or saying something they did not do, meant to look real.
- Sexual content of real people, and any content involving minors in a harmful way.
- Material made to deceive, such as fake testimonials or fake news footage.

## At delivery

Attach the `media-rights` table to the delivery task. The compliance check reads it. AI-generated scenes are listed so the client knows which shots are generated.
