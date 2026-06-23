#!/usr/bin/env node
import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { Resvg } from "@resvg/resvg-js";
import {
  PNG_FALLBACK_CATEGORIES,
  PNG_FALLBACK_ROUTES,
  backgroundImportRole,
  hasExplicitFill,
  hasFullCanvasRoundedRect,
  isBackgroundLikeLayerName,
  isComplexBackgroundImport,
  isVaguePngFallbackReason,
  previewOnlyBackgroundConsistency,
  validateFill,
} from "./lib/icon_contract.mjs";

const DEFAULT_CANVAS = 1024;
const DEFAULT_RADIUS = 224;
const execFileAsync = promisify(execFile);
const APPLE_EXPORT_SIZE = 1024;
const APPLE_EXPORT_SCALE = 1;
const APPLE_EXPORT_PLATFORMS = ["iOS", "macOS", "watchOS"];
const APPLE_EXPORT_RENDITIONS = [
  { name: "Default" },
  { name: "Dark" },
  { name: "TintedLight", tintColor: "0.25", tintStrength: "0.75" },
  { name: "TintedDark", tintColor: "0.25", tintStrength: "0.75" },
  { name: "ClearLight" },
  { name: "ClearDark" },
];
const SEMANTIC_REVIEW_STATUSES = new Set([
  "exact-enough",
  "visually-close",
  "needs-source-vector",
  "png-fallback-recommended",
  "redesign-needed",
  "accepted-approximation",
]);
const SEMANTIC_REVIEW_ROUTES = new Set([
  "semantic-svg",
  "semantic-svg-approximation",
  "png-fallback",
  "png-fallback-recommended",
  "needs-source-vector",
  "style-only-approximation",
  "redesign-needed",
  "accepted-approximation",
]);
function usage() {
  console.error("Usage: node scripts/author_icon.mjs --spec SPEC_JSON --out OUT");
}

function parseArgs(argv) {
  const parsed = { layout: "delivery" };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = argv[i + 1];
    if (arg === "--spec") {
      parsed.spec = next;
      i += 1;
    } else if (arg === "--out") {
      parsed.out = next;
      i += 1;
    } else if (arg === "--layout") {
      parsed.layout = next;
      i += 1;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  if (!parsed.spec || !parsed.out) {
    throw new Error("--spec and --out are required");
  }
  if (parsed.layout === "classic") {
    parsed.layout = "package";
  }
  if (!["package", "delivery"].includes(parsed.layout)) {
    throw new Error("--layout must be package or delivery");
  }
  return parsed;
}

function assertSafeOutDir(outDir) {
  const normalized = resolve(outDir);
  const forbidden = [resolve("/"), resolve(process.cwd())];
  if (process.env.HOME) {
    forbidden.push(resolve(process.env.HOME));
  }
  if (forbidden.includes(normalized)) {
    throw new Error(`refusing to replace unsafe output directory: ${normalized}`);
  }
  if (normalized.split("/").filter(Boolean).length < 3) {
    throw new Error(`refusing to replace shallow output directory: ${normalized}`);
  }
}

function normalizeRelativePath(relPath) {
  return relPath.split(/[\\/]+/).filter(Boolean).join("/");
}

function preserveRelationship(relPath, preserveRelPaths) {
  const normalized = normalizeRelativePath(relPath);
  for (const preserveRelPath of preserveRelPaths) {
    if (normalized === preserveRelPath) {
      return "self";
    }
    if (normalized.startsWith(`${preserveRelPath}/`)) {
      return "child";
    }
    if (preserveRelPath.startsWith(`${normalized}/`)) {
      return "ancestor";
    }
  }
  return "none";
}

async function removeGeneratedChildren(outDir, preserveRelPaths, relPath = "") {
  const dir = relPath ? resolve(outDir, relPath) : outDir;
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const childRelPath = relPath ? join(relPath, entry.name) : entry.name;
    const relationship = preserveRelationship(childRelPath, preserveRelPaths);
    if (relationship === "self" || relationship === "child") {
      continue;
    }
    if (relationship === "ancestor" && entry.isDirectory()) {
      await removeGeneratedChildren(outDir, preserveRelPaths, childRelPath);
      continue;
    }
    await rm(resolve(outDir, childRelPath), { force: true, recursive: true });
  }
}

async function clearOutputDir(outDir, preserveRelPaths) {
  if (preserveRelPaths.length === 0) {
    await rm(outDir, { force: true, recursive: true });
    return;
  }
  await removeGeneratedChildren(outDir, preserveRelPaths.map(normalizeRelativePath));
}

async function prepareOutputDir(outDir, { preserveRelPaths = [] } = {}) {
  assertSafeOutDir(outDir);
  try {
    await clearOutputDir(outDir, preserveRelPaths.map(normalizeRelativePath));
  } catch (error) {
    if (error?.code !== "ENOENT") {
      throw error;
    }
  }
}

function upperCamel(value) {
  return String(value)
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => `${part[0].toUpperCase()}${part.slice(1)}`)
    .join("") || "AppIcon";
}

function safeName(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "layer";
}

function svgDocument(content, defs = "", canvas = DEFAULT_CANVAS) {
  return `<svg width="${canvas}" height="${canvas}" viewBox="0 0 ${canvas} ${canvas}" fill="none" xmlns="http://www.w3.org/2000/svg">
${defs ? `<defs>${defs}</defs>` : ""}
${content}
</svg>
`;
}

function renderOptions(spec, { background = "transparent", width = DEFAULT_CANVAS } = {}) {
  return {
    background,
    fitTo: { mode: "width", value: width },
    font: {
      fontFiles: spec.fontFiles,
      loadSystemFonts: true,
      defaultFontFamily: spec.defaultFontFamily,
    },
  };
}

function escapeAttr(value) {
  return String(value).replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

function readSvgParts(layer, canvas, baseDir) {
  const pngSource = layer.png ?? layer.source_png;
  if (pngSource != null) {
    if (layer.svg != null) {
      throw new Error(`layer ${layer.name ?? "(unnamed)"} cannot define both svg and png`);
    }
    const imagePath = resolve(baseDir, String(pngSource));
    return {
      content: `<image href="${escapeAttr(imagePath)}" width="${canvas}" height="${canvas}"/>`,
      defs: "",
      pngSource: true,
    };
  }
  if (typeof layer.svg === "string") {
    return { content: layer.svg, defs: layer.defs ?? "", pngSource: false };
  }
  if (layer.svg && typeof layer.svg === "object" && typeof layer.svg.content === "string") {
    return { content: layer.svg.content, defs: layer.svg.defs ?? layer.defs ?? "", pngSource: false };
  }
  throw new Error(`layer ${layer.name ?? "(unnamed)"} must define svg as a string, svg as { content, defs }, or png as a source image path`);
}

function validateComposerSvg(layerName, svg, canvas) {
  const banned = [
    [/<text\b/i, "<text>"],
    [/<image\b/i, "<image>"],
    [/<filter\b/i, "<filter>"],
    [/\sfilter\s*=/i, "filter attribute"],
    [/<clipPath\b/i, "<clipPath>"],
    [/\sclip-path\s*=/i, "clip-path attribute"],
    [/<mask\b/i, "<mask>"],
    [/\smask\s*=/i, "mask attribute"],
    [/<foreignObject\b/i, "<foreignObject>"],
    [/<script\b/i, "<script>"],
    [/\s(?:xlink:)?href\s*=\s*["'](?:https?:|file:|data:|[^#])/i, "external href"],
  ];
  const hit = banned.find(([pattern]) => pattern.test(svg));
  if (hit) {
    throw new Error(`layer ${layerName} cannot import as Icon Composer SVG because it contains ${hit[1]}; use composer.format "png"`);
  }
  if (hasFullCanvasRoundedRect(svg, canvas)) {
    throw new Error(`layer ${layerName} cannot import a full-canvas rounded mask as Icon Composer SVG; keep masks only in local preview or use PNG`);
  }
}

function collectIds(svg) {
  return [...svg.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]);
}

function normalizePngFallbackEvidence(rawEvidence, layerName) {
  if (rawEvidence == null) {
    return null;
  }
  if (typeof rawEvidence !== "object" || Array.isArray(rawEvidence)) {
    throw new Error(`layer ${layerName} png_fallback_evidence must be an object`);
  }
  const category = String(rawEvidence.category ?? "").trim();
  const svgRoute = String(rawEvidence.svg_route ?? rawEvidence.svgRoute ?? "").trim();
  const evidence = String(rawEvidence.evidence ?? "").trim();
  const cleanlinessCheck = String(rawEvidence.cleanliness_check ?? rawEvidence.cleanlinessCheck ?? "").trim();
  if (!PNG_FALLBACK_CATEGORIES.has(category)) {
    throw new Error(`layer ${layerName} png_fallback_evidence.category must be one of: ${[...PNG_FALLBACK_CATEGORIES].join(", ")}`);
  }
  if (!PNG_FALLBACK_ROUTES.has(svgRoute)) {
    throw new Error(`layer ${layerName} png_fallback_evidence.svg_route must be one of: ${[...PNG_FALLBACK_ROUTES].join(", ")}`);
  }
  if (evidence.length < 16) {
    throw new Error(`layer ${layerName} png_fallback_evidence.evidence must describe the concrete per-layer reason`);
  }
  if (cleanlinessCheck.length < 16) {
    throw new Error(`layer ${layerName} png_fallback_evidence.cleanliness_check must describe isolated PNG inspection`);
  }
  return {
    category,
    svg_route: svgRoute,
    evidence,
    cleanliness_check: cleanlinessCheck,
  };
}

function normalizeSemanticReview(rawReview) {
  if (rawReview == null) {
    return null;
  }
  if (typeof rawReview !== "object" || Array.isArray(rawReview)) {
    throw new Error("spec.semantic_review must be an object when provided");
  }
  const status = String(rawReview.status ?? "");
  if (!SEMANTIC_REVIEW_STATUSES.has(status)) {
    throw new Error(`spec.semantic_review.status must be one of: ${[...SEMANTIC_REVIEW_STATUSES].join(", ")}`);
  }
  const basis = rawReview.basis ? String(rawReview.basis).trim() : "";
  if (status !== "exact-enough" && !basis) {
    throw new Error("spec.semantic_review.basis is required when status is not exact-enough");
  }
  const route = rawReview.route ? String(rawReview.route).trim() : status === "exact-enough" ? "semantic-svg" : "";
  if (!route) {
    throw new Error("spec.semantic_review.route is required when semantic_review is provided");
  }
  if (!SEMANTIC_REVIEW_ROUTES.has(route)) {
    throw new Error(`spec.semantic_review.route must be one of: ${[...SEMANTIC_REVIEW_ROUTES].join(", ")}`);
  }
  return {
    status,
    identity_risk: rawReview.identity_risk ? String(rawReview.identity_risk) : "not-recorded",
    basis,
    route,
    notes: rawReview.notes ? String(rawReview.notes) : "",
  };
}

function nonEmptyStringList(value, path) {
  if (!Array.isArray(value) || value.length === 0 || value.some((item) => typeof item !== "string" || item.trim() === "")) {
    throw new Error(`${path} must be a non-empty array of strings`);
  }
  return value.map((item) => item.trim());
}

const ALLOWED_SOURCE_VECTOR_PROVENANCE = new Set([
  "user-provided",
  "project-local",
  "generated-in-task",
  "official-user-approved",
]);

function optionalString(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeSourceAnalysis(rawAnalysis, layers, semanticReview) {
  const needsAnalysis =
    semanticReview &&
    (semanticReview.status !== "exact-enough" || semanticReview.identity_risk === "medium" || semanticReview.identity_risk === "high");
  if (rawAnalysis == null) {
    if (needsAnalysis) {
      throw new Error("spec.source_analysis is required for identity-sensitive or approximate semantic review");
    }
    return null;
  }
  if (typeof rawAnalysis !== "object" || Array.isArray(rawAnalysis)) {
    throw new Error("spec.source_analysis must be an object when provided");
  }
  const components = rawAnalysis.components;
  if (!Array.isArray(components) || components.length === 0) {
    throw new Error("spec.source_analysis.components must be a non-empty array");
  }
  const normalizedComponents = components.map((component, index) => {
    if (!component || typeof component !== "object" || Array.isArray(component)) {
      throw new Error(`spec.source_analysis.components[${index}] must be an object`);
    }
    const id = component.id ? String(component.id).trim() : "";
    const layer = component.layer ? String(component.layer).trim() : "";
    const format = component.format ? String(component.format).trim() : "";
    if (!id || !layer || !["svg", "png", "mixed", "not-imported"].includes(format)) {
      throw new Error(`spec.source_analysis.components[${index}] must include id, layer, and format`);
    }
    const normalized = {
      id,
      layer,
      format,
      spec_constraints: Array.isArray(component.spec_constraints)
        ? component.spec_constraints.map((item) => String(item).trim()).filter(Boolean)
        : [],
    };
    const sourceVector = optionalString(component.source_vector);
    if (sourceVector) {
      const sourceProvenance = optionalString(component.source_provenance);
      const alignmentBasis = optionalString(component.alignment_basis);
      if (!sourceProvenance || !ALLOWED_SOURCE_VECTOR_PROVENANCE.has(sourceProvenance)) {
        throw new Error(
          `spec.source_analysis.components[${index}].source_provenance must be one of ${[...ALLOWED_SOURCE_VECTOR_PROVENANCE].join(", ")} when source_vector is used`,
        );
      }
      if (/^https?:\/\//i.test(sourceVector) && sourceProvenance !== "official-user-approved") {
        throw new Error(`spec.source_analysis.components[${index}].source_vector uses a web URL; only official-user-approved web vectors are allowed`);
      }
      if (!alignmentBasis) {
        throw new Error(`spec.source_analysis.components[${index}].alignment_basis is required when source_vector is used`);
      }
      normalized.source_vector = sourceVector;
      normalized.source_provenance = sourceProvenance;
      normalized.alignment_basis = alignmentBasis;
    }
    return normalized;
  });
  const componentLayers = new Set(normalizedComponents.map((component) => component.layer));
  for (const layer of layers.filter((item) => item.includeInComposer)) {
    if (!componentLayers.has(layer.name)) {
      throw new Error(`spec.source_analysis.components must include included layer "${layer.name}"`);
    }
  }
  return {
    fidelity_target: rawAnalysis.fidelity_target ? String(rawAnalysis.fidelity_target).trim() : "not-recorded",
    identity_risk: rawAnalysis.identity_risk ? String(rawAnalysis.identity_risk).trim() : semanticReview?.identity_risk ?? "not-recorded",
    route: rawAnalysis.route ? String(rawAnalysis.route).trim() : semanticReview?.route ?? "not-recorded",
    must_preserve: nonEmptyStringList(rawAnalysis.must_preserve, "spec.source_analysis.must_preserve"),
    must_not_add: nonEmptyStringList(rawAnalysis.must_not_add, "spec.source_analysis.must_not_add"),
    components: normalizedComponents,
    acceptance_checks: nonEmptyStringList(rawAnalysis.acceptance_checks, "spec.source_analysis.acceptance_checks"),
  };
}

function normalizeAcceptance(rawAcceptance) {
  if (rawAcceptance == null) {
    return null;
  }
  if (typeof rawAcceptance !== "object" || Array.isArray(rawAcceptance)) {
    throw new Error("spec.acceptance must be an object when provided");
  }
  const acceptedBy = rawAcceptance.accepted_by ? String(rawAcceptance.accepted_by).trim() : "";
  if (!["user", "human", "independent_visual_review"].includes(acceptedBy)) {
    throw new Error('spec.acceptance.accepted_by must be "user", "human", or "independent_visual_review"');
  }
  const evidence = rawAcceptance.evidence ? String(rawAcceptance.evidence).trim() : "";
  const scope = rawAcceptance.scope ? String(rawAcceptance.scope).trim() : "";
  if (!evidence || !scope) {
    throw new Error("spec.acceptance.evidence and spec.acceptance.scope are required");
  }
  return {
    accepted_by: acceptedBy,
    evidence,
    scope,
  };
}

function requirePlainObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object`);
  }
}

function normalizeOptionalBoolean(value, label) {
  if (value == null) {
    return undefined;
  }
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be a boolean`);
  }
  return value;
}

function normalizeSpecializations(value, label, validateValue) {
  if (value == null) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array`);
  }
  return value.map((item, index) => {
    const itemLabel = `${label}[${index}]`;
    requirePlainObject(item, itemLabel);
    const appearance = String(item.appearance ?? "").trim();
    if (!appearance) {
      throw new Error(`${itemLabel}.appearance must be a non-empty string`);
    }
    if (!Object.prototype.hasOwnProperty.call(item, "value")) {
      throw new Error(`${itemLabel}.value is required`);
    }
    validateValue(item.value, `${itemLabel}.value`);
    return {
      appearance,
      value: item.value,
    };
  });
}

function validateBlendModeSpecializationValue(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${label} must be a non-empty string`);
  }
}

function validateFillSpecializationValue(value, label) {
  if (typeof value === "string") {
    if (!value.trim()) {
      throw new Error(`${label} must be a non-empty string or a fill object`);
    }
    return;
  }
  try {
    validateFill(value);
  } catch (error) {
    throw new Error(`${label} is invalid: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function validateGlassSpecializationValue(value, label) {
  if (typeof value !== "boolean") {
    throw new Error(`${label} must be a boolean`);
  }
}

function normalizeLayerComposer(rawComposer, layerName) {
  const composer = rawComposer ?? {};
  requirePlainObject(composer, `layer ${layerName} composer`);
  const normalized = {
    ...composer,
    hidden: normalizeOptionalBoolean(composer.hidden, `layer ${layerName} composer.hidden`),
    "blend-mode-specializations": normalizeSpecializations(
      composer["blend-mode-specializations"],
      `layer ${layerName} composer.blend-mode-specializations`,
      validateBlendModeSpecializationValue,
    ),
    "fill-specializations": normalizeSpecializations(
      composer["fill-specializations"],
      `layer ${layerName} composer.fill-specializations`,
      validateFillSpecializationValue,
    ),
    "glass-specializations": normalizeSpecializations(
      composer["glass-specializations"],
      `layer ${layerName} composer.glass-specializations`,
      validateGlassSpecializationValue,
    ),
  };
  for (const key of ["hidden", "blend-mode-specializations", "fill-specializations", "glass-specializations"]) {
    if (normalized[key] == null) {
      delete normalized[key];
    }
  }
  return normalized;
}

function normalizeComposer(rawComposer) {
  const composer = rawComposer ?? {};
  requirePlainObject(composer, "spec.composer");
  const group = composer.group ?? {};
  requirePlainObject(group, "spec.composer.group");
  return {
    ...composer,
    group: {
      ...group,
      hidden: normalizeOptionalBoolean(group.hidden, "spec.composer.group.hidden"),
    },
  };
}

function normalizeLayer(rawLayer, index, canvas, baseDir) {
  if (!rawLayer || typeof rawLayer !== "object") {
    throw new Error(`layers[${index}] must be an object`);
  }
  if (!rawLayer.name) {
    throw new Error(`layers[${index}] is missing name`);
  }
  const svgParts = readSvgParts(rawLayer, canvas, baseDir);
  const composer = normalizeLayerComposer(rawLayer.composer, rawLayer.name);
  const includeInComposer = composer.include !== false;
  const format = composer.format ?? "svg";
  const hasExplicitGlass = Object.prototype.hasOwnProperty.call(composer, "glass");
  if (!["svg", "png"].includes(format)) {
    throw new Error(`layer ${rawLayer.name} composer.format must be "svg" or "png"`);
  }
  const sourceSvg = svgDocument(svgParts.content, svgParts.defs, canvas);
  const containsText = /<text\b/.test(sourceSvg);
  const containsImage = /<image\b/.test(sourceSvg);
  const sourceLayerFormat = svgParts.pngSource || (format === "png" && containsImage) ? "png" : "svg";
  const pngFallbackEvidence = normalizePngFallbackEvidence(
    rawLayer.png_fallback_evidence ?? composer.png_fallback_evidence ?? composer.fallback_evidence,
    rawLayer.name,
  );
  if (svgParts.pngSource && includeInComposer && format !== "png") {
    throw new Error(`layer ${rawLayer.name} defines png source and must import as composer.format "png"`);
  }
  if (includeInComposer && format === "svg") {
    validateComposerSvg(rawLayer.name, sourceSvg, canvas);
  }
  if (includeInComposer && format === "png" && containsText) {
    if (!rawLayer.text_rendering?.font_family || !rawLayer.text_rendering?.render_method) {
      throw new Error(`layer ${rawLayer.name} contains SVG text and imports as PNG; text_rendering.font_family and text_rendering.render_method are required`);
    }
  }
  if (includeInComposer && format === "png" && !containsText && !isBackgroundLikeLayerName(rawLayer.name)) {
    if (!pngFallbackEvidence) {
      throw new Error(`layer ${rawLayer.name} imports as PNG and must include png_fallback_evidence for non-text foreground layers`);
    }
    if (isVaguePngFallbackReason(composer.reason)) {
      throw new Error(`layer ${rawLayer.name} PNG fallback reason is too generic; record a concrete per-layer reason`);
    }
  }
  return {
    name: String(rawLayer.name),
    fileStem: safeName(rawLayer.name),
    sourceSvg,
    content: svgParts.content,
    defs: svgParts.defs,
    containsImage,
    containsText,
    sourceLayerFormat,
    includeInComposer,
    composer: {
      format,
      reason: composer.reason ?? (format === "png" ? "PNG import preserves visual fidelity for this layer" : "simple editable vector layer"),
      position: composer.position ?? { scale: 1, "translation-in-points": [0, 0] },
      glass: Boolean(composer.glass),
      glassExplicit: hasExplicitGlass || format === "png",
      fill: composer.fill,
      "blend-mode": composer["blend-mode"] ?? composer.blend_mode,
      ...(composer.hidden != null ? { hidden: composer.hidden } : {}),
      ...(composer["blend-mode-specializations"] != null ? { "blend-mode-specializations": composer["blend-mode-specializations"] } : {}),
      ...(composer["fill-specializations"] != null ? { "fill-specializations": composer["fill-specializations"] } : {}),
      ...(composer["glass-specializations"] != null ? { "glass-specializations": composer["glass-specializations"] } : {}),
      ...(backgroundImportRole(rawLayer) ? { background_role: backgroundImportRole(rawLayer) } : {}),
    },
    pngFallbackEvidence,
    textHandling: rawLayer.text_handling ?? (containsText ? "source SVG text rendered to transparent PNG for font fidelity; no imported SVG text" : "not text"),
    textRendering: rawLayer.text_rendering,
  };
}

function normalizeSpec(rawSpec, { baseDir = process.cwd() } = {}) {
  if (!rawSpec || typeof rawSpec !== "object") {
    throw new Error("spec must be a JSON object");
  }
  const name = upperCamel(rawSpec.name);
  const canvas = Number(rawSpec.canvas ?? DEFAULT_CANVAS);
  const radius = Number(rawSpec.radius ?? DEFAULT_RADIUS);
  if (!Number.isFinite(canvas) || canvas <= 0) {
    throw new Error("spec.canvas must be a positive number");
  }
  if (!Array.isArray(rawSpec.layers) || rawSpec.layers.length === 0) {
    throw new Error("spec.layers must contain at least one layer");
  }
  validateFill(rawSpec.fill ?? "automatic");
  const fontFiles = Array.isArray(rawSpec.font_files) ? rawSpec.font_files.map((item) => resolve(baseDir, String(item))) : [];
  const defaultFontFamily = rawSpec.default_font_family ? String(rawSpec.default_font_family) : "sans-serif";
  const composer = normalizeComposer(rawSpec.composer);
  const layers = rawSpec.layers.map((layer, index) => normalizeLayer(layer, index, canvas, baseDir));
  const semanticReview = normalizeSemanticReview(rawSpec.semantic_review);
  const sourceAnalysis = normalizeSourceAnalysis(rawSpec.source_analysis, layers, semanticReview);
  const acceptance = normalizeAcceptance(rawSpec.acceptance);
  const layerNames = new Set();
  const fileStems = new Set();
  const ids = new Map();
  for (const layer of layers) {
    if (layerNames.has(layer.name)) {
      throw new Error(`duplicate layer name: ${layer.name}`);
    }
    if (fileStems.has(layer.fileStem)) {
      throw new Error(`duplicate layer filename stem: ${layer.fileStem}`);
    }
    layerNames.add(layer.name);
    fileStems.add(layer.fileStem);
    for (const id of collectIds(layer.sourceSvg)) {
      if (ids.has(id)) {
        throw new Error(`duplicate SVG id "${id}" in layers "${ids.get(id)}" and "${layer.name}"`);
      }
      ids.set(id, layer.name);
    }
  }
  const warnings = [];
  if (layers.length < 2 || layers.length > 5) {
    warnings.push("recommended layer count is 2-5 semantic layers; verify the package is still editable and readable");
  }
  const includedLayers = layers.filter((layer) => layer.includeInComposer);
  const includedBackgrounds = includedLayers.filter((layer) => isBackgroundLikeLayerName(layer.name));
  const duplicatedBackgrounds = includedBackgrounds.filter((layer) => hasExplicitFill(rawSpec.fill ?? "automatic") && !isComplexBackgroundImport(layer));
  if (duplicatedBackgrounds.length > 0) {
    throw new Error(
      `background-like layers (${duplicatedBackgrounds.map((layer) => layer.name).join(", ")}) cannot be included in Icon Composer Assets when spec.fill is explicit unless composer.background_role is "complex"; keep simple backgrounds in icon.json fill and import only deliberate complex backgrounds`,
    );
  }
  for (const layer of layers.filter((item) => !item.includeInComposer && isBackgroundLikeLayerName(item.name))) {
    const consistency = previewOnlyBackgroundConsistency(layer.sourceSvg, canvas);
    if (!consistency.ok) {
      throw new Error(
        `preview-only background layer "${layer.name}" is not representable by icon.json.fill: ${consistency.reason}. Remove localized material from the local preview or import it as a deliberate complex background layer.`,
      );
    }
    if (hasFullCanvasRoundedRect(layer.sourceSvg, canvas)) {
      throw new Error(
        `preview-only background layer "${layer.name}" contains a full-canvas rounded mask. Keep platform rounded masks in *.preview.* only; use a square fill/background layer so *.app.* outputs stay unrounded.`,
      );
    }
  }
  for (const backgroundLayer of includedBackgrounds) {
    if (includedLayers.indexOf(backgroundLayer) !== 0) {
      throw new Error(`background-like included layer "${backgroundLayer.name}" must be the first included Icon Composer layer in bottom-to-top order`);
    }
  }
  return {
    name,
    canvas,
    radius,
    fontFiles,
    defaultFontFamily,
    sourceReference: rawSpec.source_reference ?? rawSpec.sourceReference ?? "",
    brief: rawSpec.brief ?? "",
    fill: rawSpec.fill ?? "automatic",
    composer,
    semanticReview,
    sourceAnalysis,
    acceptance,
    layers,
    warnings,
  };
}

function numberedFileName(index, name, extension) {
  return `${String(index + 1).padStart(2, "0")}-${name}.${extension}`;
}

function sourceLayerPath(spec, layer) {
  return `layers/${numberedFileName(spec.layers.indexOf(layer), layer.fileStem, layer.sourceLayerFormat)}`;
}

function composerDecisions(spec) {
  return spec.layers
    .filter((layer) => layer.includeInComposer)
    .map((layer, index) => ({
      layer,
      index,
      assetName: numberedFileName(index, layer.fileStem, layer.composer.format),
      sourceLayer: sourceLayerPath(spec, layer),
    }));
}

function iconComposerJsonDecisions(decisions) {
  return [...decisions].reverse();
}

function composeIconSvg(spec, { portable = false, roundedMask = true } = {}) {
  const clipId = `${safeName(spec.name)}-clip`;
  const layerDefs = spec.layers
    .filter((layer) => !portable || layer.sourceLayerFormat === "svg")
    .map((layer) => layer.defs)
    .filter(Boolean)
    .join("");
  const defs = `${layerDefs}${
    roundedMask ? `<clipPath id="${clipId}"><rect width="${spec.canvas}" height="${spec.canvas}" rx="${spec.radius}"/></clipPath>` : ""
  }`;
  const content = spec.layers
    .map((layer) => {
      if (portable && layer.sourceLayerFormat === "png") {
        return `<image href="${sourceLayerPath(spec, layer)}" width="${spec.canvas}" height="${spec.canvas}"/>`;
      }
      return layer.content;
    })
    .join("\n");
  return svgDocument(roundedMask ? `<g clip-path="url(#${clipId})">${content}</g>` : content, defs, spec.canvas);
}

function previewSvg(spec, { portable = false } = {}) {
  return composeIconSvg(spec, { portable, roundedMask: true });
}

function appCanvasSvg(spec, { portable = false } = {}) {
  return composeIconSvg(spec, { portable, roundedMask: false });
}

function outputNames(spec, { layout = "package", deliveryStem = null } = {}) {
  if (layout === "delivery") {
    const stem = deliveryStem ?? safeName(spec.name);
    return {
      previewSvg: `${stem}.preview.svg`,
      previewPng: `${stem}.preview.png`,
      appSvg: `${stem}.svg`,
      appPng: `${stem}.png`,
    };
  }
  return {
    previewSvg: `${spec.name}.preview.svg`,
    previewPng: `${spec.name}.preview.png`,
    appSvg: `${spec.name}.app.svg`,
    appPng: `${spec.name}.app.png`,
  };
}

function outputLayout(outDir, args) {
  if (args.layout === "delivery") {
    const deliveryStem = safeName(basename(outDir));
    return {
      layout: "delivery",
      deliveryStem,
      readmePath: resolve(outDir, "tmp", "README.md"),
      reportsDir: resolve(outDir, "tmp", "reports"),
      styleReportPath: resolve(outDir, "tmp", "reports", "style-report.json"),
      workSpecPath: resolve(outDir, "tmp", "work", "spec.json"),
      workSpecRelative: "tmp/work/spec.json",
      preserveRelPaths: ["tmp/work", `${deliveryStem}.origin.png`, `${deliveryStem}.origin.svg`],
    };
  }
  return {
    layout: "package",
    deliveryStem: null,
    readmePath: resolve(outDir, "README.md"),
    reportsDir: outDir,
    styleReportPath: resolve(outDir, "style-report.json"),
    workSpecPath: null,
    workSpecRelative: null,
    preserveRelPaths: [],
  };
}

function relPath(...parts) {
  return parts.join("/");
}

async function executableExists(path) {
  try {
    await access(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function iconComposerIctoolCandidates() {
  const candidates = [];
  const override = process.env.APP_ICON_GEN_ICON_COMPOSER_ICTOOL || process.env.ICON_COMPOSER_ICTOOL;
  if (override) {
    candidates.push(resolve(override));
  }
  const applicationsDir = "/Applications";
  try {
    const entries = await readdir(applicationsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || !entry.name.endsWith(".app")) {
        continue;
      }
      const appPath = resolve(applicationsDir, entry.name);
      if (entry.name.startsWith("Icon Composer")) {
        candidates.push(resolve(appPath, "Contents", "Executables", "ictool"));
      }
      if (entry.name.startsWith("Xcode")) {
        candidates.push(resolve(appPath, "Contents", "Applications", "Icon Composer.app", "Contents", "Executables", "ictool"));
      }
    }
  } catch {
    // Missing or unreadable /Applications just means there is no automatic Apple export path.
  }
  return [...new Set(candidates)];
}

async function findIconComposerIctool() {
  if (/^(1|true|yes)$/i.test(process.env.APP_ICON_GEN_SKIP_APPLE_EXPORTS ?? "")) {
    return { path: null, reason: "disabled-by-environment" };
  }
  if (process.platform !== "darwin") {
    return { path: null, reason: "not-macos" };
  }
  for (const candidate of await iconComposerIctoolCandidates()) {
    if (await executableExists(candidate)) {
      return { path: candidate, reason: "found" };
    }
  }
  return { path: null, reason: "icon-composer-ictool-not-found" };
}

async function writeAppleExports(outDir, bundleDir) {
  const tool = await findIconComposerIctool();
  const base = {
    width: APPLE_EXPORT_SIZE,
    height: APPLE_EXPORT_SIZE,
    scale: APPLE_EXPORT_SCALE,
    platforms: APPLE_EXPORT_PLATFORMS,
    renditions: APPLE_EXPORT_RENDITIONS.map((rendition) => rendition.name),
    files: [],
  };
  if (!tool.path) {
    return {
      status: "skipped",
      reason: tool.reason,
      ...base,
    };
  }

  const appleDir = resolve(outDir, "apple");
  const files = [];
  for (const platform of APPLE_EXPORT_PLATFORMS) {
    const platformDir = resolve(appleDir, platform);
    await mkdir(platformDir, { recursive: true });
    for (const rendition of APPLE_EXPORT_RENDITIONS) {
      const outputPath = resolve(platformDir, `${rendition.name}.png`);
      const args = [
        bundleDir,
        "--export-image",
        "--output-file",
        outputPath,
        "--platform",
        platform,
        "--rendition",
        rendition.name,
        "--width",
        String(APPLE_EXPORT_SIZE),
        "--height",
        String(APPLE_EXPORT_SIZE),
        "--scale",
        String(APPLE_EXPORT_SCALE),
      ];
      if (rendition.tintColor != null) {
        args.push("--tint-color", rendition.tintColor, "--tint-strength", rendition.tintStrength);
      }
      await execFileAsync(tool.path, args, { maxBuffer: 1024 * 1024 });
      files.push(relPath("apple", platform, `${rendition.name}.png`));
    }
  }

  return {
    status: "generated",
    tool: tool.path,
    ...base,
    files,
  };
}

async function writeCompositeOutputs(outDir, spec, layout) {
  const names = outputNames(spec, layout);
  const renderPreviewSvg = previewSvg(spec);
  const portablePreviewSvg = previewSvg(spec, { portable: true });
  const renderAppSvg = appCanvasSvg(spec);
  const portableAppSvg = appCanvasSvg(spec, { portable: true });
  const previewPng = new Resvg(renderPreviewSvg, renderOptions(spec, { width: spec.canvas })).render().asPng();
  const appPng = new Resvg(renderAppSvg, renderOptions(spec, { width: spec.canvas })).render().asPng();

  await writeFile(resolve(outDir, names.previewSvg), portablePreviewSvg, "utf8");
  await writeFile(resolve(outDir, names.previewPng), previewPng);
  await writeFile(resolve(outDir, names.appSvg), portableAppSvg, "utf8");
  await writeFile(resolve(outDir, names.appPng), appPng);

  return names;
}

function iconJson(spec, decisions) {
  const group = spec.composer.group ?? {};
  const jsonDecisions = iconComposerJsonDecisions(decisions);
  const hasPngLayer = jsonDecisions.some((decision) => decision.layer.composer.format === "png");
  const groupTranslucency = group.translucency ?? (hasPngLayer ? { enabled: false, value: 0 } : undefined);
  const icon = {
    "color-space-for-untagged-svg-colors": spec.composer.color_space ?? "display-p3",
    fill: spec.fill,
    groups: [
      {
        "blend-mode": group["blend-mode"] ?? group.blend_mode ?? "normal",
        ...(group["blur-material"] != null ? { "blur-material": group["blur-material"] } : {}),
        hidden: group.hidden ?? false,
        layers: jsonDecisions.map((decision) => {
          const entry = {
            "image-name": decision.assetName,
            name: decision.layer.name,
            position: decision.layer.composer.position,
          };
          if (decision.layer.composer.hidden != null) {
            entry.hidden = decision.layer.composer.hidden;
          }
          if (decision.layer.composer["blend-mode"] != null) {
            entry["blend-mode"] = decision.layer.composer["blend-mode"];
          }
          if (decision.layer.composer["blend-mode-specializations"] != null) {
            entry["blend-mode-specializations"] = decision.layer.composer["blend-mode-specializations"];
          }
          if (decision.layer.composer.fill != null) {
            entry.fill = decision.layer.composer.fill;
          }
          if (decision.layer.composer["fill-specializations"] != null) {
            entry["fill-specializations"] = decision.layer.composer["fill-specializations"];
          }
          if (decision.layer.composer.glassExplicit) {
            entry.glass = Boolean(decision.layer.composer.glass);
          }
          if (decision.layer.composer["glass-specializations"] != null) {
            entry["glass-specializations"] = decision.layer.composer["glass-specializations"];
          }
          return entry;
        }),
        lighting: group.lighting ?? "individual",
        name: safeName(spec.name),
        position: group.position ?? { scale: 1, "translation-in-points": [0, 0] },
        ...(group.refractivity != null ? { refractivity: group.refractivity } : {}),
        ...(group.shadow != null ? { shadow: group.shadow } : {}),
        ...(groupTranslucency != null ? { translucency: groupTranslucency } : {}),
        ...(group["translucency-specializations"] != null ? { "translucency-specializations": group["translucency-specializations"] } : {}),
      },
    ],
    "supported-platforms": spec.composer.supported_platforms ?? { circles: ["watchOS"], squares: "shared" },
  };
  if (Array.isArray(spec.composer.features) && spec.composer.features.length > 0) {
    icon.features = spec.composer.features;
  }
  return {
    ...icon,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const specPath = resolve(args.spec);
  const outDir = resolve(args.out);

  const rawSpec = await readFile(specPath, "utf8");
  const spec = normalizeSpec(JSON.parse(rawSpec), { baseDir: dirname(specPath) });
  const layout = outputLayout(outDir, args);
  const layersDir = resolve(outDir, "layers");
  const bundleDir = resolve(outDir, `${spec.name}.icon`);
  const assetsDir = resolve(bundleDir, "Assets");
  const decisions = composerDecisions(spec);

  await prepareOutputDir(outDir, { preserveRelPaths: layout.preserveRelPaths });
  await mkdir(layersDir, { recursive: true });
  await mkdir(assetsDir, { recursive: true });
  await mkdir(layout.reportsDir, { recursive: true });
  await mkdir(dirname(layout.readmePath), { recursive: true });
  if (layout.workSpecPath) {
    await mkdir(dirname(layout.workSpecPath), { recursive: true });
    await writeFile(layout.workSpecPath, rawSpec.endsWith("\n") ? rawSpec : `${rawSpec}\n`, "utf8");
  }

  for (const [index, layer] of spec.layers.entries()) {
    const layerPath = resolve(layersDir, numberedFileName(index, layer.fileStem, layer.sourceLayerFormat));
    if (layer.sourceLayerFormat === "png") {
      const png = new Resvg(layer.sourceSvg, renderOptions(spec, { width: spec.canvas })).render().asPng();
      await writeFile(layerPath, png);
    } else {
      await writeFile(layerPath, layer.sourceSvg, "utf8");
    }
  }

  for (const decision of decisions) {
    const layer = decision.layer;
    if (layer.composer.format === "png") {
      const png = new Resvg(layer.sourceSvg, renderOptions(spec, { width: spec.canvas })).render().asPng();
      await writeFile(resolve(assetsDir, decision.assetName), png);
    } else {
      await writeFile(resolve(assetsDir, decision.assetName), layer.sourceSvg, "utf8");
    }
  }

  const outputs = await writeCompositeOutputs(outDir, spec, layout);
  const iconComposerJson = iconJson(spec, decisions);
  await writeFile(resolve(bundleDir, "icon.json"), `${JSON.stringify(iconComposerJson, null, 2)}\n`, "utf8");
  const appleExports = await writeAppleExports(outDir, bundleDir);

  const formatSet = new Set(decisions.map((decision) => decision.layer.composer.format));
  const jsonDecisions = iconComposerJsonDecisions(decisions);
  const styleReport = {
    mode: "icon-spec-authoring",
    layout: layout.layout,
    spec: specPath,
    ...(layout.workSpecRelative ? { work_spec: layout.workSpecRelative } : {}),
    name: spec.name,
    source_reference: spec.sourceReference,
    brief: spec.brief,
    renderer: "@resvg/resvg-js",
    preview_svg: outputs.previewSvg,
    preview_png: outputs.previewPng,
    app_svg: outputs.appSvg,
    app_png: outputs.appPng,
    layers: spec.layers.map((layer) => sourceLayerPath(spec, layer)),
    icon_composer_bundle: `${spec.name}.icon`,
    apple_exports: appleExports,
    icon_composer_asset_format: formatSet.size === 1 ? [...formatSet][0] : "mixed",
    icon_composer_assets: decisions.map((decision) => `${spec.name}.icon/Assets/${decision.assetName}`),
    icon_composer_features: iconComposerJson.features,
    icon_composer_group_settings: iconComposerJson.groups[0],
    icon_composer_json_layer_order: "front-to-back",
    icon_composer_json_assets: jsonDecisions.map((decision) => `${spec.name}.icon/Assets/${decision.assetName}`),
    preview_background_layers: spec.layers
      .filter((layer) => !layer.includeInComposer && isBackgroundLikeLayerName(layer.name))
      .map((layer) => ({
        layer: layer.name,
        source_layer: sourceLayerPath(spec, layer),
        role: "preview-only-simple-fill",
      })),
    icon_composer_layer_decisions: decisions.map((decision) => ({
      layer: decision.layer.name,
      asset: `${spec.name}.icon/Assets/${decision.assetName}`,
      source_layer: decision.sourceLayer,
      format: decision.layer.composer.format,
      reason: decision.layer.composer.reason,
      editability:
        decision.layer.composer.format === "svg"
          ? "imported as editable vector"
          : decision.layer.sourceLayerFormat === "svg"
            ? "imported as raster; source SVG retained"
            : "imported as raster; source PNG fallback evidence retained",
      text_handling: decision.layer.textHandling,
      ...(decision.layer.composer["blend-mode"] ? { blend_mode: decision.layer.composer["blend-mode"] } : {}),
      ...(decision.layer.composer.fill ? { fill: decision.layer.composer.fill } : {}),
      ...(decision.layer.textRendering ? { text_rendering: decision.layer.textRendering } : {}),
      ...(decision.layer.composer.background_role ? { background_role: decision.layer.composer.background_role } : {}),
      ...(decision.layer.pngFallbackEvidence ? { png_fallback_evidence: decision.layer.pngFallbackEvidence } : {}),
    })),
    background_mode: "spec",
    icon_composer_fill: spec.fill,
    ...(spec.fontFiles.length > 0 ? { font_files: spec.fontFiles } : {}),
    ...(spec.semanticReview ? { semantic_review: spec.semanticReview } : {}),
    ...(spec.sourceAnalysis ? { source_analysis: spec.sourceAnalysis } : {}),
    ...(spec.acceptance ? { acceptance: spec.acceptance } : {}),
    warnings: spec.warnings,
    claims: [
      "spec-driven reusable icon package",
      "semantic source layers retained",
      "Icon Composer SVG imports contain no text, image, filter, clipPath, mask, foreignObject, script, external href, or full-canvas rounded mask elements",
      "rounded preview PNG rendered by @resvg/resvg-js",
      "unrounded app/source canvas outputs retained separately from preview masking",
    ],
  };
  await writeFile(layout.styleReportPath, `${JSON.stringify(styleReport, null, 2)}\n`, "utf8");
  await writeFile(
    layout.readmePath,
    `# ${spec.name}

Generated from \`${specPath}\`.

Import \`${spec.name}.icon/Assets/\` into Icon Composer as separated layers.

- Use \`${outputs.previewSvg}\` and \`${outputs.previewPng}\` for rounded local review.
- Use \`${outputs.appSvg}\` and \`${outputs.appPng}\` for an unrounded source/app canvas.
`,
    "utf8",
  );

  console.log(JSON.stringify({ out: outDir, icon: spec.name, layout: layout.layout, assets: decisions.length }, null, 2));
}

main().catch((error) => {
  usage();
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
