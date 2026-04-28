/** Display formatters that turn Open5e records into compact Markdown. */

import type {
  Spell,
  Creature,
  Condition,
  RuleSection,
  Klass,
  Race,
  Background,
  MagicItem,
} from "./client.js";

export function trim(s: string | undefined, max = 200): string {
  if (!s) return "";
  return s.length > max ? s.slice(0, max) + `…(${s.length} chars)` : s;
}

export function formatSpellLine(s: Spell): string {
  const tags = [
    s.level === 0 ? "cantrip" : `L${s.level}`,
    s.school?.name,
    s.ritual ? "ritual" : null,
    s.concentration ? "concentration" : null,
  ]
    .filter(Boolean)
    .join(", ");
  return `• ${s.name} [${tags}] — ${s.key}`;
}

export function formatSpellFull(s: Spell): string {
  const lines = [
    `# ${s.name}`,
    `Level ${s.level === 0 ? "0 (cantrip)" : s.level}, ${s.school?.name ?? "?"}` +
      (s.ritual ? " (ritual)" : "") +
      (s.concentration ? " — concentration" : ""),
    s.casting_time ? `Casting Time: ${s.casting_time}` : null,
    s.range_text ? `Range: ${s.range_text}` : null,
    s.duration ? `Duration: ${s.duration}` : null,
    s.target_type ? `Target: ${s.target_type}` : null,
    s.components
      ? `Components: ${[
          s.components.verbal && "V",
          s.components.somatic && "S",
          s.components.material && (s.material ? `M (${s.material})` : "M"),
        ]
          .filter(Boolean)
          .join(", ")}`
      : null,
    s.classes && s.classes.length
      ? `Classes: ${s.classes.map((c) => c.name).join(", ")}`
      : null,
    s.document?.display_name ? `Source: ${s.document.display_name}` : null,
    "",
    s.desc ?? "",
    s.higher_level ? `\n**At Higher Levels.** ${s.higher_level}` : null,
  ];
  return lines.filter((l) => l != null).join("\n");
}

function formatCR(cr: number | undefined): string {
  if (cr == null) return "?";
  if (cr < 1) {
    if (cr === 0) return "0";
    if (cr === 0.125) return "1/8";
    if (cr === 0.25) return "1/4";
    if (cr === 0.5) return "1/2";
  }
  return Number.isInteger(cr) ? String(cr) : String(cr);
}

function formatSpeed(speed: Record<string, number | string> | undefined): string {
  if (!speed) return "";
  return Object.entries(speed)
    .filter(([k, v]) => typeof v === "number" && k !== "unit")
    .map(([k, v]) => `${k} ${v} ft.`)
    .join(", ");
}

export function formatCreatureLine(c: Creature): string {
  return `• ${c.name} [CR ${formatCR(c.challenge_rating)}, ${c.type?.name ?? "?"}, ${c.size?.name ?? "?"}, AC ${c.armor_class ?? "?"}, HP ${c.hit_points ?? "?"}] — ${c.key}`;
}

export function formatCreatureFull(c: Creature): string {
  const ac = c.armor_class != null ? `${c.armor_class}${c.armor_detail ? ` (${c.armor_detail})` : ""}` : "?";
  const abilities = c.ability_scores
    ? Object.entries(c.ability_scores)
        .map(([k, v]) => `${k.toUpperCase()} ${v}`)
        .join("  ")
    : "";
  const lines = [
    `# ${c.name}`,
    `${c.size?.name ?? "?"} ${c.type?.name ?? ""}, ${c.alignment ?? "any alignment"}`,
    `**AC** ${ac} · **HP** ${c.hit_points ?? "?"} (${c.hit_dice ?? "?"}) · **Speed** ${formatSpeed(c.speed)}`,
    abilities ? `**Abilities** ${abilities}` : null,
    `**CR** ${formatCR(c.challenge_rating)}`,
    c.document?.display_name ? `Source: ${c.document.display_name}` : null,
    "",
    c.desc ?? "",
  ];
  return lines.filter((l) => l != null).join("\n");
}

export function formatConditionFull(c: Condition): string {
  const desc = (c.descriptions ?? []).map((d) => d.desc).filter(Boolean).join("\n");
  return `# ${c.name}\n${desc || "(no description)"}\nSource: ${c.document?.display_name ?? c.document?.name ?? "?"}`;
}

export function formatRuleFull(r: RuleSection): string {
  return `# ${r.name}\n${trim(r.desc, 4000) || "(no body)"}\nSource: ${r.document?.display_name ?? "?"}`;
}

export function formatClassFull(k: Klass): string {
  return `# ${k.name}\n${k.hit_die ? `Hit Die: d${k.hit_die}\n` : ""}${trim(k.desc, 3000) || "(no description)"}\nSource: ${k.document?.display_name ?? "?"}`;
}

export function formatRaceFull(r: Race): string {
  return `# ${r.name}\n${trim(r.desc, 3000) || "(no description)"}\nSource: ${r.document?.display_name ?? "?"}`;
}

export function formatBackgroundFull(b: Background): string {
  return `# ${b.name}\n${trim(b.desc, 3000) || "(no description)"}\nSource: ${b.document?.display_name ?? "?"}`;
}

function categoryName(c: unknown): string | null {
  if (!c) return null;
  if (typeof c === "string") return c;
  if (typeof c === "object" && c !== null && "name" in c) return (c as { name?: string }).name ?? null;
  return null;
}

export function formatMagicItemLine(m: MagicItem): string {
  const tags = [
    m.rarity?.name,
    categoryName(m.category),
    m.requires_attunement ? "attunement" : null,
  ]
    .filter(Boolean)
    .join(", ");
  return `• ${m.name} [${tags}] — ${m.key}`;
}

export function formatMagicItemFull(m: MagicItem): string {
  const lines = [
    `# ${m.name}`,
    [categoryName(m.category), m.rarity?.name, m.requires_attunement ? "requires attunement" : null]
      .filter(Boolean)
      .join(", "),
    m.attunement_detail ? `Attunement: ${m.attunement_detail}` : null,
    "",
    trim(m.desc, 4000),
    "",
    m.document?.display_name ? `Source: ${m.document.display_name}` : null,
  ];
  return lines.filter((l) => l != null).join("\n");
}
