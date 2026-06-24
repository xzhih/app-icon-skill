# App Icon Template Creator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an `app-icon-template-creator` skill that turns one or more user-provided app icon references into a proven, reusable `app-icon-gen` style template by using reference analysis, image-generation reconstruction, migration tests, and package verification gates.

**Architecture:** Add a new workflow skill under `skills/app-icon-template-creator/` that reuses `codex-image-gen` for bitmap reconstruction and reuses `app-icon-gen` for package verification. The skill's core value is a strict evidence loop: analyze reference image -> reconstruct reference style -> extract style grammar -> generate multiple same-style variants -> verify package readiness -> write the final template file. A small local lint script checks template document structure; visual judgment and existing `app-icon-gen` verification remain the primary quality gates.

**Tech Stack:** Codex skills Markdown, Node.js 18+ scripts, existing `codex-image-gen` image generation script, existing `app-icon-gen` authoring and verification scripts, `skills.sh.json`, repository README files.

---

## File Structure

- Create: `skills/app-icon-template-creator/SKILL.md`
  - Main skill entrypoint and workflow contract.
  - Tells agents when to use this skill, which references to read, and how to decide completion.
- Create: `skills/app-icon-template-creator/agents/openai.yaml`
  - Human-facing metadata for the skill picker.
- Create: `skills/app-icon-template-creator/references/reference-analysis-protocol.md`
  - The fixed analysis lens for reading source icons.
  - Defines what to extract from background, subject topology, composition, palette, material, layer model, and drift risks.
- Create: `skills/app-icon-template-creator/references/reconstruction-gates.md`
  - The evidence gate for proving the analysis can reproduce the reference style before template extraction.
- Create: `skills/app-icon-template-creator/references/template-extraction.md`
  - Rules for converting a successful reconstruction into a reusable `app-icon-gen` semantic prompt template.
- Create: `skills/app-icon-template-creator/references/migration-tests.md`
  - Rules for generating several different app concepts from the draft template and judging whether the style remains stable.
- Create: `skills/app-icon-template-creator/references/template-output-format.md`
  - Required sections and quality rules for the final template Markdown file.
- Create: `skills/app-icon-template-creator/scripts/template_lint.mjs`
  - Lightweight structural lint for generated template Markdown files.
- Create: `skills/app-icon-template-creator/scripts/package.json`
  - Script entrypoint for `template-lint`.
- Modify: `skills.sh.json`
  - Add `app-icon-template-creator` to the App Icons grouping.
- Modify: `README.md`
  - Document the new skill in English.
- Modify: `README.zh.md`
  - Document the new skill in Chinese.

## Scope Boundaries

- Do not implement a separate computer-vision scoring engine in v1.
- Do not change `app-icon-gen` package generation logic in v1.
- Do not add generated user templates to the built-in template library automatically; the skill should write a candidate template and tell the user where it is.
- Do not require pixel-perfect reconstruction of the source icon. The gate is style-equivalent reconstruction: topology, composition, palette grammar, material grammar, and layer grammar must match well enough to support template extraction.
- Do not copy protected brand identity into reusable templates. The template must abstract style language, not preserve a proprietary logo shape or exact app identity.

## Skill Creator Python Environment

Use this local temporary venv for every `skill-creator` Python script in this plan. The macOS system Python may not provide a `python` executable or PyYAML.

```bash
SKILL_CREATOR_PY=/tmp/app-icon-skill-validate-venv/bin/python
if [ ! -x "$SKILL_CREATOR_PY" ]; then
  python3 -m venv /tmp/app-icon-skill-validate-venv
  "$SKILL_CREATOR_PY" -m pip install --quiet --upgrade pip
  "$SKILL_CREATOR_PY" -m pip install --quiet PyYAML
fi
```

## Task 1: Scaffold the New Skill

**Files:**
- Create: `skills/app-icon-template-creator/SKILL.md`
- Create: `skills/app-icon-template-creator/agents/openai.yaml`
- Create: `skills/app-icon-template-creator/references/`
- Create: `skills/app-icon-template-creator/scripts/`

- [ ] **Step 1: Create the skill folder with Skill Creator tooling**

Run:

```bash
SKILL_CREATOR_PY=/tmp/app-icon-skill-validate-venv/bin/python
if [ ! -x "$SKILL_CREATOR_PY" ]; then
  python3 -m venv /tmp/app-icon-skill-validate-venv
  "$SKILL_CREATOR_PY" -m pip install --quiet --upgrade pip
  "$SKILL_CREATOR_PY" -m pip install --quiet PyYAML
fi
"$SKILL_CREATOR_PY" /Users/zero/.codex/skills/.system/skill-creator/scripts/init_skill.py app-icon-template-creator --path /Users/zero/code/My/app-icon-skill/skills --resources scripts,references --interface display_name="App Icon Template Creator" --interface short_description="Create reusable app icon style templates from references" --interface default_prompt="Use $app-icon-template-creator to analyze the provided app icon reference, prove the style with reconstruction and migration tests, then write a reusable app-icon-gen template."
```

Expected:

```text
Created skill at /Users/zero/code/My/app-icon-skill/skills/app-icon-template-creator
```

- [ ] **Step 2: Verify scaffolded required files exist**

Run:

```bash
test -f skills/app-icon-template-creator/SKILL.md
test -f skills/app-icon-template-creator/agents/openai.yaml
test -d skills/app-icon-template-creator/references
test -d skills/app-icon-template-creator/scripts
```

Expected: command exits with status `0`.

- [ ] **Step 3: Commit scaffold**

Run:

```bash
git add skills/app-icon-template-creator
git commit -m "feat: scaffold app icon template creator skill"
```

Expected: commit succeeds.

## Task 2: Write the Skill Workflow Contract

**Files:**
- Modify: `skills/app-icon-template-creator/SKILL.md`

- [ ] **Step 1: Replace `SKILL.md` with the workflow contract**

Write this content to `skills/app-icon-template-creator/SKILL.md`:

```markdown
---
name: app-icon-template-creator
description: Use when creating a reusable app-icon-gen style template from one or more existing app icon references, generated icon concepts, screenshots, SVGs, or icon packages. This skill analyzes the reference design language, uses codex-image-gen to reconstruct the style, tests whether the style transfers across different app concepts, and writes a stable semantic image prompt template with conversion rules for app-icon-gen.
---

# App Icon Template Creator

Create a reusable `app-icon-gen` style template from reference icon artwork. The goal is not to copy a source icon. The goal is to extract a transferable design language that can generate different app icons with a consistent style and then package cleanly through `app-icon-gen`.

## Hard Contract

- Inspect supplied references before asking questions: image files, SVGs, existing `.icon` bundles, generated concepts, screenshots, or project assets.
- Use one working root for each template creation run: `<delivery>/tmp/work/`.
- Preserve the selected source reference as `<delivery>/<template-name>.origin.png` or `<delivery>/<template-name>.origin.svg`.
- Record the current analysis in `<delivery>/tmp/work/reference-analysis.md`.
- Record each reconstruction prompt in `<delivery>/tmp/work/reconstruction-prompt-<n>.txt`.
- Save reconstruction outputs under `<delivery>/tmp/work/reconstruction-<n>.png`.
- Record each migration-test prompt in `<delivery>/tmp/work/migration-<n>-prompt.txt`.
- Save migration-test outputs under `<delivery>/tmp/work/migration-<n>.png`.
- Write the final candidate template to `<delivery>/<template-name>.md`.
- Do not call the template complete until reconstruction, migration, and package-readiness gates have all been checked.
- Do not create a template that preserves a proprietary logo, exact mascot identity, unique brand mark, or exact source arrangement unless the user explicitly owns it and asks for a private template.

## Workflow

1. Choose a delivery folder and template slug. Use a short lowercase hyphenated slug such as `black-stage-pane-cluster`.
2. Read `references/reference-analysis-protocol.md` and analyze the source icon through that lens.
3. Read `references/reconstruction-gates.md`, then write a reconstruction prompt that should reproduce the source style without naming a reusable template yet.
4. Use `codex-image-gen` to generate one or more reconstruction images from the prompt. When a source image is supplied, pass it as a style/reference image and label its role in the prompt.
5. Compare source and reconstruction with visual inspection and, when useful, `app-icon-gen` reference comparison reports. Repair the analysis and prompt until the reconstruction is style-equivalent or the limitation is documented.
6. Read `references/template-extraction.md` and extract the reusable style grammar from the successful reconstruction: fixed style constraints, variant axes, app-specific subject slots, conversion flow, and drift guards.
7. Read `references/migration-tests.md`, then generate at least three migration tests for different app contexts. Use contexts that change the app metaphor while keeping the style family.
8. Judge whether the migration outputs still feel like the same template. If they diverge, repair the template constraints before continuing.
9. Read `references/template-output-format.md`, then write the final candidate template Markdown file.
10. Run `npm --prefix skills/app-icon-template-creator/scripts run template-lint -- <candidate-template.md>`.
11. For at least one migration output, run the `app-icon-gen` package flow and verification. Use the candidate template's conversion flow as the route. If the package cannot become a complete candidate, revise the template.

## Reference Routing

- `references/reference-analysis-protocol.md`: always read first; defines the image-analysis lens.
- `references/reconstruction-gates.md`: read before using `codex-image-gen` to reproduce the source style.
- `references/template-extraction.md`: read after a reconstruction is accepted.
- `references/migration-tests.md`: read before testing the draft template across multiple app concepts.
- `references/template-output-format.md`: read before writing or linting the final template.

## Completion Gate

Complete only when all applicable checks are true:

- A source evidence file exists at the delivery root.
- `tmp/work/reference-analysis.md` exists and names the style invariants and drift risks.
- At least one reconstruction output was generated and inspected.
- Reconstruction is accepted as style-equivalent, or the accepted differences are documented as non-template-critical.
- At least three migration outputs were generated and inspected.
- Migration outputs preserve the same design language while changing app-specific subject semantics.
- The final template contains all required sections from `template-output-format.md`.
- `template-lint` passes.
- At least one generated migration candidate has been packaged through `app-icon-gen` and reached `complete_candidate`, or a documented blocker explains why package verification must wait.

Final response must include the delivery path, final template path, source evidence path, reconstruction outputs inspected, migration outputs inspected, template-lint result, package verification result, and any accepted limitations.
```

- [ ] **Step 2: Validate skill frontmatter**

Run:

```bash
SKILL_CREATOR_PY=/tmp/app-icon-skill-validate-venv/bin/python
"$SKILL_CREATOR_PY" /Users/zero/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/app-icon-template-creator
```

Expected: validation passes.

- [ ] **Step 3: Commit workflow contract**

Run:

```bash
git add skills/app-icon-template-creator/SKILL.md
git commit -m "feat: define app icon template creator workflow"
```

Expected: commit succeeds.

## Task 3: Write the Reference Analysis Protocol

**Files:**
- Create: `skills/app-icon-template-creator/references/reference-analysis-protocol.md`

- [ ] **Step 1: Create the protocol reference**

Write this content to `skills/app-icon-template-creator/references/reference-analysis-protocol.md`:

```markdown
# Reference Analysis Protocol

Analyze the source icon for transferable template grammar. Do not describe it as generic art direction. Extract the visual rules that another agent can use to generate different app icons in the same style.

## Required Analysis Sections

### 1. Source Role And Rights

Record whether the source is user-owned, public inspiration, generated concept, existing app icon, SVG, screenshot, or `.icon` package. If ownership is unclear, create a style abstraction and avoid exact identity copying.

### 2. Background Grammar

Classify:

- Type: solid, low-contrast gradient, high-contrast gradient, material field, black stage, light field, transparent source, photographic, or complex.
- Shape: full square canvas, rounded preview only, inset plate, border, rim, or masked object.
- Composer target: solid fill, gradient fill, or generated source layer.
- Drift risks: glow inflation, noisy gradient, fake bevel, duplicated background layer, border drift.

### 3. Subject Topology

Identify the foreground as one of these families:

- single geometric mark
- organic blob or soft identity shape
- continuous loop or ribbon
- separated pane cluster
- mascot or face-like mark
- cropped silhouette
- sticker/decal set
- orbit/capsule cluster
- letterform or monogram
- material object reduced to base silhouette
- other named topology

Record the primary parts, layer count, which parts are mandatory, which parts can vary, and which details are app-specific.

### 4. Composition And Scale

Record anchor, scale, safe area, crop behavior, negative space, visual weight, and whether the subject touches or nearly touches the app mask. Use approximate percentages, not only adjectives.

### 5. Palette Grammar

Record background colors, foreground colors, accent colors, contrast model, allowed palette variants, and whether colors are sampled exactly or semantically chosen. Separate fixed style colors from app-specific colors.

### 6. Material Grammar

Classify material as flat, subtle gradient, glass, bevel, shadowed, glowing, grainy, sticker-like, clay-like, or mixed. Decide which material effects belong in generated reference art and which must be excluded from clean `app-icon-gen` source layers.

### 7. Layer Grammar

List expected semantic layers from bottom to top. For each layer, record target format (`svg`, `svg_or_clean_png`, or `clean_png`), fill behavior, geometry constraints, and forbidden renderer residue.

### 8. Template Invariants

Write 5-12 rules that must survive every generated icon in this style family. These should be concrete, visual, and testable.

### 9. Variant Axes

Write the controlled ways the template may vary: subject metaphor, topology count, anchor, palette family, accent usage, material intensity, and scale range.

### 10. Drift Guards

Write negative constraints that prevent common failures. Include shape drift, material drift, semantic drift, renderer residue, extra symbols, tiny details, text, watermark, and brand copying risks.

## Output Shape

Save the analysis as `<delivery>/tmp/work/reference-analysis.md` with these headings:

- `Source Role And Rights`
- `Background Grammar`
- `Subject Topology`
- `Composition And Scale`
- `Palette Grammar`
- `Material Grammar`
- `Layer Grammar`
- `Template Invariants`
- `Variant Axes`
- `Drift Guards`
- `Reconstruction Prompt Hypothesis`
```

- [ ] **Step 2: Check required headings**

Run:

```bash
rg "Source Role And Rights|Background Grammar|Subject Topology|Drift Guards|Reconstruction Prompt Hypothesis" skills/app-icon-template-creator/references/reference-analysis-protocol.md
```

Expected: all five heading names appear.

- [ ] **Step 3: Commit analysis protocol**

Run:

```bash
git add skills/app-icon-template-creator/references/reference-analysis-protocol.md
git commit -m "feat: add app icon reference analysis protocol"
```

Expected: commit succeeds.

## Task 4: Write Reconstruction And Migration Gates

**Files:**
- Create: `skills/app-icon-template-creator/references/reconstruction-gates.md`
- Create: `skills/app-icon-template-creator/references/migration-tests.md`

- [ ] **Step 1: Create reconstruction gates**

Write this content to `skills/app-icon-template-creator/references/reconstruction-gates.md`:

```markdown
# Reconstruction Gates

Reconstruction proves that the analysis captured the source style. It does not prove the final template is reusable.

## Prompt Shape

Use this structure for reconstruction prompts:

```text
Use case: app-icon-style-reconstruction
Reference role: Image 1 is the style and composition reference; do not copy protected identity beyond the user's permitted scope.
Asset type: Apple app icon reference image
Subject: [describe the same source subject only for reconstruction]
Background grammar: [solid/gradient/stage/material and colors]
Subject topology: [parts, layer count, topology]
Composition: [anchor, scale, safe area, crop behavior]
Palette/material: [colors and material behavior]
Layering: [opaque overlays, visible gaps, no transparent carved holes unless source truly requires it]
Quality: premium App Store icon, readable at 64px, clean silhouette.
No text, watermark, extra symbols, unrelated objects, or style drift.
```

## Acceptance Standard

Accept a reconstruction only when it is style-equivalent:

- Same background grammar.
- Same subject topology family.
- Similar composition anchor and scale.
- Similar palette grammar or documented intentional palette abstraction.
- Similar material grammar.
- Similar layer grammar and negative-space strategy.
- No major extra symbols.
- No material or renderer effects that would make `app-icon-gen` conversion impossible.

## Evidence Order

1. Inspect source and reconstruction side by side for whole-icon style.
2. Inspect overlay or diff when geometry, scale, or placement is disputed.
3. Inspect local hotspots when one region is failing repeatedly.
4. Repair analysis before repairing prompt if the prompt failure reveals a missing style rule.
5. Stop after three failed reconstructions and write the blocker: missing source clarity, conflicting style grammar, generator limitation, or package-unfriendly artwork.

## Non-Critical Differences

These may be accepted if they do not affect template extraction:

- Exact curve coordinates differ but topology and visual rhythm match.
- Exact source colors differ but palette relationship matches.
- Minor antialiasing, mask, or platform preview differences.
- A source-specific object detail is simplified for template abstraction.

## Critical Failures

Do not extract a template when reconstruction has any of these:

- Different topology family.
- Different background grammar.
- Changed material category, such as flat becoming glossy glass.
- Extra icons, text, UI details, or mascot features.
- Overfit brand mark copying when a public/inspiration source should be abstracted.
- Dirty raster fragments that cannot map to semantic layers.
```

- [ ] **Step 2: Create migration-test gates**

Write this content to `skills/app-icon-template-creator/references/migration-tests.md`:

```markdown
# Migration Tests

Migration tests prove that the draft template can generate different app icons while preserving one design language.

## Required Test Set

Generate at least three different app concepts:

1. A productivity or utility app.
2. A consumer or lifestyle app.
3. A creative, media, health, finance, or developer-tool app that stresses a different metaphor.

If the source style is strongly domain-specific, choose three concepts inside adjacent domains and document the narrower template scope.

## Prompt Rules

Each migration prompt must use the draft template's `Style Family Template`. Change only the app name, category, job-to-be-done, subject metaphor, and approved variant axes.

Do not copy the reconstruction subject into migration tests unless one test intentionally checks same-domain reuse.

## Acceptance Standard

Accept the draft template only when all migration outputs:

- Feel like the same style family.
- Use different app-specific subjects.
- Preserve the fixed background grammar.
- Preserve the fixed material grammar.
- Preserve the topology family or allowed topology range.
- Stay readable at small size.
- Avoid forbidden drift guards.
- Look packageable as semantic SVG or clean PNG layers according to the conversion flow.

## Repair Rules

- If all outputs drift in the same way, strengthen the Style Family Template and Drift Guards.
- If one app concept fails because the metaphor is incompatible, narrow the template's use cases.
- If the style only works by naming the original subject, the source is not a reusable template yet.
- If the outputs look consistent but unpackageable, revise the Template Conversion Flow before acceptance.

## Evidence To Save

Save:

- `<delivery>/tmp/work/migration-1-prompt.txt`
- `<delivery>/tmp/work/migration-1.png`
- `<delivery>/tmp/work/migration-2-prompt.txt`
- `<delivery>/tmp/work/migration-2.png`
- `<delivery>/tmp/work/migration-3-prompt.txt`
- `<delivery>/tmp/work/migration-3.png`
- `<delivery>/tmp/work/migration-review.md`
```

- [ ] **Step 3: Commit gate references**

Run:

```bash
git add skills/app-icon-template-creator/references/reconstruction-gates.md skills/app-icon-template-creator/references/migration-tests.md
git commit -m "feat: add template reconstruction and migration gates"
```

Expected: commit succeeds.

## Task 5: Write Template Extraction And Output Format References

**Files:**
- Create: `skills/app-icon-template-creator/references/template-extraction.md`
- Create: `skills/app-icon-template-creator/references/template-output-format.md`

- [ ] **Step 1: Create template extraction rules**

Write this content to `skills/app-icon-template-creator/references/template-extraction.md`:

```markdown
# Template Extraction

Extract a template only after a reconstruction is accepted. The template must preserve style grammar without locking the source subject.

## Extraction Decisions

### Fixed Style Constraints

Keep constraints that define the family: background grammar, topology family, material category, layer strategy, readability rules, and drift guards.

### App-Specific Slots

Turn source-specific identity into slots:

- `{app_name}`
- `{category or job-to-be-done}`
- `{subject metaphor}`
- `{composition anchor}`
- `{palette variant}`
- `{accent behavior}`

### Variant Axes

Only include axes that migration tests can safely vary. Do not offer variation that breaks packageability or style identity.

### Conversion Flow

Choose one default route:

- `direct semantic SVG`: simple topology, crisp geometric or organic paths.
- `hybrid semantic layers`: some paths can be drawn, some isolated layers may use clean PNG.
- `clean PNG per-layer`: painterly, glassy, or dense elements that are still separable.

Never set the default route to a single full rendered icon unless the template is explicitly a non-editable PNG fallback template.

### Drift Guards

Write negative constraints as concrete visual failures, not taste words. Prefer `no internal pane seams`, `no extra tiny symbols`, and `no hard clipped terminals` over `do not make it ugly`.

## Overfitting Check

Before writing the final template, ask:

- Does the template require the original app subject to work?
- Would three different app categories still look like siblings?
- Are exact brand colors required, or can the palette relationship vary?
- Are unique source shapes abstracted enough for public reuse?
- Does the conversion flow explain how to package the result?

If any answer fails, repair the draft template before migration tests.
```

- [ ] **Step 2: Create output format rules**

Write this content to `skills/app-icon-template-creator/references/template-output-format.md`:

````markdown
# Template Output Format

The final template is a Markdown file compatible with the style of `skills/app-icon-gen/examples/semantic-image-prompts/`.

## Required Sections

The candidate template must contain these headings in order:

```markdown
# <template-slug>

Use this for ...

Expected source-layer mapping:

- background -> ...
- <layer-id> -> ...

## Style Family Template

```text
...
```

## Variant Axes

- ...

## Template Conversion Flow

...

## Reconstruction Evidence

...

## Migration Evidence

...

## Example Instantiation (Not A Default)

```text
...
```

## Example Conversion Contract (Adapt After Selection)

```json
...
```
```

## Quality Rules

- The title slug must be lowercase hyphen-case.
- The first paragraph must name the intended app categories and the core visual grammar.
- `Style Family Template` must use slots for app-specific content.
- `Variant Axes` must name only safe variations.
- `Template Conversion Flow` must explain the expected `app-icon-gen` route.
- `Reconstruction Evidence` must summarize source, accepted reconstruction, and accepted differences.
- `Migration Evidence` must list at least three tested app concepts and whether they preserved the style.
- `Example Instantiation` must not become the default subject.
- `Example Conversion Contract` must contain valid JSON.
- Negative constraints must be concrete and visual.

## Public Vs Private Templates

For public templates, remove exact brand marks, source app names, proprietary mascot identity, and exact copyrighted compositions.

For private user-owned templates, preserve the user's named design language when requested, but still separate fixed style grammar from app-specific subject slots.
````

- [ ] **Step 3: Commit extraction references**

Run:

```bash
git add skills/app-icon-template-creator/references/template-extraction.md skills/app-icon-template-creator/references/template-output-format.md
git commit -m "feat: add template extraction and output format rules"
```

Expected: commit succeeds.

## Task 6: Add Template Structural Lint

**Files:**
- Create: `skills/app-icon-template-creator/scripts/package.json`
- Create: `skills/app-icon-template-creator/scripts/template_lint.mjs`

- [ ] **Step 1: Create script package file**

Write this content to `skills/app-icon-template-creator/scripts/package.json`:

```json
{
  "name": "app-icon-template-creator-scripts",
  "private": true,
  "type": "module",
  "scripts": {
    "template-lint": "node template_lint.mjs"
  }
}
```

- [ ] **Step 2: Create `template_lint.mjs`**

Write this content to `skills/app-icon-template-creator/scripts/template_lint.mjs`:

```javascript
#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const input = process.argv[2];

if (!input) {
  console.error("Usage: npm --prefix skills/app-icon-template-creator/scripts run template-lint -- <template.md>");
  process.exit(2);
}

const filePath = path.resolve(input);
const markdown = fs.readFileSync(filePath, "utf8");

const requiredHeadings = [
  "## Style Family Template",
  "## Variant Axes",
  "## Template Conversion Flow",
  "## Reconstruction Evidence",
  "## Migration Evidence",
  "## Example Instantiation (Not A Default)",
  "## Example Conversion Contract (Adapt After Selection)"
];

const failures = [];

if (!/^# [a-z0-9]+(?:-[a-z0-9]+)*\n/m.test(markdown)) {
  failures.push("title must be lowercase hyphen-case");
}

for (const heading of requiredHeadings) {
  if (!markdown.includes(heading)) {
    failures.push(`missing heading: ${heading}`);
  }
}

if (!markdown.includes("Expected source-layer mapping:")) {
  failures.push("missing Expected source-layer mapping section");
}

if (!/```text[\s\S]*?\{app_name\}[\s\S]*?```/.test(markdown)) {
  failures.push("Style Family Template must include a text fence with {app_name}");
}

const jsonMatch = markdown.match(/## Example Conversion Contract \(Adapt After Selection\)[\s\S]*?```json\n([\s\S]*?)\n```/);
if (!jsonMatch) {
  failures.push("missing JSON fence in Example Conversion Contract");
} else {
  try {
    JSON.parse(jsonMatch[1]);
  } catch (error) {
    failures.push(`Example Conversion Contract JSON is invalid: ${error.message}`);
  }
}

if (/TBD|TODO|placeholder|fill in later/i.test(markdown)) {
  failures.push("template contains placeholder language");
}

if (failures.length > 0) {
  console.error(JSON.stringify({ ok: false, file: filePath, failures }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({ ok: true, file: filePath }, null, 2));
```

- [ ] **Step 3: Add executable bit**

Run:

```bash
chmod +x skills/app-icon-template-creator/scripts/template_lint.mjs
```

Expected: command exits with status `0`.

- [ ] **Step 4: Create a temporary valid template sample**

Run:

```bash
tmp_sample="$(mktemp /tmp/app-icon-template-sample.XXXXXX.md)"
cat > "$tmp_sample" <<'EOF'
# sample-template

Use this for testing the linter.

Expected source-layer mapping:

- background -> solid fill
- mark -> SVG path

## Style Family Template

```text
Apple app icon for {app_name}, {category or job-to-be-done}.
No text, watermark, or extra symbols.
```

## Variant Axes

- Subject metaphor.

## Template Conversion Flow

Default route: direct semantic SVG.

## Reconstruction Evidence

Accepted style-equivalent reconstruction.

## Migration Evidence

Three migration concepts preserved the style.

## Example Instantiation (Not A Default)

```text
Apple app icon for Sample, a utility app.
```

## Example Conversion Contract (Adapt After Selection)

```json
{
  "task": "generate_app_icon_reference",
  "semantic_icon_design": {
    "version": "semantic-icon-design/v0.1",
    "route": "concept-to-package"
  }
}
```
EOF
npm --prefix skills/app-icon-template-creator/scripts run template-lint -- "$tmp_sample"
```

Expected:

```json
{
  "ok": true,
  "file": "/tmp/app-icon-template-sample..."
}
```

- [ ] **Step 5: Verify invalid template fails**

Run:

```bash
tmp_bad="$(mktemp /tmp/app-icon-template-bad.XXXXXX.md)"
printf '# Bad Title\n\nTODO\n' > "$tmp_bad"
if npm --prefix skills/app-icon-template-creator/scripts run template-lint -- "$tmp_bad"; then
  echo "expected lint failure but got success"
  exit 1
else
  echo "invalid template rejected"
fi
```

Expected:

```text
invalid template rejected
```

- [ ] **Step 6: Commit script**

Run:

```bash
git add skills/app-icon-template-creator/scripts/package.json skills/app-icon-template-creator/scripts/template_lint.mjs
git commit -m "feat: add app icon template linter"
```

Expected: commit succeeds.

## Task 7: Register The Skill In Repository Metadata

**Files:**
- Modify: `skills.sh.json`
- Modify: `README.md`
- Modify: `README.zh.md`

- [ ] **Step 1: Update `skills.sh.json`**

Change:

```json
"skills": [
  "app-icon-gen"
]
```

To:

```json
"skills": [
  "app-icon-gen",
  "app-icon-template-creator"
]
```

- [ ] **Step 2: Validate JSON**

Run:

```bash
node -e "JSON.parse(require('node:fs').readFileSync('skills.sh.json', 'utf8')); console.log('skills.sh.json ok')"
```

Expected:

```text
skills.sh.json ok
```

- [ ] **Step 3: Update English README**

In `README.md`, add `app-icon-template-creator` beside `app-icon-gen` in the skill list and add this usage example:

```text
Use $app-icon-template-creator to turn this reference icon into a reusable app-icon-gen template. First prove the source style with reconstruction, then test the template across three different app concepts.
```

Also add a short section:

```markdown
### app-icon-template-creator

Creates reusable `app-icon-gen` style templates from reference app icons. It analyzes the source design language, reconstructs the style with `codex-image-gen`, tests whether the style transfers to different app concepts, and writes a candidate semantic prompt template with conversion rules.
```

- [ ] **Step 4: Update Chinese README**

In `README.zh.md`, add this section under `包含的 Skills`:

```markdown
### app-icon-template-creator

根据用户提供的参考 icon 创建可复用的 `app-icon-gen` 风格模板。它会先分析参考图的设计语言，再用 `codex-image-gen` 复刻风格，之后用多个不同 app 概念测试模板是否稳定，最后输出带转换规则的候选语义 prompt 模板。
```

Add this quick-start example:

```text
使用 $app-icon-template-creator 把这张参考 icon 沉淀成可复用模板。先通过复刻证明风格分析正确，再用三个不同 app 概念测试模板稳定性。
```

- [ ] **Step 5: Commit metadata and docs**

Run:

```bash
git add skills.sh.json README.md README.zh.md
git commit -m "docs: document app icon template creator skill"
```

Expected: commit succeeds.

## Task 8: Validate Skill And Plan-Driven Example Flow

**Files:**
- Read: `skills/app-icon-template-creator/SKILL.md`
- Read: `skills/app-icon-template-creator/references/*.md`
- Run: skill validation and linter

- [ ] **Step 1: Validate skill folder**

Run:

```bash
SKILL_CREATOR_PY=/tmp/app-icon-skill-validate-venv/bin/python
"$SKILL_CREATOR_PY" /Users/zero/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/app-icon-template-creator
```

Expected: validation passes.

- [ ] **Step 2: Search for placeholder language**

Run:

```bash
rg -n "TBD|TODO|placeholder|fill in later" skills/app-icon-template-creator README.md README.zh.md skills.sh.json
```

Expected: no matches.

- [ ] **Step 3: Check skill references are routed from `SKILL.md`**

Run:

```bash
for ref in reference-analysis-protocol reconstruction-gates template-extraction migration-tests template-output-format; do
  rg "references/${ref}.md" skills/app-icon-template-creator/SKILL.md >/dev/null || exit 1
done
echo "all references routed"
```

Expected:

```text
all references routed
```

- [ ] **Step 4: Dry-run the workflow mentally against an existing built-in template**

Use `skills/app-icon-gen/examples/semantic-image-prompts/organic-blob-fusemap.md` as the target shape of a final template and confirm:

```bash
npm --prefix skills/app-icon-template-creator/scripts run template-lint -- skills/app-icon-gen/examples/semantic-image-prompts/organic-blob-fusemap.md
```

Expected: this may fail because current built-in templates do not include `Reconstruction Evidence` or `Migration Evidence`. If it fails only for those two missing headings, the linter is correctly stricter for newly generated templates.

- [ ] **Step 5: Commit final validation adjustments if needed**

Run only if validation fixes were required:

```bash
git add skills/app-icon-template-creator README.md README.zh.md skills.sh.json
git commit -m "fix: align template creator validation"
```

Expected: commit succeeds if changes exist; skip when there are no changes.

## Task 9: Forward-Test With A Small Reference Icon Run

**Files:**
- Read: `assets/icon/IconForgeOrganicCore.icon/icon.json`
- Create test delivery folder outside tracked source, such as `/tmp/app-icon-template-creator-smoke`
- Produce candidate template in that delivery folder

- [ ] **Step 1: Prepare smoke-test delivery folder**

Run:

```bash
rm -rf /tmp/app-icon-template-creator-smoke
mkdir -p /tmp/app-icon-template-creator-smoke/tmp/work
```

Expected: folder exists.

- [ ] **Step 2: Use the new skill manually on the local example**

Ask an agent to use:

```text
Use $app-icon-template-creator with /Users/zero/code/My/app-icon-skill/assets/icon/IconForgeOrganicCore.icon as the reference. Create a reusable template in /tmp/app-icon-template-creator-smoke. Keep the run small: one reconstruction attempt and three migration prompts. Do not add the resulting template to the repository.
```

Expected artifacts:

```text
/tmp/app-icon-template-creator-smoke/<template-name>.md
/tmp/app-icon-template-creator-smoke/tmp/work/reference-analysis.md
/tmp/app-icon-template-creator-smoke/tmp/work/reconstruction-prompt-1.txt
/tmp/app-icon-template-creator-smoke/tmp/work/migration-1-prompt.txt
/tmp/app-icon-template-creator-smoke/tmp/work/migration-2-prompt.txt
/tmp/app-icon-template-creator-smoke/tmp/work/migration-3-prompt.txt
```

- [ ] **Step 3: Lint the smoke-test template**

Run:

```bash
npm --prefix skills/app-icon-template-creator/scripts run template-lint -- /tmp/app-icon-template-creator-smoke/<template-name>.md
```

Replace `<template-name>` with the actual file name.

Expected:

```json
{
  "ok": true,
  "file": "/tmp/app-icon-template-creator-smoke/..."
}
```

- [ ] **Step 4: Review whether the skill produced useful recovery context**

Open:

```bash
sed -n '1,240p' /tmp/app-icon-template-creator-smoke/tmp/work/reference-analysis.md
sed -n '1,260p' /tmp/app-icon-template-creator-smoke/<template-name>.md
```

Expected:

- The analysis names concrete style invariants.
- The final template separates fixed style constraints from app-specific slots.
- Migration evidence records at least three app concepts.
- The conversion flow names a route compatible with `app-icon-gen`.

- [ ] **Step 5: Commit skill refinements from smoke-test findings**

Run only if the smoke test reveals missing instructions:

```bash
git add skills/app-icon-template-creator
git commit -m "fix: refine app icon template creator smoke workflow"
```

Expected: commit succeeds if changes exist; skip when there are no changes.

## Task 10: Final Verification

**Files:**
- Entire repository

- [ ] **Step 1: Check working tree**

Run:

```bash
git status --short
```

Expected: only intended uncommitted files remain, or clean tree if all tasks committed.

- [ ] **Step 2: Validate all skill frontmatter**

Run:

```bash
SKILL_CREATOR_PY=/tmp/app-icon-skill-validate-venv/bin/python
"$SKILL_CREATOR_PY" /Users/zero/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/app-icon-gen
"$SKILL_CREATOR_PY" /Users/zero/.codex/skills/.system/skill-creator/scripts/quick_validate.py skills/app-icon-template-creator
```

Expected: both validations pass.

- [ ] **Step 3: Validate JSON files**

Run:

```bash
node -e "for (const f of ['skills.sh.json','skills/app-icon-template-creator/scripts/package.json','skills/app-icon-gen/scripts/package.json']) { JSON.parse(require('node:fs').readFileSync(f, 'utf8')); console.log(f + ' ok'); }"
```

Expected:

```text
skills.sh.json ok
skills/app-icon-template-creator/scripts/package.json ok
skills/app-icon-gen/scripts/package.json ok
```

- [ ] **Step 4: Run template linter sample again**

Run the valid sample command from Task 6 Step 4.

Expected: `ok: true`.

- [ ] **Step 5: Final commit if needed**

Run only if there are final uncommitted intended changes:

```bash
git add skills/app-icon-template-creator skills.sh.json README.md README.zh.md
git commit -m "feat: add app icon template creator"
```

Expected: commit succeeds if changes exist.

## Divergence Rules

Use these rules when implementation reveals that reality does not match this plan:

- If `init_skill.py` output differs, preserve the generated valid skill structure and update this plan's paths mentally; do not hand-build incompatible metadata.
- If `codex-image-gen` cannot run because credentials or quota are unavailable, complete the skill instructions and document that live reconstruction smoke testing is blocked by image-generation access.
- If a reference cannot be reconstructed after three attempts, do not weaken the gate; document the blocker and improve the analysis protocol only if the failure reveals missing instructions.
- If migration outputs are stylish but inconsistent, strengthen fixed style constraints and narrow variant axes.
- If migration outputs are consistent but fail `app-icon-gen` packaging, repair the conversion-flow instructions.
- If linter requirements reject useful templates, change the linter only when the rejected template still contains all evidence needed for future agents to recover context.
- If README structure differs from this plan, add the new skill in the closest existing section without reorganizing unrelated documentation.

## Self-Review

- Spec coverage: The plan covers scaffold, workflow contract, reference analysis, reconstruction gates, template extraction, migration testing, output format, structural linting, repository registration, docs, smoke testing, and final validation.
- Placeholder scan: No task uses `TBD`, `TODO`, or "fill in later" as implementation content.
- Type consistency: The skill name, folder name, npm script name, reference filenames, and template headings are consistent across tasks.
