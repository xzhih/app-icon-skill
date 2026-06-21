# glass-ribbon-filterwave

Use this for a camera, video, filter, color-grading, music-visual, or creative tool where the app identity can be carried by separated curved glass-panel shards on a black stage.

This is not a waveform style. The stable grammar is a black background, one large pale slender curved glass pane, and 5-6 smaller colored slender curved glass panes arranged as separate floating shards. Keep the attractive Dazz-like pane language: long leaf-like arcs, boomerang panes, tapered curved panels, crisp silhouettes, subtle translucent depth, and controlled inner tonality. Do not turn it into audio bands, stacked waves, equalizer strips, continuous rainbow ribbon, or broad triangular glass tiles.

Expected source-layer mapping:

- background -> `icon.json.fill` solid near-black
- `main-pale-pane` -> one large SVG/PNG curved glass pane path
- `color-pane-*` -> independent SVG/PNG curved glass pane paths

## Style Family Template

```text
Apple app icon for {app_name}, {category or job-to-be-done}.
Seed: {fresh random integer}.
Style: flat black stage with separated curved translucent glass-panel shards.
Subject: one app-specific cluster of {6 / 7} independent slender curved glass panes based on {camera filter panes / color grading fragments / creative lens shards / media prism panes / layered visual effects}; include one large pale main pane and 5-6 vivid colored side panes.
Composition: {diagonal rising cluster / loose orbital fan / split crescent cluster / scattered lens-prism cluster}; every pane is a separate long curved leaf-like shard with visible black gaps between panes. Avoid horizontal waveform layouts and broad triangular/kite tiles.
Palette/material: black background; one dominant white or pale glass pane; vivid yellow, green, cyan, blue, coral, magenta, or app-specific colored panes. Each pane may use a subtle same-hue gradient and a controlled darker edge, but no plastic shine.
Layering: panes are independent opaque or semi-translucent layers. Any apparent overlap gap or separation should be visible black background between layers, not a transparent carved hole.
Quality: premium App Store icon, creative, luminous, crisp, readable at small size, SVG-friendly pane silhouettes.
No text, watermark, audio waveform, equalizer, stacked waves, continuous ribbon, broad triangular tile, kite tile, trapezoid tile, camera lens, copied source arrangement, tiny confetti, glow, bright white shine streaks, plastic shine, gel bevel, or extra symbols.
```

## Variant Axes

- Pane metaphor: camera filter panes, color grading fragments, creative lens shards, media prism panes, layered visual effects.
- Dominant pane: large pale white pane, large brand-color pane, or large central translucent pane.
- Pane count: 6 or 7 total foreground panes including the dominant pane.
- Layout: diagonal rising cluster, loose orbital fan, split crescent cluster, scattered lens-prism cluster.
- Pane shape: slender curved leaf pane, boomerang pane, tapered crescent pane, curved wedge pane.
- Material: translucent/luminous glass pane with subtle same-hue gradient and controlled edge depth. Allow restrained inner tonality; forbid specular streaks, plastic highlights, gel bevels, glow, and blur.
- Drift guard: do not use words like `waveform`, `audio bands`, `equalizer`, `stacked waves`, or `sound spectrum` unless the user explicitly wants an audio icon.

## Template Conversion Flow

Default route: hybrid semantic pane layers. Each pane is one component; subtle pane tonality is authored as a simple fill/gradient or, when accepted, a clean per-pane PNG. Never vectorize internal glass tonality into multiple dirty color patches.

- Build `source_analysis.components[]` with one entry per pane. Keep the large pale pane and each colored pane independent.
- Prefer direct SVG pane paths when the silhouettes are simple. If a pane silhouette needs tracing, isolate that pane by region/color, run clean mask candidates, trace only the outer pane shape, and assign a spec-authored same-hue fill or simple gradient.
- Allow PNG fallback only per pane when controlled internal gradient is essential and the isolated pane has clean transparent edges. Do not use one full foreground PNG or a full rendered icon.
- Reject waveform/equalizer layouts, broad triangular tiles, plastic highlights, glow, blur, palette-quantized interior chunks, and traced gray/green residue inside a pane.

## Example Instantiation (Not A Default)

```text
Apple app icon for FilterPane, a creative camera filter and color grading tool.
Seed: 640372.
Style: flat black stage with separated curved translucent glass-panel shards.
Subject: one large white slender curved glass pane sweeping upward through the center, surrounded by six independent colored slender curved glass panes: yellow upper-left, green upper-center, magenta left, teal lower-left, blue right, coral lower-right. Each pane is a long tapered curved leaf-like shard, not a wave strip or triangular tile.
Composition: loose diagonal prism cluster with black gaps between every pane; no horizontal waveform, no equalizer, no stacked waves.
Palette/material: black background, white main pane, vivid yellow, green, magenta, teal, blue, and coral panes; subtle same-hue pane gradients and controlled darker edges only.
Layering: panes are separate opaque or lightly translucent layers. Any gap or separation is visible black background between panes, not a transparent carved hole.
Quality: premium App Store icon, crisp pane silhouettes, luminous creative color, readable at 64px.
No text, watermark, audio waveform, equalizer, stacked waves, continuous ribbon, broad triangular tile, kite tile, trapezoid tile, camera lens, tiny confetti, glow, bright white shine streaks, plastic shine, gel bevel, or extra symbols.
```

## Example Conversion Contract (Adapt After Selection)

```json
{
  "task": "generate_app_icon_reference",
  "generation_seed": 640372,
  "priority": "produce a reference image that can be rebuilt as semantic SVG or clean PNG pane layers",
  "conversion_policy": "All panes must be separate named layers. Any apparent gaps, separations, or negative-space details must be visible background between independent layers or separate opaque overlay layers; never as masks, clipPaths, alpha cutouts, or carved geometry.",
  "semantic_icon_design": {
    "version": "semantic-icon-design/v0.1",
    "route": "concept-to-package",
    "app_context": {
      "app_name": "FilterPane",
      "category": "creative camera filters and color grading tool",
      "job_to_be_done": "show color filters as controllable glass panes",
      "tone": "premium, creative, vivid, precise"
    },
    "style": {
      "direction": "glass-panel-shard-cluster",
      "svg_convertibility": "medium-low",
      "style_notes": "flat black stage, separated slender curved glass-panel shards, one large pale pane, six colored panes, no waveform, audio-band, or triangular-tile layout"
    },
    "icon_intent": {
      "metaphor": "creative filter panes",
      "small_size_readability": "must remain clear at 64x64 as separated curved panes on black",
      "must_feel_like": ["creative", "premium", "luminous", "controlled"],
      "must_not_feel_like": ["audio waveform", "equalizer", "stacked waves", "rainbow logo", "camera lens", "paint splash", "plastic gel icon"]
    },
    "layering_policy": {
      "negative_space_strategy": "visible-background-between-layers",
      "cutouts_are_layers": true,
      "description": "Every glass pane is an independent layer. Black gaps are the background showing between panes. Do not create masks, clipPaths, transparent holes, soft alpha cutouts, or a single continuous ribbon."
    },
    "subject_topology": {
      "type": "separated slender curved glass-panel shard cluster",
      "primary_parts": [
        "main-pale-pane: largest white slender curved tapered glass pane, rising diagonally through the center",
        "color-pane-yellow: small yellow slender curved pane at upper-left",
        "color-pane-green: large green slender curved pane near upper-center",
        "color-pane-magenta: small magenta slender curved pane on the left",
        "color-pane-teal: medium teal slender curved pane near lower-left",
        "color-pane-blue: medium blue slender curved pane on the right",
        "color-pane-coral: small coral slender curved pane at lower-right"
      ],
      "silhouette_rejects": [
        "horizontal waveform",
        "audio-band stack",
        "equalizer",
        "continuous rainbow ribbon",
        "broad triangular tile",
        "kite tile",
        "trapezoid tile",
        "lens circle",
        "flower",
        "paint splatter",
        "many tiny confetti shards"
      ]
    },
    "canvas": {
      "size": 1024,
      "composition_anchor": "center",
      "subject_scale": {
        "width_pct": [0.66, 0.82],
        "height_pct": [0.66, 0.82]
      },
      "safe_area": {
        "x": [110, 900],
        "y": [110, 900]
      },
      "alignment": "loose diagonal prism cluster, centered, with black gaps between all slender curved panes"
    },
    "background": {
      "type": "solid",
      "color": "#050607",
      "gradient_stops": [],
      "gradient_policy": {
        "applies": false,
        "reason": "flat black stage keeps glass panes separable"
      },
      "composer_fill_target": {
        "solid": "extended-srgb:0.020 0.024 0.027 1"
      }
    },
    "shared_pane_constraints": [
      "one independent slender curved tapered pane path",
      "long leaf-like arc or boomerang silhouette",
      "crisp outer boundary",
      "subtle same-hue internal gradient allowed",
      "controlled darker edge allowed",
      "no long white specular streak",
      "no plastic shine",
      "no gel bevel",
      "no glow",
      "no drop shadow",
      "no blur",
      "no continuous waveform strip",
      "no broad triangular/kite/trapezoid tile"
    ],
    "layers": [
      {
        "id": "main-pale-pane",
        "order": 1,
        "role": "largest pale glass pane",
        "format_target": "svg_or_clean_png",
        "shape_model": "large slender curved tapered pane path",
        "description": "largest white slender curved glass pane sweeping upward through the center, broad enough to lead but still leaf-like and separate from all colored panes",
        "fill": "#F7F7F4",
        "bounds": {
          "x": [250, 675],
          "y": [180, 805]
        },
        "geometry_constraints": ["crisp boundary", "rounded tapered ends", "subtle inner gray depth allowed", "no specular streak", "no plastic shine"],
        "must_preserve": ["largest central pale pane", "diagonal upward sweep", "separate black gaps"],
        "must_not_add": ["waveform teeth", "audio peaks", "lens circle", "continuous ribbon", "triangular tile", "kite tile"]
      },
      {
        "id": "color-pane-yellow",
        "order": 2,
        "role": "upper-left yellow glass pane",
        "format_target": "svg_or_clean_png",
        "shape_model": "small slender curved tapered pane path",
        "description": "small yellow slender curved glass pane at upper-left, separated from all other panes",
        "fill": "#F8EA00",
        "bounds": {
          "x": [180, 470],
          "y": [125, 330]
        },
        "geometry_constraints": ["crisp boundary", "same-hue yellow gradient allowed", "no shine streak", "no glow"],
        "must_preserve": ["upper-left placement", "separate small pane"],
        "must_not_add": ["sparkle", "extra yellow fragments", "text"]
      },
      {
        "id": "color-pane-green",
        "order": 3,
        "role": "upper green glass pane",
        "format_target": "svg_or_clean_png",
        "shape_model": "large slender curved tapered pane path",
        "description": "large green slender curved glass pane near upper-center, angled diagonally and separated by black gaps",
        "fill": "#26E36E",
        "bounds": {
          "x": [355, 700],
          "y": [135, 505]
        },
        "geometry_constraints": ["crisp boundary", "same-hue green gradient allowed", "no shine streak", "no glow"],
        "must_preserve": ["large green pane", "upper position", "black gap from main pane"],
        "must_not_add": ["wave strip", "triangular tile", "transparent smear", "plastic highlight"]
      },
      {
        "id": "color-pane-magenta",
        "order": 4,
        "role": "left magenta glass pane",
        "format_target": "svg_or_clean_png",
        "shape_model": "small slender curved tapered pane path",
        "description": "small magenta slender curved glass pane on the left, supporting the diagonal cluster without forming a wave",
        "fill": "#C3488B",
        "bounds": {
          "x": [120, 360],
          "y": [315, 515]
        },
        "geometry_constraints": ["crisp boundary", "same-hue magenta gradient allowed", "no shine streak", "no glow"],
        "must_preserve": ["left-side magenta pane", "separate readable silhouette"],
        "must_not_add": ["extra purple fragments", "soft transparent smear", "text"]
      },
      {
        "id": "color-pane-teal",
        "order": 5,
        "role": "lower-left teal glass pane",
        "format_target": "svg_or_clean_png",
        "shape_model": "medium slender curved tapered pane path",
        "description": "medium teal slender curved glass pane near lower-left, broad enough to read at small size but still leaf-like",
        "fill": "#00A99A",
        "bounds": {
          "x": [170, 480],
          "y": [490, 690]
        },
        "geometry_constraints": ["crisp boundary", "same-hue teal gradient allowed", "no shine streak", "no glow"],
        "must_preserve": ["lower-left teal pane", "broad simple silhouette"],
        "must_not_add": ["audio band", "waveform strip", "triangular tile", "blurred tail"]
      },
      {
        "id": "color-pane-blue",
        "order": 6,
        "role": "right blue glass pane",
        "format_target": "svg_or_clean_png",
        "shape_model": "medium slender curved tapered pane path",
        "description": "medium blue slender curved glass pane on the right side, separate from the pale pane and angled like a lens shard",
        "fill": "#1E63F0",
        "bounds": {
          "x": [605, 860],
          "y": [350, 680]
        },
        "geometry_constraints": ["crisp boundary", "same-hue blue gradient allowed", "no shine streak", "no glow"],
        "must_preserve": ["right-side blue pane", "black gap from main pane"],
        "must_not_add": ["extra blue shards", "lens circle", "plastic highlight"]
      },
      {
        "id": "color-pane-coral",
        "order": 7,
        "role": "lower-right coral glass pane",
        "format_target": "svg_or_clean_png",
        "shape_model": "small slender curved tapered pane path",
        "description": "small coral slender curved glass pane at lower-right, balancing the yellow pane",
        "fill": "#EF6256",
        "bounds": {
          "x": [705, 870],
          "y": [565, 820]
        },
        "geometry_constraints": ["crisp boundary", "same-hue coral gradient allowed", "no shine streak", "no glow"],
        "must_preserve": ["lower-right coral pane", "separate silhouette"],
        "must_not_add": ["sparkle", "extra coral pieces", "text"]
      }
    ],
    "conversion_constraints": {
      "target_layer_count": "7 foreground panes plus background",
      "svg_first": true,
      "allowed_svg_primitives": ["filled path", "linear gradient"],
      "forbidden_in_svg_assets": [
        "text",
        "image",
        "filter",
        "clipPath",
        "mask",
        "stroke",
        "drop shadow",
        "glow",
        "blur",
        "long specular highlight",
        "white shine streak",
        "plastic shine",
        "gel bevel",
        "soft unclear boundary",
        "boolean hole",
        "alpha cutout"
      ],
      "png_fallback_allowed_only_for": ["controlled-pane-gradient", "strict-fidelity"]
    },
    "image_generation_constraints": {
      "must": [
        "flat near-black stage",
        "one large pale slender curved glass pane",
        "six separated colored slender curved glass panes",
        "tapered pane silhouettes",
        "crisp hard boundaries",
        "clear black gaps between panes"
      ],
      "avoid": [
        "audio waveform",
        "equalizer",
        "stacked waves",
        "sound spectrum",
        "continuous rainbow ribbon",
        "broad triangular tile",
        "kite tile",
        "trapezoid tile",
        "lens",
        "camera body",
        "glow",
        "long white shine streak",
        "plastic shine",
        "gel bevel",
        "tiny confetti",
        "paint splatter",
        "drop shadow",
        "text",
        "watermark"
      ]
    }
  }
}
```
