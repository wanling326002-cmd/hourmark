# Premium ranking badge: technique study and Hourmark's own design

This document answers the brief "Technical reverse engineering and original recreation of a premium fantasy
ranking badge". It studies a reference recording (a game's season ranking badge: a round portrait frame with a
rank plate under it) to understand **how** that kind of artwork gets its premium look, and then specifies
Hourmark's **own** badge built from those general techniques.

Nothing in Hourmark's badge is traced, sampled or extracted from the reference. The reference was only watched
(frame by frame, enlarged) to identify techniques. The shapes, symbols, colours, lettering and motion below
are drawn from scratch.

Sources used: the owner's screen recording (372 × 296 px, 8.6 s, 60 fps), studied as stills at 2–30 fps and as a
per-pixel "what moves" map.

---

## Part 1. Visual effect identification

**Confirmed** means it is visible in the recording. **Estimate** means a reasonable guess at how it was made;
the recording can't prove the production method.

| # | Element | Confirmed observation | Technical name | Likely production (estimate) | How we recreate it independently |
|---|---|---|---|---|---|
| 1 | Circular frame, layered rings | Three concentric rings: thin outer bronze ring, wide dark ring, thin inner ring. | Layered ring composition; concentric bevelled bands | Pre-rendered 2D sprite, probably painted over a 3D or vector base | SVG circles with stroke gradients, each ring its own layer |
| 2 | Red illuminated sections | Red-orange glowing arcs set into the dark ring; the glow stays inside the ring. | Emissive inlay; bloom | Emission sprite with additive blending and a blurred copy for bloom | SVG arcs in a bright colour, plus a blurred copy, clipped to the ring |
| 3 | Metallic bronze and gold | Warm bronze on the outer ring and side brackets; the "S18" label is bronze-to-pink. | Metallic gradient (fake PBR) | Hand-painted gradient bands (light at top, dark middle, light rim at bottom) | Multi-stop linear gradients that mimic a reflected environment |
| 4 | Dark metal and reflective highlights | The bird-like ornament on top is dark blue-grey with lighter facet edges. | Specular highlights on dark metal | Painted highlights on edges facing the light | Darker base with thin lighter strokes on the "lit" edges |
| 5 | Bevels and dimensional edges | Rings and plate have lighter top edges and darker bottom edges. | Bevel and emboss; directional lighting | Painted or layer-style bevels | Two thin strokes (light on the inside top, dark on the outside bottom) |
| 6 | Overlapping decorative layers | The ornament overlaps the frame; the butterfly overlaps the plate; the plate overlaps the frame's bottom. | Layered compositing; z-ordering | Separate sprites stacked | Separate DOM layers with z-index |
| 7 | Portrait separation | The character sits inside the inner ring on a darker backing, cut by the ring. | Clipping mask; rim separation | Circular mask | `clip-path: circle()` and a thin inner ring |
| 8 | Purple and blue plaque | Purple bar, lighter top, darker bottom, bright cyan bottom edge, lighter lavender haze behind the text. | Gradient panel; inner glow; edge light | Painted panel sprite with an emissive edge | CSS gradients, a masked metallic rim, inner radial glows |
| 9 | Butterfly ornament | Lavender wings, dark outline, glowing cyan centre; wings slightly change width. | Sprite with emissive core; squash animation | Sprite plus additive glow; scale tween | Our own SVG butterfly, wings as separate layers, CSS scale |
| 10 | Shadows and depth | Soft darkening under the ornament and plate. | Drop shadow; ambient occlusion (painted) | Painted AO, soft drop shadows | `drop-shadow()` filters, static |
| 11 | Gradients and transitions | Smooth transitions everywhere, no hard bands. | Multi-stop gradients; dithering | Painted | 3–5 stop gradients; faint grain against banding |
| 12 | Highlight distribution | The brightest pixels are small: sparkle cores, text, butterfly centre. Large areas stay mid-tone. | Value hierarchy | Art direction | Keep the large areas mid-tone; save white for small accents |

**Motion seen in the recording (confirmed):**
- Short, thin four-point sparkles over the text and at the corners, about 0.6–1.2 s each.
- A lens-flare burst near the butterfly.
- Small light dots drifting through the lettering.
- A light passing along the plate and brightening its right end.
- A pale wisp flicking off the right end.
- The butterfly's centre pulsing and its wings changing width slightly.

---

## Part 2. Techniques, and how each one works

### A. Emissive lighting
- **Emission map:** a layer that says "this part gives off light". In a game engine its pixels are added on top of the lit image instead of being shaded. On the web, an emissive part is simply a brighter layer painted last.
- **HDR values and bloom:** engines let emissive colours exceed white (for example 3.0), then *bloom* blurs everything above a threshold and adds it back. That's why game glows look hot. On the web we fake it with two copies: the sharp shape, plus a soft copy behind it (`drop-shadow` or a radial gradient), at 40–60% opacity.
- **Gaussian blur:** a weighted average of neighbouring pixels, with weights following a bell curve. It's expensive when it changes every frame and free when it's static, so we only ever blur static layers.
- **Additive vs screen blending:**
  - *Additive* (`a + b`) can burn to pure white.
  - *Screen* (`1 − (1−a)(1−b)`) brightens but never quite clips, so it's gentler.
  - Screen is safer for UI glows. Additive suits small hot cores.
- **Falloff:** real light fades roughly with distance squared. A radial gradient with a bright centre, a mid stop around 40–45% and full transparency at the edge (`closest-side`) reads as natural falloff.
- **Pulsing:** animate the glow's **opacity** (and at most a small scale). Never animate the blur radius, which forces a repaint every frame.
- **Red inlays without the whole frame glowing:** draw the red arcs as their own layer, clipped to the dark ring. Put their soft copy behind them, inside the same clip. Then the glow can't spill onto the bronze rings.

### B. Metallic materials
- **PBR (physically based rendering)** describes a surface with *base colour*, *metalness* (0 or 1), *roughness* (sharp vs blurry reflections) and *normals* (surface direction). Metals have no diffuse colour: what you see is their tinted reflection of the surroundings.
- **Fresnel:** surfaces reflect more at grazing angles, so edges look brighter. On flat UI that becomes a thin light line along the outer edge.
- **Environment maps:** an image of the surroundings that the metal reflects. On flat artwork the "environment" is painted as a gradient: a bright sky band, a dark horizon band, a mid ground band.
- **Normal maps:** per-pixel surface direction, giving fake dents and bevels. Unnecessary at badge size.
- **Recipes as 2D gradients (top to bottom):**
  - **Gold:** `#FFF3C4 → #F2C14E → #9A6418 → #E8B04A → #FFE39A`
  - **Bronze:** `#F4D2B0 → #C27B4A → #6B3A1E → #B0703F → #E9B38B`
  - **Silver:** `#FFFFFF → #C9D0D8 → #6E7884 → #B4BCC6 → #F1F4F7`
  - **Dark metal:** `#5B6478 → #232838 → #0F121B → #2A3044 → #6E7894`
  - In each one, the dark band mid-way is the "horizon" reflection that makes it read as metal rather than paint.
- **Imperfections:** a faint noise texture at 3–8% opacity breaks up perfect gradients and kills banding.

### C. Reflective light sweeps
- A sweep is a soft bright band moved across a shape, cut to that shape by a **mask**.
- To look like a reflection rather than a "flat white stripe":
  - Use a *soft* profile (a radial or very soft linear gradient that peaks at 50–90% white).
  - Make the band narrow relative to the object (20–35% of its width).
  - Keep it *rare*: one pass every 5–8 s, taking about 1.5–2 s.
  - Ease it with ease-in-out or `cubic-bezier(.45,0,.25,1)`, so it accelerates and settles like a moving light.
- **Direction:** follow the light source. If the bevels are lit from the top left, sweep left to right, tilted the same way.
- **Shader version:** in GLSL, compute `d = dot(uv, dir) − t`, take `s = exp(−d²/w²)` and add `s × specColour × metalMask`. See the shader example below.

### D. Depth
- **Bevels:**
  - a light 1 px line on the inside top
  - a dark line on the outside bottom
  - a soft shadow under the element
- **Ambient occlusion:** darkening where layers meet, such as under the ornament and where the plate tucks under the frame. Paint it as a soft dark radial gradient, static.
- **Parallax:** layers moving at different speeds with pointer or tilt. It's possible but distracting in a calm app, so we leave it out.
- **3D vs layered 2D:** at 40–200 px on screen, layered 2D gives the same look as real 3D for a fraction of the cost and complexity. Use 3D only when the badge must rotate in space.

### E. Particles
- **Motion:** each particle is a tiny soft dot that fades in, drifts and fades out on its own timer. Durations and start times are randomised but fixed per particle, so it never looks synchronised and costs nothing to compute.
- **Density:** 3–6 particles per plate at most.
- **Opacity:** peak 0.45–0.8.
- **Path:** a slow drift up and to the right, 0.3–0.6 of the plate's height per cycle.
- **Readability:** keep them out of the middle of the text, in the margins and between rows.

### F. Animated energy
- **Suitable for the web:**
  - opacity pulses
  - transform drifts
  - masked sweeps
  - scrolling a pre-made noise texture with `transform`
- **Shader territory (WebGL):** flowing energy, distortion and procedural noise. These look great but cost a GPU context per canvas, and phones limit how many WebGL contexts a page can hold.
- **For a badge:** imitate energy with two or three soft gradients drifting slowly at different speeds, rather than a shader.

---

## Part 3. Animation design (as built in `public/plate.js`)

| Layer | Behaviour | Duration | Easing | Opacity range | Notes |
|---|---|---|---|---|---|
| Ambient inner light | Soft glow behind the text breathes | 5.5 s, alternate | ease-in-out | 0.45 → 1.0 (of a 45% glow) | Barely noticeable, gives life |
| Border reflection | A soft highlight travels along the thin cyan rim | 6.5 s loop, moving 60% of the time | ease-in-out | peak 0.95 at its core | Masked to the rim only |
| Face shimmer | A soft diagonal sheen crosses the purple face | 8 s loop, moving 26% of the time | cubic-bezier(.45,0,.25,1) | peak 0.24 | Rare and gentle |
| Glints | Three small four-point glints on the rim and the text's edge | 5.2 s, 6.4 s, 7.3 s | ease-in-out | visible about 12% of each cycle | Staggered, never together |
| Motes | Five tiny points of light drifting up | 6.5–9 s | ease-in-out | peak 0.45–0.75 | Kept away from the letters |
| Butterfly glow | Cyan light round the body, violet aura behind the wings | 3.2 s, alternate | ease-in-out | 0.55 → 1.0 | The "living" heart |
| Butterfly wings | Wings open and close very slightly (scaleX 1 → 0.93) | 3.2 s, alternate | ease-in-out | — | Extremely subtle |

- **Frame rate:** whatever the screen refreshes at (60–120 Hz). Every animation is a CSS transform or opacity running on the compositor, so it stays smooth even when the page is busy.
- **Loops:** infinite. Every layer has its own period, so the combination effectively never repeats exactly.
- **Static quality:** with reduced motion every animation stops and the moving-only layers hide. The plate is designed to look complete as a still image (see the still preview).

---

## Part 4. Technology comparison

| Method | Strengths | Weaknesses | Performance | Fit for this badge |
|---|---|---|---|---|
| HTML + CSS | Simple; transform and opacity run on the GPU; masks, gradients and filters built in | Complex illustration is awkward | Excellent for transform and opacity; poor if you animate filters or layout | **Yes: layout, plate, light layers** |
| SVG (inline) | Crisp at any size; ideal for the butterfly and ornaments; gradients and clipping | Animating *inside* an SVG runs on the main thread in Chromium | Excellent when static | **Yes: static artwork** |
| Canvas 2D | Lots of particles cheaply | Re-drawn every frame by script; must be managed and scaled | Fine, but costs every frame even when idle | Only for big particle counts |
| WebGL / GLSL | True bloom, distortion, noise, real metal lighting | A GPU context per canvas, a compile step, battery use; phones cap contexts | Heavy for a 100 px badge | Only for a large hero version |
| Three.js | Full 3D, PBR materials | Large library; overkill | Heavy | No (no 3D needed) |
| React animation libraries | Convenient in React apps | Hourmark isn't React; these run in JavaScript | Script-driven | No |
| Lottie | Designer-made After Effects animation, exact playback | Needs a player library; vector-heavy files can be slow; fixed art | Moderate | Possible for a future "rank up" moment |

**Recommended architecture (built):**
- Static SVG artwork.
- CSS layers for the plate.
- Only transform and opacity animated, each moving part on its own element.
- No WebGL, no libraries.

The reason: it is the lightest way to get layered lighting and stay smooth on phones. We learned that directly this week, when moving the scene animations off pseudo-elements cut the work by up to 45×.

---

## Part 5. Originality and copyright separation

**What we did not do:**
- We did not trace, sample, extract or copy any pixels, sprites, textures or shapes from the reference.
- We didn't reuse their butterfly, frame shapes, ornament layout, lettering or plate outline.
- We use no game names or logos.

**What is ours:**
- The butterfly is a new drawing: rounded wings, a fine vein layout, a slim cyan body, and an eye-ring on the lower wings.
- The plate is a rounded bar with a thin cyan rim and small Hourmark curls at the end, not their scrolled plaque.
- The lettering is Quicksand, licensed under the open SIL Open Font License (licence file shipped alongside it).
- The rank text ("HQ. No.1") is Hourmark's own.

**What we borrowed (techniques only):** gradients, bloom-style glows, masked light sweeps, particles, bevel lighting. Techniques like these aren't protected by copyright.

**Remaining risks:**
- **Overall impression:** a purple plate with a butterfly under a round avatar resembles the reference's general composition. Composition ideas are generally not protected, but the closer the *combination* gets, the higher the risk. Keeping the shapes, ornament and lettering clearly different, as done here, manages it.
- **The second butterfly picture:** the owner's picture came from an unknown source. It was used only as a mood reference and was not traced.
- **Other trademarks:** don't use the game's or studio's names, or suggest any link to them.
- **Commercial use:** before any paid or public use, have the final artwork reviewed legally, as the brief itself notes.

---

## Part 6. Hourmark's own premium badge (full concept, with portrait frame)

Built so far: the **rank plate** (owner only). Proposed next, if wanted: a matching **portrait frame** so the
whole set reads as one reward.

- **Frame ("Twilight Orbit"):**
  - **Outer rim:** a thin silver-violet metal ring.
  - **Middle band:** a dark midnight-blue ring set with eight small cyan "hour" inlays, like clock marks (Hourmark's own symbol) instead of red arcs. Only the inlays glow.
  - **Inner rim:** a thin bright ring that separates the photo from the band.
- **Crest:** a small Founder crown or the Hourmark tally mark sits on top as the crest, overlapping the rim, instead of a bird.
- **Portrait:** the user's photo, clipped to a circle, with a soft inner shadow for depth.
- **Rank plate:** the current plate, overlapping the frame's bottom edge.
- **Motion:**
  - the inlays light up one after another like a slow second hand (12 s round)
  - one soft reflection travels round the outer rim every 8 s
  - otherwise still
- **Readability:** at 40 px the inlays merge into a soft ring and the plate text stays the clearest element.

---

## Part 7. Deliverables

### 7.1 Assets
- **Butterfly:** inline SVG with four wing shapes (two drawn, two mirrored), a body and gradients. About 3 KB.
- **Plate:** CSS only, plus a tiny inline noise texture (data URI).
- **Glint:** inline SVG, under 0.3 KB.
- **Fonts:** `fonts/hm-plate-q.woff2` (Quicksand Bold, 15 KB, OFL).
- **Future frame:** inline SVG rings and crest, with CSS layers for the glows.

### 7.2 Rendering layers (bottom to top)
1. Plate shadow (static `drop-shadow`).
2. Plate face: gradients, inner light (breathing), grain, gloss, shimmer (moving), motes (moving).
3. Hairline inner highlight.
4. Curl filigree.
5. Metallic rim (masked ring), with its travelling light.
6. Text.
7. Glints.
8. Butterfly: aura, then wings (gentle scale), then body, then cyan body glow (breathing). Static outer glow and shadow on the group.

### 7.3 CSS example: a masked metallic rim with a travelling light (as used)

```css
.rim{position:absolute;inset:0;border-radius:var(--r);padding:var(--bw);overflow:hidden;
  background:linear-gradient(180deg,#E8FCFF,#9FE6F7 30%,#4FAFD3 62%,#86D5EE 84%,#C9F4FF);
  /* keep only the padding area: a ring the width of --bw that follows the rounded corners */
  -webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;
  mask:linear-gradient(#000 0 0) content-box exclude,linear-gradient(#000 0 0)}
.rim i{position:absolute;top:-30%;bottom:-30%;width:26%;
  background:radial-gradient(closest-side,rgba(255,255,255,.95),transparent);
  animation:rimlight 6.5s ease-in-out infinite}
@keyframes rimlight{0%{transform:translateX(-100%)}60%,100%{transform:translateX(480%)}}
```

### 7.4 GLSL example: a reflection sweep for a WebGL version (not used, for reference)

```glsl
precision mediump float;
uniform sampler2D uArt;      // the badge artwork
uniform sampler2D uMetal;    // where the metal is (white = metal)
uniform float uTime;         // seconds
varying vec2 vUv;
void main(){
  vec4 art = texture2D(uArt, vUv);
  float metal = texture2D(uMetal, vUv).r;
  float t = fract(uTime / 6.0) * 1.8 - 0.4;           // a pass every 6 s
  float d = dot(vUv, normalize(vec2(1.0, 0.35))) - t; // a tilted band
  float band = exp(-(d * d) / 0.004);                 // soft Gaussian profile
  vec3 spec = vec3(1.0, 0.98, 0.95) * band * 0.6 * metal;
  gl_FragColor = vec4(art.rgb + spec * art.a, art.a); // additive highlight on metal only
}
```

### 7.5 JavaScript example: using the plate

```js
// website (module) or app (classic script): plate.js defines window.HMPlate
el.innerHTML = HMPlate.html({ tier: "HQ.", rank: "No.1", label: "Rank plate: HQ, number 1", height: 21 });
```

### 7.6 Performance rules (and why)
- **Animate only `transform` and `opacity`, each on its own element.** The compositor runs those without the page's main thread. We measured about 1 ms of main-thread work per second for one plate.
- **Never put looping animations on `::before` or `::after` inside something that also moves.** In Chromium that forced full repaints and was the cause of this week's lag.
- **No SVG-internal animation** (`<animate>` or CSS on SVG children). It runs on the main thread.
- **Blurs and shadows are static.** Glows pulse with opacity, never with blur size.
- **Keep counts small:** 5 motes, 3 glints.
- **Respect `prefers-reduced-motion`:** everything stops and the plate still looks complete.

### 7.7 Implementation plan
1. **Done:** the rank plate as described, owner only, under the profile photo on the website (Settings and Profile) and in the app (side panel and Settings).
2. **Next, if wanted:** the "Twilight Orbit" portrait frame (Part 6). Build the SVG rings and crest, then add the inlay sequence and rim reflection as CSS layers.
3. **Later, for members:** plate colour sets by rank (bronze, silver, gold, violet), the server deciding who has which. The plate already takes any text and size.
4. **Before public or paid use:** a legal review of the final artwork, as above.
