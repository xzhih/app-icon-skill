---
name: app-icon-template-creator
description: Extract a reusable app-icon-gen style template from Apple icon references, screenshots, SVGs, concepts or .icon bundles and test it across apps.
---

# App Icon Template Creator

Extract a transferable design language. Keep the style grammar fixed and each app’s subject replaceable. Preserve a proprietary mark, mascot or exact arrangement only for an explicitly requested private template owned by the user.

## Inputs and working files

Inspect the supplied assets first. Use any raster generator that can work with the references, plus [app-icon-gen](../app-icon-gen/SKILL.md) for package verification. Resolve separately installed skills by name. Respect hosts that require the user to invoke the packaging skill explicitly. Template lint needs Node.js 22+.

Choose a lowercase hyphenated slug. Keep the selected source at `<delivery>/<slug>.origin.png` or `.origin.svg`. Save all analysis, prompts, trials and reviews under `<delivery>/tmp/work/`. Resolve the following paths relative to that working directory.

## Establish and test the style

1. Use the [analysis protocol](references/reference-analysis-protocol.md) to write `reference-analysis.md`. Identify style invariants, allowed variations and drift risks.
2. Apply the [reconstruction gates](references/reconstruction-gates.md). Save `reconstruction-prompt-<n>.txt` and `reconstruction-<n>.png`. Generate with the source labeled as a style reference. Compare the result with the source and record the acceptance basis or limitation in `reconstruction-review.md`. Stop after three failed reconstructions. Extract only from a style-equivalent result.
3. Follow [template extraction](references/template-extraction.md). Put fixed constraints, drift guards and app-specific slots in `Style Family Template`. Define `Variant Axes` and the `Template Conversion Flow`.
4. Run [migration tests](references/migration-tests.md) on at least three distinct app concepts. Save `migration-<n>-prompt.txt`, `migration-<n>.png` and `migration-review.md`. Check that the style transfers, the subjects change and the shapes remain legible and separable. Revise failing rules and retest affected concepts.
5. Write `<delivery>/<slug>.md` in the [required format](references/template-output-format.md), compatible with `app-icon-gen/examples/semantic-image-prompts/`. Keep trial evidence out of the template. From the template skill directory install dependencies with `npm --prefix scripts ci` when needed, then run `npm --prefix scripts run template-lint -- "$template"` with `template` set to the absolute file path.
6. Package at least one accepted migration using the template's conversion steps and the `app-icon-gen` Apple adapter in its own directory under `tmp/work/`. Inspect the package, record the applicable visual decision and verify it. Correct conversion problems in the template and recheck.

When the user is reviewing candidates live, show reconstructions and migrations at their selection points. Otherwise record the reason for each selection in the corresponding review. Package approval follows the separate review rules in `app-icon-gen`.

## Report the outcome

- Missing a required generation or packaging capability at the outset gives `dependency_blocked`. Identify the missing capability and preserve usable analysis.
- If the capabilities are available but the selected migration still needs package verification or acceptance, report `needs_package_verification` and the next check.
- A finished template needs an accepted reconstruction, at least three successful transfers, passing lint and one Apple migration with `status: "ok"`, `outcome.route_status: "complete_candidate"` and `outcome.review_required: false`. Generic source files alone cannot satisfy this check.

Give the delivery, template and origin paths, the reconstruction and migration images inspected, lint and package results and any remaining limitations.
