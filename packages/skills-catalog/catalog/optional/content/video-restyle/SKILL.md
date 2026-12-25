---
name: video-restyle
description: Turn client-owned live-action footage into an animated look, shot by shot. Lock a style and character sheets, run a paid pilot first, restyle each shot with motion control, keep the original audio, and check consistency before delivery.
key: paperclipai/optional/content/video-restyle
recommendedForRoles:
  - cmo
  - general
tags:
  - media
  - video
  - animation
  - style-transfer
  - openmontage
  - comfyui
---

# Video Restyle

Use this when a client wants footage with real actors turned into an animated or illustrated look: an ad, a music clip, a short film, a training video.

This is the most expensive and least predictable media job. Cost and time grow with every second of footage. Never quote the full job before the pilot in step 3.

## 0. Gate: rights

Run `media-rights-check` first. Every recognizable actor must have agreed, in writing, to being turned into an animated character, and the client must hold the rights to the footage and the music. If not, stop. Do not restyle footage of films, shows, or other people's clips.

## 1. Break the footage into shots

- `scene_detect` splits the footage into shots. `frame_sampler` takes a key frame from each.
- Make a shot table: number, start and end time, length, people in it, camera movement, difficulty (close faces, hands, fast motion, crowds are hard).
- Keep the original audio track aside. Dialogue and sound stay as they are.

Tell the client the total length and the hard shots. Suggest cutting or simplifying hard shots if the budget is tight.

## 2. Lock the style

- Describe the style in plain words: line, color, shading, texture, level of detail. Do not name or imitate a specific studio, artist, or known character.
- Make 2 or 3 **style frames** from key frames of different shots.
- Make a **character sheet** for each main person: face front and side, outfit, colors. Train or pick a character LoRA when the job is long enough to need it.
- The client and the board approve the style frames and character sheets. After that, the style does not change without a change request.

## 3. Pilot

Restyle 10 to 15 seconds that include the hardest kind of shot in the job. Record the real cost and the time per second of footage. Quote the full job from these numbers, plus a margin for remakes. The board approves the quote before the full run.

## 4. Restyle each shot

Choose per shot:

- **Cloud, best consistency:** `kling_o3_fal_video` with `video_to_video_reference`, the shot as the source and the approved style frame as the reference. `runway_video` is the fallback.
- **Local GPU:** `wan_video` with `video_to_video`, or a ComfyUI workflow that adds depth or pose control so the motion follows the actor, plus the character LoRA. Keep `strength` low enough that motion and timing stay the same.

Prompt for each shot:

```
Hoạt hình vẽ tay, nét viền đậm, màu nước nhẹ, bóng đổ đơn giản.
Giữ nguyên chuyển động, bố cục, góc máy và nhịp của cảnh gốc.
Nhân vật: [tên trong bảng nhân vật] — tóc ngắn đen, áo khoác xanh, giữ nguyên khuôn mặt theo bảng nhân vật.
Không thêm chữ, không thêm người.
```

Keep the same seed, settings, and reference for every shot of a scene.

## 5. Put it back together

- Join the shots in order with their original timing and the original audio.
- `face_restore` only for small face glitches, and only if it keeps the drawn style.
- `color_grade` to match color across shots.

## 6. Check before delivery

Use `visual_qa` and watch the whole video at full size:

- Flicker between frames, faces that change between shots, broken hands, objects that appear or vanish.
- Each character matches the character sheet in every shot.
- Lips and actions still match the audio.
- Length and timing match the source exactly.

Remake failed shots, not the whole video. Deliver the video, the shot table with what was cloud or local, and the `media-rights` table. Then mark the task done for the compliance check.

## Limits to tell the client

- Short videos work best. Long films cost a lot of GPU time and are hard to keep consistent.
- Close faces, hands, and fast action fail most often.
- Results are close to the approved style frames, not identical in every frame.
