#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const input = process.argv[2];

if (!input) {
  console.error("Usage: npm --prefix <skill-dir>/scripts run template-lint -- <template.md>");
  process.exit(2);
}

const inputBaseDir = process.env.INIT_CWD || process.cwd();
const filePath = path.isAbsolute(input) ? input : path.resolve(inputBaseDir, input);
let markdown;

try {
  markdown = fs.readFileSync(filePath, "utf8");
} catch (error) {
  console.error(JSON.stringify({ ok: false, file: filePath, failures: [`cannot read file: ${error.message}`] }, null, 2));
  process.exit(2);
}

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
const structuralMarkdown = maskFencedBlocks(markdown);

function maskFencedBlocks(source) {
  return source.replace(/(^|\n)([ \t]*)(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?(?:\n\2\3[ \t]*(?=\r?\n|$)|$))/g, (match) =>
    match.replace(/[^\r\n]/g, " ")
  );
}

if (!/^# [a-z0-9]+(?:-[a-z0-9]+)*\n/m.test(structuralMarkdown)) {
  failures.push("title must be lowercase hyphen-case");
}

let lastHeadingIndex = -1;
for (const heading of requiredHeadings) {
  const escapedHeading = heading.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const headingMatch = structuralMarkdown.match(new RegExp(`^${escapedHeading}[ \\t]*\\r?$`, "m"));
  if (!headingMatch) {
    failures.push(`missing heading: ${heading}`);
    continue;
  }
  const index = headingMatch.index;
  if (index < lastHeadingIndex) {
    failures.push(`heading out of order: ${heading}`);
  }
  lastHeadingIndex = index;
}

if (!structuralMarkdown.includes("Expected source-layer mapping:")) {
  failures.push("missing Expected source-layer mapping section");
} else if (!/Expected source-layer mapping:\s*\n\s*\n?(?:- .+ -> .+\n?)+/m.test(structuralMarkdown)) {
  failures.push("Expected source-layer mapping must include one or more '- layer -> target' entries");
}

const styleMatch = markdown.match(/## Style Family Template[\s\S]*?```text\n([\s\S]*?)\n```/);
if (!styleMatch) {
  failures.push("missing text fence in Style Family Template");
} else if (!styleMatch[1].includes("{app_name}")) {
  failures.push("Style Family Template text fence must include {app_name}");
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

const unresolvedMarkers = ["TB" + "D", "TO" + "DO", "fill\\s+in\\s+later"];
const unresolvedPattern = new RegExp(`\\b(?:${unresolvedMarkers.join("|")})\\b`, "i");
if (unresolvedPattern.test(markdown)) {
  failures.push("template contains unresolved marker language");
}

if (failures.length > 0) {
  console.error(JSON.stringify({ ok: false, file: filePath, failures }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({ ok: true, file: filePath }, null, 2));
