# KrishiBondhu YouTube B-roll

## Use The Short Editing Copies

Import files from **`clips/`**, not the archived originals. There are **25 complete
local MP4 files**, each **1-5 seconds**, approximately **95 seconds / 110 MiB total**.
No additional network downloads were made to prepare these copies.

- 11 Pexels stock clips, shortened to the selected 3-5 second sections.
- 14 additional clips already present in the project root, converted to editing copies. Clips longer than five seconds use a five-second center section; shorter ones retain their available length.
- Standard non-fragmented, fast-start MP4; H.264, 8-bit YUV420, constant 30 fps, keyframes every 0.5 seconds, no B-frames. Existing audio is retained as AAC; mute it if using separate narration.
- Maximum 1920x1080; aspect ratio preserved. Portrait clips remain portrait, and two wide clips are 1920x960. No upscaling to 4K.
- All 25 passed full video/audio decode, three seeks per file (late, backwards, midpoint), and keyframe/index checks using local filesystem paths. Actual import in your particular editor has not been tested.

Names now include clip length, for example
`clips/S01_01_Bangladesh_Rice_Fields_Aerial_Opening_5s.mp4`.
`LOCAL_` identifies copies of your existing root-folder clips, NOT newly licensed stock.
`PORTRAIT`, `WATERMARK`, `SUBTITLES`, and `GREENSCREEN` flag editing considerations.
Source rights for `LOCAL_` footage are unverified; a short excerpt is not automatically
free to publish. Do not remove watermarks to disguise ownership.

**Current previews:**

- `clip-previews/STOCK_CONTACT_SHEET.jpg`: 11 short stock clips, scene-number order.
- `clip-previews/LOCAL_CONTACT_SHEET.jpg`: 14 additional short clips, filename order.
- Individual preview JPGs are in `clip-previews/`. Midpoint images were inspected; these do not constitute full visual playback reviews.

`EDIT_CLIPS.json` records the exact input file, selected start/duration, output format,
source metadata where known, and verification results for all 25.

The 11 original stock downloads are preserved under **`originals/`**. Your 14
root-folder source files are untouched. `SOURCES.json` retains metadata for the
original stock filenames, which now reside in `originals/`.

## Original Stock Reference

The sections below describe the 11 archived original downloads, approximately
157 seconds total, rather than the shorter editing copies in `clips/`.

Open `previews/CONTACT_SHEET.jpg` to see all 11 original stock clips, left to right, top to bottom
in the order listed below. Individually named preview JPGs are also in `previews/`.

## Shot Plan

Scene numbers follow the nine-scene script supplied in chat. If the final edit
uses the timing of `docs/YOUTUBE_SCRIPT.md`, move the shots to the matching topic;
these are suggested cuts, not a replacement narration script.

| Scene | Filename | Length | Suggested use |
| --- | --- | --- | --- |
| 1: Problem | `S01_01_Bangladesh_Rice_Fields_Aerial_Opening.mp4` | 27.8 s | Use 4-6 seconds to establish rural agriculture. Daylight, NOT sunrise. |
| 1: Problem | `S01_02_Bangladesh_Green_Rice_Fields_Alternate.mp4` | 7.5 s | Use 3-4 seconds of green paddy fields; distant person visible. |
| 1: Problem | `S01_03_Healthy_Rice_Plants_Closeup_Illustrative.mp4` | 14.7 s | Use 2-3 seconds before your actual spotted-leaf shot. These are healthy plants. |
| 2: Solution | `S02_01_Hand_Holding_Phone_GREENSCREEN_Optional.mp4` | 8.7 s | Optional 2-3 second phone reveal. Replace the GREEN screen with your actual UI; otherwise omit. |
| 5: Soil | `S05_01_Hands_Handling_Seedlings_And_Soil.mp4` | 18.7 s | Use 2-4 seconds for healthy soil/plant growth, then show the actual regional soil-guidance page. |
| 5: Soil | `S05_02_Hands_Holding_Soil_Closeup.mp4` | 3.9 s | Generic hands holding soil; optional short insert, not a soil-testing demonstration. |
| 6: Weather | `S06_01_Tropical_Rain_On_Banana_Leaves.mp4` | 25.0 s | Use 3-4 seconds of tropical rainfall. Weather imagery only. |
| 6: Weather | `S06_02_Monsoon_Rain_On_Green_Leaves.mp4` | 5.8 s | Use 2-3 seconds of rain, then cut to the actual district forecast. |
| 7: Market | `S07_01_Bangladesh_Vegetable_Market.mp4` | 9.6 s | Use 3-4 seconds of a vegetable stall, then show our price table. |
| 7: Market | `S07_02_Dhaka_Market_Yellow_Melons.mp4` | 16.3 s | Use 2-3 seconds of produce detail as an alternate market insert. |
| 9: Closing | `S09_01_Bangladesh_Fields_Aerial_Closing.mp4` | 19.5 s | Use 5-7 seconds for the closing landscape/end card, or reuse the opening field for continuity. |

Aim for approximately 35-50 seconds of selected stock footage across the final
four-minute video, leaving most of the runtime for real product demonstrations.
Do not use the full length of every clip just because it is available. Mute stock
audio unless you deliberately want it; record narration and Bangla playback separately.

## Record These Yourself

- Scene 1: a real brown-spotted rice leaf matching the story. No verified reusable disease-leaf clip was found; healthy stock leaves must not stand in for disease evidence.
- Scene 3: actual image upload, inference, boxes/confidence, and returned treatment guidance. No fabricated scan animation or sample card presented as a real result.
- Scene 4: actual Bangla question and complete Bangla voice playback. No English narration over it. Verify the installed app uses the live API; otherwise use the web-only variant.
- Scenes 5-7: real soil-guidance, weather, and marketplace screens. Soil guidance is regional information, not a lab test of the farmer's soil; show dated fallback prices honestly.
- Scene 8: actual hosted AI, model card, and repository captures, using the three-shot technical montage in the existing script.
- Scene 9: your actual logo, team name, and links. Do not imply the stock farmer/vendor is a KrishiBondhu user.

No reliable Bangladesh sunrise, worried-farmer close-up, diseased-leaf video,
or fertilizer-misuse footage was selected. Do not claim the daytime aerial is
sunrise or portray normal planting as fertilizer misuse. Use a shorter truthful
opening rather than force unsuitable footage into every sentence.

## Sources And License

Downloaded on 2026-11-17 from Pexels. The [Pexels License](https://www.pexels.com/license/)
permits free use, editing, and YouTube publication; attribution is not required
but appreciated. It is NOT a public-domain or Creative Commons license.

Do not imply endorsement by identifiable people, portray them offensively,
sell unaltered stock copies, or redistribute these clips as a stock collection.
Keep this folder local for editing; downloaded MP4s/previews are Git-ignored.
The exact asset URLs, creators, creator locations, and measured media properties
are in `SOURCES.json`. A creator's home location is not proof of filming location.

| Clip | Creator | Original source | Geography / caution |
| --- | --- | --- | --- |
| S01_01 | Emrul Kausar Emon | [Pexels 30697578](https://www.pexels.com/video/scenic-aerial-view-of-bangladesh-s-lush-rice-fields-30697578/) | Source explicitly identifies Bangladesh; not independently geolocated. |
| S01_02 | Emrul Kausar Emon | [Pexels 30697494](https://www.pexels.com/video/lush-green-rice-fields-in-rural-bangladesh-30697494/) | Source explicitly identifies Bangladesh; not independently geolocated. |
| S01_03 | Nothing Ahead | [Pexels 39614049](https://www.pexels.com/video/close-up-of-vibrant-green-rice-plants-in-field-39614049/) | Creator based in Philippines; filming location unverified. Illustrative close-up. |
| S02_01 | Mger Akopian | [Pexels 12280159](https://www.pexels.com/video/hand-holding-phone-12280159/) | Filming location unverified; visibly green-screen phone in a park, not a field. |
| S05_01 | K | [Pexels 9737857](https://www.pexels.com/video/close-up-of-person-planting-seedlings-9737857/) | Filming location unverified; seedlings/soil handling rather than a soil test. |
| S05_02 | Sergei Skrynnik | [Pexels 11960802](https://www.pexels.com/video/close-up-view-of-land-in-hands-11960802/) | Creator based in Russia; red outdoor jacket visible. Optional generic insert, not Bangladesh documentary evidence. |
| S06_01 | Srinivas Kashyap | [Pexels 32089669](https://www.pexels.com/video/tropical-rainfall-on-banana-leaves-in-slow-motion-32089669/) | Creator based in India; filming location unverified. No banana-disease claim. |
| S06_02 | Shilpesh Patil | [Pexels 27135368](https://www.pexels.com/video/rain-27135368/) | Creator based in India; filming location unverified. |
| S07_01 | Sky Bangla | [Pexels 34402895](https://www.pexels.com/video/vibrant-vegetable-market-in-bangladesh-34402895/) | Bangladesh identified in source; people visible. Not a testimonial. |
| S07_02 | Somogro Bangladesh | [Pexels 36483611](https://www.pexels.com/video/vibrant-yellow-melons-at-a-bustling-market-36483611/) | Bangladesh/Dhaka source tags; people visible in background. |
| S09_01 | Arif Rifat | [Pexels 17776646](https://www.pexels.com/video/beautiful-bangladeshi-landscape-17776646/) | Source explicitly identifies Bangladesh; not independently geolocated. |

Suggested optional YouTube credit:

> Stock B-roll: Pexels contributors Emrul Kausar Emon, Arif Rifat, Nothing Ahead,
> Mger Akopian, K, Sergei Skrynnik, Srinivas Kashyap, Shilpesh Patil, Sky Bangla,
> and Somogro Bangladesh. Used under the Pexels License. Opening scenario and
> stock footage are illustrative, not customer testimonials.

Only credit contributors whose clips you actually use. Show "Illustrative
scenario" during the opening, as required by the existing script.

## Verification

All clips were probed for format, duration, dimensions, and codec. Midpoint
preview frames were visually inspected. Full video-stream decode checks are
recorded per clip in `SOURCES.json`; this is not a full visual playback review.
