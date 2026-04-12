# Symposium Avatar Generation Plan

> 8 historical figures, each needing a stylized 3D bust avatar compatible with
> TalkingHead (Three.js, GLB, ARKit + Oculus viseme blend shapes).

## Approach: Two-Phase Pipeline

This follows the same pipeline proven with the Dreamfinder avatar in
`embodied-dreamfinder/`:

1. **Phase 1 — Base mesh generation** (Meshy AI text-to-3D or image-to-3D)
2. **Phase 2 — Retopology + blend shapes** (Fiverr specialist or Faceit + Blender script)
3. **Phase 3 — GLB patching** (existing `patch-glb.js` from embodied-dreamfinder)

Meshy generates the stylized mesh with textures. A Fiverr artist (or Faceit
add-on) adds the 67 blend shapes (52 ARKit + 15 Oculus visemes). Then
`patch-glb.js` handles viseme prefix renaming, skeleton shimming, and scale
correction.

---

## 1. Reference Portraits & Meshy Prompts

### Style Direction

All 8 figures should share a cohesive aesthetic: **Pixar-meets-Ghibli stylized
bust**. Warm, approachable, slightly exaggerated features. Big expressive eyes.
NOT photorealistic. This matches the existing Dreamfinder model's visual
language so the symposium feels like a unified cast.

Art style keyword string to append to all prompts:
```
stylized cartoon bust, Pixar meets Studio Ghibli aesthetic, warm lighting,
expressive eyes, head and shoulders portrait, soft shading, 3D render
```

---

### 1. Alan Turing (1912-1954)

**Reference portrait:** The 1951 Elliott & Fry photograph — three-quarter
profile, suit and tie, direct gaze. This is THE iconic Turing image, used on
the Bank of England PS50 note and virtually all media. Available via the
National Portrait Gallery (NPG x27078) and widely reproduced on Wikipedia.

**Source:** National Portrait Gallery, London (NPG x27078). Copyright status:
the photographer (Elliott & Fry studio) closed in 1963; rights managed by NPG.
The image is widely available and frequently reproduced.

**Special considerations:** Only a handful of photographs of Turing exist. The
1951 portrait is by far the most recognizable.

**Meshy text-to-3D prompt:**
```
Stylized 3D bust of a 1940s British mathematician, short dark wavy hair parted
to the side, thin face, prominent cheekbones, wearing a tweed jacket with white
shirt and dark tie, thoughtful direct gaze, slight enigmatic smile. Pixar meets
Studio Ghibli aesthetic, warm lighting, expressive eyes, head and shoulders
portrait, soft shading, 3D character render.
```

---

### 2. Kurt Godel (1906-1978)

**Reference portrait:** The 1950s Princeton-era photograph — round spectacles,
receding hairline, suit, serious but gentle expression. Used across Wikipedia
and academic publications.

**Source:** Institute for Advanced Study, Princeton. Widely reproduced. Multiple
versions exist on Wikimedia Commons.

**Special considerations:** Godel was famously reclusive and few good
photographs exist from his later years. The Princeton-era photos with his
distinctive round glasses are the most recognizable.

**Meshy text-to-3D prompt:**
```
Stylized 3D bust of a 1950s Austrian-American logician and mathematician,
round wire-rimmed spectacles, receding dark hair combed back, thin scholarly
face, wearing a dark suit with white shirt and tie, quiet intense gaze,
thoughtful expression. Pixar meets Studio Ghibli aesthetic, warm lighting,
expressive eyes, head and shoulders portrait, soft shading, 3D character render.
```

---

### 3. Claude Shannon (1916-2001)

**Reference portrait:** The Bell Labs publicity photo from the 1950s — clean-cut,
boyish grin, often shown juggling or with mechanical devices. The most commonly
used image shows him in a suit with a warm, slightly mischievous smile.

**Source:** Bell Labs / Nokia archives. Widely reproduced on Wikipedia and in
tech media.

**Special considerations:** Shannon was known for his playfulness (juggling,
unicycling, building gadgets). The avatar should capture this playful energy,
not just look like another suited academic.

**Meshy text-to-3D prompt:**
```
Stylized 3D bust of a 1950s American engineer and mathematician, clean-cut
short dark hair, boyish handsome face with a playful mischievous grin, wearing
a white dress shirt with sleeves slightly rolled, youthful energetic expression,
bright intelligent eyes. Pixar meets Studio Ghibli aesthetic, warm lighting,
expressive eyes, head and shoulders portrait, soft shading, 3D character render.
```

---

### 4. John Nash (1928-2015)

**Reference portrait:** The Princeton faculty photo from the 1950s — young Nash
with dark hair, intense gaze, angular features. This is the pre-illness image
most people associate with the "A Beautiful Mind" era.

**Source:** Princeton University archives. Widely reproduced.

**Special considerations:** The public image of Nash is heavily influenced by
Russell Crowe's portrayal. The avatar should reference the actual man — sharper
features, more intensity than Hollywood softened.

**Meshy text-to-3D prompt:**
```
Stylized 3D bust of a 1950s American mathematician, dark wavy hair swept back,
sharp angular handsome face, intense piercing blue eyes, strong jaw, wearing a
dark academic jacket with open collar, brooding intellectual expression with
slight confidence. Pixar meets Studio Ghibli aesthetic, warm lighting,
expressive eyes, head and shoulders portrait, soft shading, 3D character render.
```

---

### 5. Ada Lovelace (1815-1852)

**Reference portrait:** The 1840 watercolor by Alfred Edward Chalon — profile
view with elaborate dark ringlet curls, off-shoulder dress with lace. This is
the canonical Lovelace image used everywhere.

**Source:** Public domain (painted 1840, artist died 1860). Available via
Wikimedia Commons and Science Museum, London.

**Special considerations:** NO photographs exist of Lovelace — she died in 1852,
before portrait photography was widespread. All references are paintings and
engravings. The Chalon watercolor is universally used. The avatar should
interpret the painting's spirit rather than try to replicate the painting style
itself. A daguerreotype-era aesthetic would be anachronistic but interesting;
the Pixar-Ghibli style sidesteps the period-accuracy question entirely.

**Meshy text-to-3D prompt:**
```
Stylized 3D bust of a young Victorian-era woman mathematician, dark hair in
elegant ringlet curls framing her face, intelligent warm brown eyes, delicate
features with a determined expression, wearing a purple off-shoulder Victorian
dress with white lace collar, pearl earrings. Pixar meets Studio Ghibli
aesthetic, warm lighting, expressive eyes, head and shoulders portrait, soft
shading, 3D character render.
```

---

### 6. John von Neumann (1903-1957)

**Reference portrait:** The 1940s-era photograph — round face, balding,
well-dressed in a suit, often with a slight smile suggesting someone who finds
everything faintly amusing.

**Source:** Los Alamos National Laboratory / Library of Congress. Public domain
(US government work). Widely reproduced.

**Special considerations:** Von Neumann was known for being impeccably dressed,
sociable, and having an almost supernatural memory. The avatar should convey
warmth and quiet brilliance, not austerity.

**Meshy text-to-3D prompt:**
```
Stylized 3D bust of a 1940s Hungarian-American mathematician, round jovial
face, balding with short dark hair on the sides, warm amused expression with a
knowing slight smile, wearing an immaculate pinstripe suit with pocket square
and silk tie, confident relaxed posture. Pixar meets Studio Ghibli aesthetic,
warm lighting, expressive eyes, head and shoulders portrait, soft shading, 3D
character render.
```

---

### 7. Norbert Wiener (1894-1964)

**Reference portrait:** The MIT publicity photo — thick round glasses, portly
build, disheveled professorial look, often with a cigar. The "absent-minded
professor" archetype.

**Source:** MIT Museum / MIT archives. Widely reproduced.

**Special considerations:** Wiener's distinctive look (thick glasses, rotund
build, rumpled appearance) is highly characterful and should translate well to
a stylized 3D model. He looked exactly like the stereotype of a professor —
which makes him very readable as an avatar.

**Meshy text-to-3D prompt:**
```
Stylized 3D bust of a 1950s American mathematician professor, thick round
bottle-cap glasses, round chubby face, thinning grey hair, bushy eyebrows,
wearing a rumpled tweed jacket with bow tie, slightly disheveled absent-minded
professor look, kindly but intense expression. Pixar meets Studio Ghibli
aesthetic, warm lighting, expressive eyes, head and shoulders portrait, soft
shading, 3D character render.
```

---

### 8. Edsger Dijkstra (1930-2002)

**Reference portrait:** The University of Texas at Austin faculty photo — thin
face, receding hairline, wire-rimmed glasses, often wearing a casual shirt
rather than a suit. Later photos show him more gaunt and austere.

**Source:** University of Texas archives / Dijkstra's own website (EWD archive).
Widely reproduced.

**Special considerations:** Dijkstra had a very distinctive face — angular, thin,
almost ascetic. He was known for his formality in thought but informality in
dress (especially in his Texas years). The avatar should convey intellectual
severity tempered by dry wit.

**Meshy text-to-3D prompt:**
```
Stylized 3D bust of a Dutch computer scientist, thin angular face, receding
hairline with sparse grey hair, wire-rimmed rectangular glasses, prominent nose,
wearing a plain button-down shirt with open collar, austere but intelligent
expression with a hint of dry amusement, sharp observant eyes. Pixar meets
Studio Ghibli aesthetic, warm lighting, expressive eyes, head and shoulders
portrait, soft shading, 3D character render.
```

---

## 2. Meshy AI — Generation Strategy

### Text-to-3D vs Image-to-3D

Two approaches are available:

| Approach | Pros | Cons |
|---|---|---|
| **Text-to-3D** | No reference image needed; prompt gives full creative control; works well for stylized characters | Less control over likeness; may need multiple iterations |
| **Image-to-3D** | Better likeness fidelity; can use AI-generated concept art as input | Requires generating 2D concept art first (extra step); Meshy interprets photos literally which fights the stylized goal |

**Recommendation: Text-to-3D** for most figures, because:
- We want stylized Pixar/Ghibli, not photorealistic — text prompts give better style control
- Historical photos are black-and-white, which confuses Meshy's texturing
- For Lovelace, no photo exists anyway
- Generate 3-4 variations per figure and pick the best

**Exception: Image-to-3D** could be useful if we first generate AI concept art
(e.g. via Midjourney or DALL-E) of each figure in the target Pixar-Ghibli style,
then feed that 2D image to Meshy. This is a two-step pipeline but gives the
most control over both likeness AND style.

### Batch Mode

Meshy supports batch mode — up to 10 images simultaneously for image-to-3D.
Since we have exactly 8 figures, one batch run could generate all base meshes
at once.

### API Automation

The Meshy API (REST, async) supports full automation:

```
POST https://api.meshy.ai/openapi/v1/text-to-3d
Authorization: Bearer <API_KEY>
Content-Type: application/json

{
  "mode": "preview",
  "prompt": "<character prompt>",
  "art_style": "cartoon",
  "should_remesh": true,
  "topology": "quad",
  "target_polycount": 30000
}
```

A script could:
1. POST all 8 prompts to create tasks
2. Poll `GET /openapi/v1/text-to-3d/{task_id}` until status = `SUCCEEDED`
3. Download GLB from the `model_urls.glb` field in the response
4. Repeat with `mode: "refine"` for the selected preview to get final quality

**Credit cost per model:** 20 credits (Meshy-6) or 5 credits (older models) for
preview, plus 10 credits for texturing = ~30 credits per model for Meshy-6.

---

## 3. Blend Shape Pipeline (TalkingHead Compatibility)

### The Problem

Meshy-generated models do **NOT** include blend shapes or facial rigs. They
output static textured meshes. TalkingHead requires 67 specific blend shapes:
- 52 ARKit face tracking shapes (eyeBlinkLeft, jawOpen, mouthSmileLeft, etc.)
- 15 Oculus viseme shapes (viseme_aa, viseme_PP, viseme_SS, etc.)

### The Solution — Same Pipeline as Dreamfinder

The Dreamfinder avatar used a two-step Fiverr commission:

1. **Character modeller** created the base mesh with clean face topology
2. **Blend shape specialist** (Fhamhi on Fiverr) added all 67 shapes

For the symposium avatars, Meshy replaces step 1 (base mesh generation), but
step 2 remains the same — a human artist adds blend shapes in Blender.

### Pipeline Detail

```
Meshy text-to-3D
  |
  v
GLB with static mesh + PBR textures
  |
  v
Import to Blender, clean up mesh if needed (merge doubles, fix normals)
  |
  v
Fiverr artist OR Faceit add-on:
  - Retopology (if Meshy mesh is too dense/irregular)
  - Add 52 ARKit blend shapes (shape keys in Blender)
  - Add 15 Oculus viseme shapes
  - Mixamo-compatible skeleton (55+ bones, facial chain)
  |
  v
Export GLB with embedded blend shapes
  |
  v
patch-glb.js (from embodied-dreamfinder):
  - Rename bare viseme names -> viseme_XX prefix
  - Add 52 dummy skeleton bones TalkingHead validates
  - ScaleWrapper node (cm -> m if needed)
  |
  v
Production GLB ready for TalkingHead
```

### Alternative: Faceit (DIY, No Fiverr)

[Faceit](https://faceit-doc.readthedocs.io/) is a paid Blender add-on (~$40)
that can auto-generate ARKit blend shapes on custom models. The TalkingHead repo
includes a Blender script (`build-visemes-from-arkit.py`) that derives the 15
Oculus visemes from the ARKit shapes.

Pipeline with Faceit:
1. Import Meshy GLB into Blender
2. Run Faceit to generate 52 ARKit shapes
3. Run `build-visemes-from-faceit-phonemes.py` to create 15 Oculus visemes
4. Export GLB
5. Run `patch-glb.js`

**Trade-off:** Faceit is cheaper but requires Blender skill and the results
may need manual cleanup. For 8 models, the per-model effort adds up. The
Dreamfinder project chose Fiverr and the quality was excellent.

---

## 4. Cost Estimates

### Option A: Meshy + Fiverr (Recommended)

| Item | Per model | x8 models | Notes |
|---|---|---|---|
| Meshy Pro subscription | - | $20/month | 1000 credits/month, enough for 8 models + iterations |
| Meshy credits (text-to-3D) | ~30 credits | ~240 credits | Preview + refine + texture per model |
| Extra iterations/rerolls | ~60 credits | ~480 credits | Assume 2-3 attempts per figure |
| Fiverr: retopo + 67 blend shapes | ~$30-50 | $240-400 | Based on Fhamhi ($10 base) + complexity surcharge; Dreamfinder was ~$50 total |
| Fiverr: bulk discount (8 models) | - | -10-20% | Negotiate a package deal |
| **Total estimate** | | **$260-420** | Plus ~$20/month Meshy subscription |

### Option B: Meshy + Faceit (DIY)

| Item | Per model | x8 models | Notes |
|---|---|---|---|
| Meshy Pro subscription | - | $20/month | Same as above |
| Meshy credits | ~30 credits | ~240 credits | Same as above |
| Faceit add-on (one-time) | - | ~$40 | Blender add-on license |
| Your time in Blender | ~1-2 hours | 8-16 hours | Import, Faceit, cleanup, export per model |
| **Total estimate** | | **$60 + time** | Much cheaper but significant manual effort |

### Option C: Full Fiverr (Skip Meshy)

| Item | Per model | x8 models | Notes |
|---|---|---|---|
| Fiverr: full character model | ~$100-200 | $800-1600 | Custom stylized bust from scratch |
| Fiverr: retopo + blend shapes | ~$30-50 | $240-400 | Same as Option A |
| **Total estimate** | | **$1000-2000** | Highest quality, highest cost |

**Recommendation: Option A** — Meshy handles the creative heavy lifting
(stylized mesh + textures) at low cost. A Fiverr specialist handles the
technical precision work (blend shapes) where quality really matters. This is
the same split the Dreamfinder project used, just with Meshy replacing the
character modeller.

---

## 5. Meshy API Automation Script

A Node.js script to generate all 8 base meshes:

```javascript
// generate-symposium-avatars.js
// Run: MESHY_API_KEY=xxx node generate-symposium-avatars.js

const API_BASE = 'https://api.meshy.ai/openapi/v1';
const API_KEY = process.env.MESHY_API_KEY;

const CHARACTERS = [
  { id: 'turing',      prompt: '...' },  // prompts from section 1
  { id: 'godel',       prompt: '...' },
  { id: 'shannon',     prompt: '...' },
  { id: 'nash',        prompt: '...' },
  { id: 'lovelace',    prompt: '...' },
  { id: 'von-neumann', prompt: '...' },
  { id: 'wiener',      prompt: '...' },
  { id: 'dijkstra',    prompt: '...' },
];

async function createTask(character) {
  const res = await fetch(`${API_BASE}/text-to-3d`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      mode: 'preview',
      prompt: character.prompt,
      art_style: 'cartoon',
      should_remesh: true,
      topology: 'quad',
      target_polycount: 30000,
    }),
  });
  const { result } = await res.json();
  return result; // task ID
}

async function pollTask(taskId) {
  while (true) {
    const res = await fetch(`${API_BASE}/text-to-3d/${taskId}`, {
      headers: { 'Authorization': `Bearer ${API_KEY}` },
    });
    const task = await res.json();
    if (task.status === 'SUCCEEDED') return task;
    if (task.status === 'FAILED') throw new Error(`Task ${taskId} failed`);
    await new Promise(r => setTimeout(r, 5000)); // poll every 5s
  }
}

// Main: fire all 8 tasks, poll, download GLBs
```

This is a skeleton — the full prompts from section 1 would be embedded. The
script could also handle the refine step (POST with `mode: "refine"` and the
preview task ID).

---

## 6. Risk Register

| Risk | Impact | Mitigation |
|---|---|---|
| Meshy mesh topology too irregular for blend shapes | Retopo needed, adds cost/time | Use `should_remesh: true` with quad topology; Fiverr artist can retopo |
| Likeness not recognizable in stylized form | Figures not identifiable | Generate 3-4 variations, iterate on prompts; consider image-to-3D with AI concept art |
| Style inconsistency across 8 models | Cast looks disjointed | Use identical style suffix in all prompts; same Meshy model version; same Fiverr artist for all 8 |
| Blend shape quality varies across models | Some avatars animate badly | Use ONE Fiverr artist for all 8 (consistency); provide the Dreamfinder GLB as quality reference |
| File size too large for web | Slow viewer loading | Target 30K polys; Draco compression + KTX2 textures; total for 8 models should be under 50MB |
| Lovelace likeness from paintings only | Less recognizable than photo-based figures | Lean into the painting aesthetic; the Chalon portrait ringlets + purple dress are very distinctive |

---

## 7. Open Questions

1. **Meshy model version** — Meshy-6 is the latest but costs 4x more credits
   than older models. Is the quality improvement worth it for stylized
   characters, or is Meshy-4 sufficient?

2. **Single Fiverr artist or batch** — Should we commission one artist for all
   8 (consistency) or farm out to multiple specialists (speed)?
   Recommendation: one artist, negotiate a bulk deal.

3. **Image-to-3D vs text-to-3D** — Worth generating AI concept art first
   (Midjourney/DALL-E) and using image-to-3D? This adds a step but could
   improve likeness. Worth testing with 1-2 figures before committing to all 8.

4. **LOD strategy** — Do we need multiple levels of detail (high-res for
   closeup, low-res for the 8-avatar amphitheater view)? Probably not for
   v1 — 30K polys each at 180px viewport size is fine.

5. **Color palette per figure** — The viewer already assigns colors per
   character (see `CHARACTER_META` in `viewer.js`). Should the avatar clothing/
   accent colors match? E.g., Turing = `#7b68ee` (medium purple),
   Lovelace = `#db7093` (pale violet red).

---

## 8. Execution Plan

### Week 1: Base Mesh Generation
- [ ] Get Meshy Pro subscription
- [ ] Run text-to-3D for all 8 figures (3-4 variations each)
- [ ] Select best variation for each figure
- [ ] Run refine step on selected previews
- [ ] Download GLBs, verify in Blender

### Week 2: Blend Shape Commission
- [ ] Contact Fhamhi (or similar Fiverr specialist) with bulk deal for 8 models
- [ ] Provide: 8 GLB files + Dreamfinder GLB as quality reference
- [ ] Spec: 52 ARKit + 15 Oculus visemes = 67 blend shapes per model
- [ ] Spec: Mixamo-compatible skeleton
- [ ] Negotiate timeline and price

### Week 3-4: Integration
- [ ] Receive GLBs with blend shapes
- [ ] Run `patch-glb.js` on each (adapt from embodied-dreamfinder)
- [ ] Test each model in TalkingHead standalone
- [ ] Integrate into symposium viewer
- [ ] Verify lip sync and expression animations for all 8

### Week 5: Polish
- [ ] Draco/KTX2 compression for all models
- [ ] Loading optimization (progressive, lazy per-character)
- [ ] Final amphitheater layout tuning with real avatars
- [ ] Screenshot/video for docs

---

## Sources

- [Meshy AI — Image to 3D](https://www.meshy.ai/features/image-to-3d)
- [Meshy API — Image to 3D Docs](https://docs.meshy.ai/en/api/image-to-3d)
- [Meshy API — Text to 3D Docs](https://docs.meshy.ai/en/api/text-to-3d)
- [Meshy API — Pricing](https://docs.meshy.ai/en/api/pricing)
- [Meshy — Subscription Pricing](https://www.meshy.ai/pricing)
- [Meshy — Prompt Best Practices](https://help.meshy.ai/en/articles/11972484-best-practices-for-creating-a-text-prompt)
- [Meshy — 50+ Keywords Guide](https://www.meshy.ai/blog/50+-meshy-keywords-to-create-amazing-3d-models)
- [TalkingHead — GitHub (met4citizen)](https://github.com/met4citizen/TalkingHead)
- [TalkingHead — Faceit Integration](https://github.com/met4citizen/TalkingHead/blob/main/blender/Faceit/FACEIT.md)
- [TalkingHead — Build Visemes from ARKit](https://github.com/met4citizen/TalkingHead/blob/main/blender/build-visemes-from-arkit.py)
- [Fiverr — Fhamhi (ARKit Blend Shapes)](https://www.fiverr.com/fhamhi/create-52-apple-arkit-blendshapes-and-facial-mocap-blend-shapes-for-avatars)
- [Fiverr — Blend Shape Services](https://www.fiverr.com/gigs/blendshape)
- [Alan Turing — National Portrait Gallery](https://www.npg.org.uk/collections/search/portrait/mw165875/Alan-Turing)
- [Ada Lovelace — Wikimedia Commons (Chalon portrait)](https://commons.wikimedia.org/wiki/File:Ada_Lovelace_portrait.jpg)
