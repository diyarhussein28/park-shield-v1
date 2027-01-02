# Folge 1 (Version 2) — animation plan

Source: `source.mp4` (46.5 s, 720 × 1280, 25 fps), made outside this repo. The stylised 3D stills
(Lena, Jonas, the old man in the estate car) only move as Ken Burns pans today. Goal (owner,
2026-12-04): the characters move and speak with emotions that fit the story. **Dialogue in German.**
The real app screens (8–30 s) stay unchanged.

## Done locally on 2026-12-04 (no credits)

The owner asked to go ahead at once with zero credits. `out/folge1-v2-animiert.mp4` keeps the original
audio and voices and animates the characters locally (`tools/`, see its README): Wav2Lip mouths synced to the
existing German voices (Lena „Na super.“ and „Schon gut. Danke fürs Beeilen.“, Jonas „Entschuldigung! …“,
the old man „Hm. Gar nicht dumm.“), blinks, brows for each emotion, smiles, nods, breathing, Jonas'
camera running with him, breath clouds and the phone buzzing next to sleeping Jonas. It is a 2.5D warp of the
stills, not new footage; the AI video plan below stays for a fuller version after 2026-12-18.

## Budget

On 2026-12-04 ElevenLabs had 618 credits left (Higgsfield 0), which is not enough for one clip. The
monthly 90,000 credits return on **2026-12-18 21:40 UTC**. Estimate for this plan: about 25,000–30,000
credits.

- Kling 2.5 Turbo image-to-video, 5 s: 2,125 credits per clip.
- OmniHuman 1.5 lip-sync: about 3,068 credits per 3.2 s.
- `eleven_multilingual_v2` voices: small.

## Shots

Each shot starts from its own frame of `source.mp4` as the first image, so the style stays identical.

| #   | Time  | Shot                                         | Motion and emotion                                                                    | Line (German)                                    | Tool          |
| --- | ----- | -------------------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------- |
| 1   | 0–2.5 | Lena in the garage door, car blocked outside | She steps forward, shoulders drop, a tired sigh, snow falling, keys swing in her hand | (voice-over) „4:54. Frühdienst um halb sechs.“   | Kling 5 s     |
| 2   | 2.5–5 | Lena bent over the blue car                  | Looks left and right for a note, rubs her forehead, frustrated                        | „Na super. Kein Zettel. Keine Nummer.“           | OmniHuman     |
| 3   | 5–8   | Hand with phone at the decal                 | Mitten brings the phone to the decal, NFC rings pulse, small relieved nod             | „Handy dran … fertig.“                           | Kling 5 s     |
| 4   | 30–32 | Jonas asleep on the sofa, phone on the table | Phone lights up and buzzes, Jonas startles awake, eyes wide                           | „Hä? … Oh nein!“                                 | Kling 5 s     |
| 5   | 32–35 | Jonas runs through the snow in pyjamas       | Running, breath clouds, embarrassed and panicked face                                 | (breathing)                                      | Kling 5 s     |
| 6   | 35–38 | Jonas reaches Lena                           | Out of breath, rubs his neck, apologetic smile; Lena first strict, then she smiles    | Jonas: „Tut mir echt leid!“ Lena: „Passt schon.“ | OmniHuman × 2 |
| 7   | 40–44 | Old man in the estate car                    | Leans forward, looks at the decal on his windscreen, raises an eyebrow, a small grin  | „Hm. Gar nicht dumm.“                            | OmniHuman     |

Voices: Lena = the same voice as in the other episodes (`mixlib.SPEAKER_NAME`), Jonas = young male, the
old man = older male, all `eleven_multilingual_v2`, German.

## Steps after 2026-12-18

1. Extract the start frame of each shot (`ffmpeg -ss <t> -frames:v 1`) and push it, so it can be
   attached as a reference.
2. Create one flow and generate the voices first, so the lip-sync length is known.
3. Run Kling for shots 1, 3, 4 and 5 and OmniHuman for 2, 6 and 7. Download with the exact `master_url`.
4. Cut the clips in place of the stills; keep the subtitles, the app screens and the end card unchanged.
5. Check stills from every shot before publishing.
