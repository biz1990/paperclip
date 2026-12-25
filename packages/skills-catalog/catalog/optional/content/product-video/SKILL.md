---
name: product-video
description: Turn a client's product photo into a short video without changing the product. Plan shots, keep the real product pixels in product shots, use AI motion only for surroundings, and check label, color, and logo fidelity before delivery.
key: paperclipai/optional/content/product-video
recommendedForRoles:
  - cmo
  - general
tags:
  - media
  - video
  - product
  - openmontage
  - comfyui
---

# Product Video

Use this when a client gives one or more product photos and wants a video: an ad, a reel, a marketplace clip, a launch teaser.

The rule that decides everything: **the product must stay exactly the product.** AI image-to-video models often change label text, logos, colors, and shape. A wrong label is a failed delivery, however good the motion looks.

## 0. Before you start

- `media-rights-check` passed for every photo, logo, and piece of music.
- The brief answers: channel, aspect ratio (9:16, 16:9, 1:1), length, message, CTA, on-screen text and prices, voice-over or not, music or not, deadline, budget.
- Ask for the largest original photo the client has, and more angles if they have them. One front photo cannot show the back.

## 1. Prepare the photo

In the OpenMontage workspace:

- `bg_remove` cuts the product out onto a transparent background.
- `upscale` raises resolution when the photo is small for the target frame.
- `color_grade` only on backgrounds, never on the product cut-out.

Save the cut-out as the **master product asset**. Every product shot uses this file.

## 2. Plan the shots

Write a shot list of 4 to 6 shots and get the media lead's approval, then the board's:

| Shot | Seconds | What we see | How it is made |
| --- | --- | --- | --- |
| 1 Hook | 0–3 | Close-up of the cap, light sweep | Master asset, Remotion zoom and light sweep |
| 2 Product | 3–8 | Product turns slowly | Master asset, 2.5D parallax turn |
| 3 In use | 8–15 | Product on a gym bench, morning light | AI background, master asset composited on top |
| 4 Benefit | 15–22 | Three short benefit lines | Text animation over master asset |
| 5 CTA | 22–25 | Logo, price, "Nhắn tin ngay" | Brand assets |

Two kinds of shots:

- **Product shots:** use the master asset itself. Make the motion in the composition (Remotion or HyperFrames): zoom, pan, parallax, light sweeps, shadows, a fake turn of up to about 30°. No pixel of the product is generated.
- **Scene shots:** generate the surroundings with AI, then composite the master asset on top. Use `comfyui_video` or `wan_video` locally, or `kling_o3_fal_video` for the hero shot when the budget allows.

Generate the product itself with image-to-video only when the client accepts small changes in writing. Then check every frame as in step 4.

## 3. Prompts

Scene prompt (surroundings only, no product in it):

```
Phòng gym buổi sáng, ánh nắng chiếu xiên qua cửa sổ, ghế tập gỗ ở giữa khung hình,
khoảng trống trên ghế để đặt sản phẩm, máy quay trượt chậm sang phải, 5 giây,
không chữ, không logo, không người.
```

When the product must move in an AI shot:

```
Giữ nguyên hình dạng, màu sắc, nhãn và chữ trên sản phẩm, không thêm chi tiết mới.
Máy quay xoay chậm quanh sản phẩm, nền studio trắng, ánh sáng mềm từ trái, 5 giây.
```

Put all text, prices, and logos in the composition, never in a prompt. Models misspell Vietnamese diacritics.

## 4. Check before delivery

Sample frames with `frame_sampler` and compare them with the original photo:

- Label text, logo, and colors match the photo in every product frame.
- Shape and proportions match. No extra parts, no melted edges.
- Prices, claims, and CTA match the brief word for word.
- Aspect ratio, length, safe areas for the channel's buttons, subtitles.
- Music and voice licensed as recorded in `media-rights`.

Fix or remake any shot that fails. Then deliver the MP4 and a still of each shot, and mark the task done for the compliance check.
