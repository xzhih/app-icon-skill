# Concept Prompts

Use this when the user asks for an app icon but has not supplied usable artwork, or when the task needs generated concept candidates before packaging.

## Contents

- [Route](#route)
- [Candidate Prompt Shape](#candidate-prompt-shape)
- [Style Families](#style-families)
- [Selection And Conversion](#selection-and-conversion)
- [Direct Authoring Fallback](#direct-authoring-fallback)

## Route

Do not force a setup questionnaire. First infer from the user request, repository metadata, app name, product description, existing assets, screenshots, and attached files.

Ask only when the app identity or brand direction is genuinely unknowable, or when user choice is required among visual candidates. If the current agent can generate images and no reference artwork exists, create 2-4 candidate reference images. If image generation is unavailable or not worth the delay, directly author a semantic SVG/PNG icon package from the app brief.

Generated concepts are references, not final packages. After a concept is selected, run the normal spec-driven package route with `author-icon` and `verify`.

## Candidate Prompt Shape

A good concept prompt should make the generated bitmap easy to convert into Icon Composer layers:

```text
Create a 1024x1024 Apple-platform app icon concept for [app name/category].
Use a simple semantic composition with 2-5 large separable layers: one broad background fill or gradient, one primary foreground mark, and at most one small accent.
Keep the mark frontal, centered, high-contrast, and readable at small sizes.
Use clean flat/vector-friendly shapes, soft Apple-style color restraint, and enough breathing room.
Avoid photorealism, dense texture, tiny details, baked shadow, bevel, glow, refraction, glass simulation, hard frames, text, and complex background residue.
The image should be useful as a reference for rebuilding separated SVG or clean PNG layers in Icon Composer.
```

Add domain details only when they improve the metaphor. Do not add arbitrary visual features that the user did not request.

## Style Families

Choose one or two families that fit the app. Do not generate a board that mixes every family at once.

- Minimal geometric mark: strong silhouette, flat foreground, simple solid or linear-gradient fill.
- Soft glass-compatible lettermark: large custom letter or initials as clean base geometry; material left to Icon Composer.
- Abstract utility mark: one simple metaphor for the app's job, built from circles, rounded rectangles, ribbons, links, or plates.
- Friendly mascot silhouette: one bold subject with few features, not a detailed illustration.
- Layered ribbon or folded form: 2-3 overlapping plates with clear depth order but no baked glass effects.
- Dark background with light mark: clean high-contrast foreground, optional accent dot or small supporting shape.
- Bright gradient with clean foreground: broad restrained gradient, one white or dark readable mark.

## Selection And Conversion

After candidate generation:

- show or inspect the candidates as reference images
- choose the strongest candidate, or ask the user to choose when preference matters
- write `source_analysis` from the selected concept before authoring
- rebuild semantic source layers instead of cutting the bitmap into a full rendered PNG
- use SVG for simple foreground shapes
- use clean PNG only for text, dense logo geometry, custom gradients, renderer-sensitive layers, or a deliberately accepted raster route
- keep simple background color/gradient in `icon.json.fill`
- output both rounded preview assets and unrounded app/source assets

If a candidate relies on texture, blur, shadows, glass, or tiny detail to work, reject it as difficult to package and generate or author a simpler candidate.

## Direct Authoring Fallback

When no image generation is available, author directly:

1. Infer the app metaphor from name, category, and project context.
2. Pick one simple visual family.
3. Write a JSON spec with 2-5 semantic layers.
4. Use `author-icon`, then verify and inspect.

The fallback should produce a usable first icon package, not a placeholder. Keep it simple enough that the user can iterate through the same verification loop.
