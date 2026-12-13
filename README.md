![App Icon Gen banner](assets/app-icon-skill-poster.png)

# App Icon Skill

**English** | [简体中文](README.zh.md)

Use [app-icon-gen](skills/app-icon-gen/SKILL.md) for an icon package or [app-icon-template-creator](skills/app-icon-template-creator/SKILL.md) for a style you can reuse across apps.

## Included Skills

### app-icon-gen

Create, repair, package, and verify app icons from:

- Product briefs and visual direction
- Brand marks, logos, SVGs, and text assets
- Reference images, screenshots, or existing app icons
- Generated concepts selected for conversion
- Optional Apple Icon Composer `.icon` bundles

### app-icon-template-creator

Create reusable `app-icon-gen` style templates from reference app icons. It analyzes the source design language, reconstructs the style with a raster image generator, tests whether the style transfers to different app concepts, and writes a candidate semantic prompt template with conversion rules.

## Install

```bash
npx skills@latest add xzhih/app-icon-skill --skill app-icon-gen
npx skills@latest add xzhih/app-icon-skill --skill app-icon-template-creator
```

The scripts require Node.js 22+ and npm. For templates, install both skills and use a raster image generator. Test at least three different app concepts and verify an Apple package for at least one of them.

## Quick Start

Supply a brief, source file or existing package. The examples use `$name`. On hosts without that syntax, point the assistant to the corresponding `SKILL.md` and keep its scripts and references available.

```text
Use $app-icon-gen to create an app icon package for a finance app named Ledgerly. Use a calm, trustworthy visual style with a simple geometric mark.

Use $app-icon-gen to convert this SVG logo into a verified app icon package: /path/to/logo.svg

Use $app-icon-gen to repair and verify this existing Icon Composer package: /path/to/MyIcon.icon

Use $app-icon-template-creator to turn this reference icon into a reusable app-icon-gen template. First prove the source style with reconstruction, then test the template across three different app concepts.
```

## Use Cases

- Turn a product brief into a complete app icon package
- Convert brand assets, SVG logos, or reference images into icon-ready sources
- Generate a concept, rebuild it as clean layers, and keep source evidence
- Extract a reusable style template from a reference icon after reconstruction and migration tests
- Produce rounded previews and unrounded app/source assets
- Package layered assets for Apple Icon Composer workflows
- Compare a result against a reference with side-by-side, overlay, and diff reports
- Repair icons that fail visual, geometry, material, or package checks

## Inputs

You can provide as much or as little as you have:

- App name, platform, category, and target audience
- Visual style, brand colors, and words to avoid
- Logos, SVGs, screenshots, existing icons, or reference images
- Generated concepts or selected candidate images
- Existing `.icon` bundles or app icon folders

For source files alone, use `deliverable_type: "source-package"`, including for Apple apps. For a layered Apple bundle, request Icon Composer output. Rendered PNGs for iOS, iPadOS, macOS and watchOS also need the local `ictool` and the target platforms. Android, Windows, Web, tvOS and visionOS labels describe the intended use of the layered SVG/PNG assets. Native packages need a dedicated adapter.

## Outputs

- Rounded preview SVG/PNG assets
- Unrounded app/source SVG/PNG assets
- Source evidence as `.origin.png` or `.origin.svg` when applicable
- Layered SVG/PNG assets
- Optional Apple Icon Composer `.icon` packages
- Optional Apple-rendered PNG exports on macOS when Icon Composer is available
- Verification reports, side-by-side comparisons, overlays, and diffs

## Verification-first Workflow

`app-icon-gen` does more than create a picture. It keeps source evidence, separates preview assets from app/source assets, generates layered packages, and runs verification reports so the result can be inspected, repaired, and reused.

The workflow is especially useful when an icon must stay close to a reference, preserve a brand mark, or produce clean source layers instead of a single flattened image.

The verification path is built into the package flow:

- Preserve the selected source or generated concept as root-level origin evidence
- Generate rounded preview assets separately from unrounded app/source assets
- Keep editable layers in bottom-to-top visual order
- Keep generic source assets as the primary deliverable; add an Icon Composer `.icon` package only when Apple output is requested
- Run package verification and record structured reports under `tmp/reports/`
- When a reference exists, generate side-by-side, overlay, and diff evidence
- Inspect geometry, material warnings, PNG layer hygiene, and local visual drift before accepting the result
- Repair from the spec and regenerate instead of patching generated assets by hand

This makes the icon package easier to review, reuse, and refine. A finished run should leave both the visual assets and the evidence needed to understand why they are ready.

## Current Templates

`app-icon-gen` includes semantic image prompt templates for no-reference icon creation. Each template is a style family with variant axes and a conversion contract, not a fixed icon recipe.

| Preview | Template | Best for |
| --- | --- | --- |
| <img src="assets/templates-gallery/black-stage-mark-signal-vault-02__SignalVaultStack.png" width="96" alt="black-stage-mark template preview"> | `black-stage-mark` | Premium security, developer tools, and high-contrast geometric marks |
| <img src="assets/templates-gallery/black-stage-continuous-loop-loopvault-02__LoopVaultBlue.png" width="96" alt="black-stage-continuous-loop template preview"> | `black-stage-continuous-loop` | Utilities, fitness, handoff, membership, and connected loop symbols |
| <img src="assets/templates-gallery/connected-flow-flat-silver-compact-02__RelayFlowBranch.png" width="96" alt="connected-flow-silver template preview"> | `connected-flow-silver` | Automation, sync, workflow, and compact connector topologies |
| <img src="assets/templates-gallery/blue-field-cutout-badge-01__RouteGuard.png" width="96" alt="blue-field-cutout-badge template preview"> | `blue-field-cutout-badge` | Utility, route, security, and productivity icons with a saturated field, white badge, and same-color cut gesture |
| <img src="assets/templates-gallery/silver-field-black-mask-catmask-02__CatMaskTwin.png" width="96" alt="silver-field-black-mask template preview"> | `silver-field-black-mask` | Companion, focus, privacy, identity, and abstract mask icons |
| <img src="assets/templates-gallery/single-hue-gradient-outlined-mascot-charmbyte-01__CharmByteGhost.png" width="96" alt="single-hue-gradient-outlined-mascot template preview"> | `single-hue-gradient-outlined-mascot` | Playful mascot, avatar, customization, and consumer icons |
| <img src="assets/templates-gallery/single-hue-gradient-soft-white-symbol-emberlite-02__EmberLiteDrop.png" width="96" alt="single-hue-gradient-soft-white-symbol template preview"> | `single-hue-gradient-soft-white-symbol` | Warm, clean, friendly, and lightweight consumer icons |
| <img src="assets/templates-gallery/outlined-friendly-action-mark-01__LeafCue.png" width="96" alt="outlined-friendly-action-mark template preview"> | `outlined-friendly-action-mark` | Friendly reminder, plant, media, and utility icons with warm fields, bold outlines, and motion accents |
| <img src="assets/templates-gallery/single-hue-gradient-cropped-silhouette-nighthop-02__NightHopWing.png" width="96" alt="single-hue-gradient-cropped-silhouette template preview"> | `single-hue-gradient-cropped-silhouette` | Bold, premium, mysterious, or night-themed silhouettes |
| <img src="assets/templates-gallery/dark-gradient-pale-orbit-cluster-quietseed-02__QuietSeedPlum.png" width="96" alt="dark-gradient-pale-orbit-cluster template preview"> | `dark-gradient-pale-orbit-cluster` | Wellness, plant-care, sleep, focus, and cyclical utility icons |
| <img src="assets/templates-gallery/kinetic-pop-tempostride-ribbon-01__TempoStrideRunner.png" width="96" alt="kinetic-pop template preview"> | `kinetic-pop` | Fitness, mobility, events, and fast-action products |
| <img src="assets/templates-gallery/organic-blob-fusemap-02__FuseMapKnot.png" width="96" alt="organic-blob-mark template preview"> | `organic-blob-mark` | Clean identity marks with organic shapes on light fields |
| <img src="assets/templates-gallery/souvenir-decal-stickers-02__SouvenirTravelStickers.png" width="96" alt="souvenir-decal-stickers template preview"> | `souvenir-decal-stickers` | Playful collection, cafe, music, maker, memory, and local apps |
| <img src="assets/templates-gallery/glass-ribbon-filterwave-01__FilterWaveFan.png" width="96" alt="flat-color-rounded-pane-cluster template preview"> | `flat-color-rounded-pane-cluster` | Camera, video, music, and creative tools with separated color panes |

## Repository Layout

- `skills/app-icon-gen/` - the current app icon generation skill
- `skills/app-icon-gen/scripts/` - local authoring, packaging, and verification scripts
- `skills/app-icon-gen/references/` - route-specific design, repair, and verification guidance
- `skills/app-icon-gen/examples/` - semantic prompt and package examples
- `assets/` - project banners, template gallery previews, and example generated icon assets

## Examples

- Semantic image prompt examples: `skills/app-icon-gen/examples/semantic-image-prompts/`
- Example generated icon package assets: `assets/icon/`
