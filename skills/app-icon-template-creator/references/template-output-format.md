# Template Output Format

The final template is a Markdown file compatible with the style of `skills/app-icon-gen/examples/semantic-image-prompts/`.

## Required Sections

The candidate template must contain these headings in order:

````markdown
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
````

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
