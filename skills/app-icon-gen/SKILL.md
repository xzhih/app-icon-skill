---
name: app-icon-gen
description: Create, convert, repair or verify layered app icons from a brief, brand mark, SVG logo, reference, generated concept or existing package. Supports generic SVG/PNG and optional Apple Icon Composer output.
disable-model-invocation: true
---

# App Icon Gen

Deliver reusable layers, rounded previews, unrounded source artwork and verification evidence. Honor the requested scope. For verification alone, inspect the existing package and report findings without regenerating it. Run the verifier on a working copy if reports must stay untouched.

## Choose the route

Inspect supplied files, attachments, app metadata and relevant project assets before asking for more. Ask only about decisions that change identity, style or delivery. Read the references for the chosen route.

- **Existing art or package.** Check [source requirements](references/source-requirements.md) for ownership, identity, background and separable components. Inspect an existing bundle's assets and fill before repair.
- **Brief without artwork.** Write the [`semantic_icon_design`](references/semantic-icon-design.md) with one SVG-convertible [style direction](references/style-directions.md). Use it for [concept prompts](references/concept-prompts.md) or direct semantic authoring. For examples use only the [matching template](examples/semantic-image-prompts/README.md).
- **Spec.** Follow [semantic authoring](references/semantic-authoring.md) for layer order, text, `semantic_review`, `source_analysis` and PNG fallback evidence. For ambiguous routes consult the [cookbook](references/cookbook.md) or [worked examples](references/golden-examples.md).
- **Apple.** Use [Icon Composer](references/icon-composer.md) for requested bundles or renders. Keep simple backgrounds in `icon.json.fill`. Exclude preview masks, bevels, glow and simulated Liquid Glass lighting from `.icon/Assets`.

Keep the user's platform labels in `target_platforms` when supplied. For source files alone set `deliverable_type` to `source-package`, even for Apple targets. Otherwise an Apple target (`iOS`, `iPadOS`, `macOS`, `watchOS`), `icon-composer-package` or `rendered-review-assets` activates the Apple adapter. Set the requested Apple targets for renders. For Android, Windows, Web, tvOS and visionOS, report generic SVG/PNG assets unless a dedicated adapter produced a native package. Proceed with requested exports and report actual outputs.

## Generate in one delivery directory

- Write the current spec at `<delivery>/tmp/work/spec.json` with layers ordered bottom to top. Keep candidates, masks, comparisons and repairs under `tmp/work/`.
- Preserve the selected source or concept as one root `<delivery-name>.origin.png` or `.origin.svg` when applicable. Keep it out of the bundle. Replace it only when the selected source changes.
- Use Node.js 22+ from the directory containing this skill's `SKILL.md`. Install locked dependencies with `npm --prefix scripts ci` when needed. Use absolute paths for inputs and outputs.

```sh
delivery="/absolute/path/to/my-icon"
# Prepare tmp/work/spec.json and any selected origin first.
npm --prefix scripts run author-icon -- --spec "$delivery/tmp/work/spec.json" --out "$delivery"
npm --prefix scripts run verify -- --out "$delivery"
```

For reference work, add `--reference "/absolute/path/to/reference.png"` to the verification command. Normalize only when canvas, size or mask differs from the preview.

Repair `spec.json` and regenerate in place. Never patch generated layers, `icon.json` or bundle assets directly. The authoring script refreshes only files it owns through the validated `generated_files` manifest. Preserve work files, origin and unrelated content. If ownership validation fails, resolve the mismatch or choose a clean task directory. Never clear the user's folder to force a rerun.

## Verify and repair

Follow [verification](references/verification.md) for applicable gates. Inspect `<delivery-name>.preview.{svg,png}` (rounded), `<delivery-name>.{svg,png}` (unrounded) and `layers/` at full size and 64 px. Check `style-report.json` and `package-verification.json` under `tmp/reports/`.

- For reference matching, inspect `reference-side-by-side.png` for likeness, `reference-overlay.png` for geometry and `reference-diff.png` for color and material. Check `mean_absolute_rgb_delta`, `visual_delta_gate` and `local_sample_gate` under `reference_comparison`. Use `local_samples` and `diagnostics.tile_heatmap` to locate errors. If `frame_or_rounded_mask_residual_dominated` appears, check mask alignment and the interior diff before changing the mark. Document any accepted semantic tradeoff.
- Repair geometry and scale before palette and material. Use [`shape-facts`](references/optimization-methods.md) to compare bounding boxes and centroids when ambiguous, and `geometry-audit` for repaired SVG primitives. Use PNG fallback only after diagnosing the failed SVG route, including component-level tracing for clean separable shapes. Inspect isolated PNGs for residue, edges and clean alpha. See [failure modes](references/failure-modes.md) for persistent issues.
- For Apple output inspect `.icon/Assets`, `icon.json` fill and layer order, and every generated `apple/<platform>/<rendition>.png`. Check the circular crop and 1088 px Default separately for watchOS. Apple renders need Icon Composer’s `ictool` on macOS. Report missing renders separately from the bundle.
- Record the actual decision, reviewer, evidence and notes in `tmp/reports/visual-review.json` and rerun verification with the same reference if applicable. Only low-risk originals can be self-approved. Identity-sensitive art, accepted approximations and PNG fallback require human or independent acceptance.

## Delivery

Require the requested files, `status: "ok"`, `outcome.review_required: false`, applicable visual acceptance and empty `warnings`. When present, `svg_material_warnings` must be empty and every `png_layer_hygiene` entry must pass. Generic output uses `generic_assets_ready`. Apple routes have their own review states. Report pending checks or missing exports explicitly.

Give the delivery path, source assets, supplied platforms, selected origin, optional adapter outputs and what was inspected. Import, integrate or publish only when explicitly requested.
