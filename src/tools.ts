/** Tool implementations + Zod schemas. */

import { z } from "zod";
import {
  Open5eClient,
  DEFAULT_DOCUMENT,
  DEFAULT_EDITION,
  type Edition,
} from "./client.js";
import {
  formatSpellLine,
  formatSpellFull,
  formatCreatureLine,
  formatCreatureFull,
  formatConditionFull,
  formatRuleFull,
  formatClassFull,
  formatRaceFull,
  formatBackgroundFull,
  formatMagicItemLine,
  formatMagicItemFull,
} from "./format.js";

const editionArg = z
  .enum(["2024", "2014"])
  .optional()
  .describe(
    `D&D edition. Defaults to "${DEFAULT_EDITION}" (5.5e — the 2024 ruleset; what most current campaigns use). Pass "2014" to look up the original 5e SRD when you need to compare or play an older module.`,
  );

const documentKeyArg = z
  .string()
  .optional()
  .describe(
    `Open5e source key (advanced override). For edition="2024": defaults to "${DEFAULT_DOCUMENT}" (official 2024 SRD). Other 2024-compatible keys: "a5e-ag" (Advanced 5th Edition), "tob" (Kobold Press Tome of Beasts). For edition="2014": defaults to "wotc-srd" (5e Core Rules); other 2014 keys include "tob", "tob2", "tob3", "cc". Pass empty string "" to query across all sources.`,
  );

const limitArg = z
  .number()
  .int()
  .positive()
  .max(100)
  .optional()
  .describe("Max results to return.");

// ─── Spells ─────────────────────────────────────────────────────────────

export const SearchSpellsInput = z.object({
  name: z.string().optional().describe("Substring filter on spell name (case-insensitive)."),
  level: z.number().int().min(0).max(9).optional().describe("Spell level (0 = cantrip)."),
  school: z
    .string()
    .optional()
    .describe(
      "School key: abjuration, conjuration, divination, enchantment, evocation, illusion, necromancy, transmutation.",
    ),
  class: z
    .string()
    .optional()
    .describe("Class key (e.g. 'wizard', 'cleric', 'warlock'). Filters spells available to that class."),
  ritual: z.boolean().optional(),
  concentration: z.boolean().optional(),
  edition: editionArg,
  documentKey: documentKeyArg,
  limit: limitArg,
});

export async function searchSpells(client: Open5eClient, input: z.infer<typeof SearchSpellsInput>) {
  const edition = (input.edition ?? DEFAULT_EDITION) as Edition;
  const docKey = resolveDocumentKey(input.documentKey, edition);
  const page = await client.listSpells({
    name: input.name,
    level: input.level,
    schoolKey: input.school,
    classKey: input.class,
    ritual: input.ritual,
    concentration: input.concentration,
    documentKey: docKey,
    edition,
    limit: input.limit ?? 25,
  });
  const text = page.results.length
    ? `${page.count} total match${page.count === 1 ? "" : "es"}, returning ${page.results.length}:\n` +
      page.results.map(formatSpellLine).join("\n")
    : "(no spells match)";
  return { text, structuredContent: { count: page.count, results: page.results } };
}

export const GetSpellInput = z.object({
  query: z
    .string()
    .describe(
      "Spell key (e.g. 'srd-2024_fireball' for 2024, 'fireball' for 2014) OR spell name (case-insensitive). Names auto-resolve to the SRD copy in the chosen edition.",
    ),
  edition: editionArg,
  documentKey: documentKeyArg,
});

export async function getSpell(client: Open5eClient, input: z.infer<typeof GetSpellInput>) {
  const edition = (input.edition ?? DEFAULT_EDITION) as Edition;
  const docKey = resolveDocumentKey(input.documentKey, edition);
  // Slug heuristic: 2024 v2 slugs contain underscore (`srd-2024_fireball`); 2014 v1 slugs are plain (`fireball`)
  const looksLikeSlug = edition === "2024" ? input.query.includes("_") : !input.query.includes(" ");
  if (looksLikeSlug) {
    try {
      const sp = await client.getSpell(input.query, edition);
      return { text: formatSpellFull(sp), structuredContent: sp };
    } catch {
      // fall through to name search
    }
  }
  const page = await client.listSpells({ name: input.query, documentKey: docKey, edition, limit: 10 });
  // Prefer an exact case-insensitive match over substring matches
  // (e.g. "Fireball" should beat "Delayed Blast Fireball").
  const q = input.query.toLowerCase();
  const sp = page.results.find((s) => s.name.toLowerCase() === q) ?? page.results[0];
  if (!sp) {
    return {
      text: `No spell named "${input.query}" found in ${docKey || edition + " sources"}.`,
      structuredContent: { found: false },
    };
  }
  return { text: formatSpellFull(sp), structuredContent: sp };
}

// ─── Creatures (monsters) ──────────────────────────────────────────────

export const SearchCreaturesInput = z.object({
  name: z.string().optional(),
  crMin: z.number().min(0).max(30).optional().describe("Minimum challenge rating (decimal)."),
  crMax: z.number().min(0).max(30).optional().describe("Maximum challenge rating (decimal)."),
  type: z
    .string()
    .optional()
    .describe(
      "Creature type key: aberration, beast, celestial, construct, dragon, elemental, fey, fiend, giant, humanoid, monstrosity, ooze, plant, undead.",
    ),
  size: z.string().optional().describe("Size key: tiny, small, medium, large, huge, gargantuan."),
  edition: editionArg,
  documentKey: documentKeyArg,
  limit: limitArg,
});

export async function searchCreatures(client: Open5eClient, input: z.infer<typeof SearchCreaturesInput>) {
  const edition = (input.edition ?? DEFAULT_EDITION) as Edition;
  const docKey = resolveDocumentKey(input.documentKey, edition);
  const page = await client.listCreatures({
    name: input.name,
    crMin: input.crMin,
    crMax: input.crMax,
    typeKey: input.type,
    sizeKey: input.size,
    documentKey: docKey,
    edition,
    limit: input.limit ?? 20,
  });
  const text = page.results.length
    ? `${page.count} total match${page.count === 1 ? "" : "es"}, returning ${page.results.length}:\n` +
      page.results.map(formatCreatureLine).join("\n")
    : "(no creatures match)";
  return { text, structuredContent: { count: page.count, results: page.results } };
}

export const GetCreatureInput = z.object({
  query: z.string().describe("Creature key (slug) or name."),
  edition: editionArg,
  documentKey: documentKeyArg,
});

export async function getCreature(client: Open5eClient, input: z.infer<typeof GetCreatureInput>) {
  const edition = (input.edition ?? DEFAULT_EDITION) as Edition;
  const docKey = resolveDocumentKey(input.documentKey, edition);
  const looksLikeSlug = edition === "2024" ? input.query.includes("_") : !input.query.includes(" ");
  if (looksLikeSlug) {
    try {
      const c = await client.getCreature(input.query, edition);
      return { text: formatCreatureFull(c), structuredContent: c };
    } catch {}
  }
  const page = await client.listCreatures({ name: input.query, documentKey: docKey, edition, limit: 10 });
  const q = input.query.toLowerCase();
  const c = page.results.find((x) => x.name.toLowerCase() === q) ?? page.results[0];
  if (!c) {
    return {
      text: `No creature named "${input.query}" found in ${docKey || edition + " sources"}.`,
      structuredContent: { found: false },
    };
  }
  return { text: formatCreatureFull(c), structuredContent: c };
}

// ─── Conditions ─────────────────────────────────────────────────────────

export const ListConditionsInput = z.object({});
export async function listConditions(client: Open5eClient, _input: unknown) {
  // Conditions don't live in srd-2024; the standard 15 are in `core`. Pull all.
  const page = await client.listConditions({ limit: 30 });
  const text = page.results
    .map((c) => `• ${c.name} (${c.document?.display_name ?? c.document?.key ?? "?"}) — ${c.key}`)
    .join("\n");
  return { text: text || "(no conditions)", structuredContent: { count: page.count, results: page.results } };
}

export const GetConditionInput = z.object({
  query: z
    .string()
    .describe("Condition name or key (e.g. 'Charmed', 'frightened', 'core_blinded')."),
});

export async function getCondition(client: Open5eClient, input: z.infer<typeof GetConditionInput>) {
  if (input.query.includes("_")) {
    try {
      const c = await client.getCondition(input.query);
      return { text: formatConditionFull(c), structuredContent: c };
    } catch {}
  }
  // Match by name (no source filter — conditions live in `core`)
  const page = await client.listConditions({ limit: 30 });
  const q = input.query.toLowerCase();
  const c = page.results.find((x) => x.name.toLowerCase() === q || x.name.toLowerCase().includes(q));
  if (!c) {
    return { text: `No condition matching "${input.query}".`, structuredContent: { found: false } };
  }
  return { text: formatConditionFull(c), structuredContent: c };
}

// ─── Rules sections ─────────────────────────────────────────────────────

export const SearchRulesInput = z.object({
  name: z.string().optional().describe("Substring on rule section title."),
  documentKey: documentKeyArg,
  limit: limitArg,
});

export async function searchRules(client: Open5eClient, input: z.infer<typeof SearchRulesInput>) {
  const docKey = resolveDocumentKey(input.documentKey);
  const page = await client.listRules({ name: input.name, documentKey: docKey, limit: input.limit ?? 30 });
  const text = page.results.map((r) => `• ${r.name} — ${r.key}`).join("\n");
  return {
    text: text || `(no rule sections match)`,
    structuredContent: { count: page.count, results: page.results },
  };
}

export const GetRuleInput = z.object({
  query: z.string().describe("Rule section key (slug) or title."),
  documentKey: documentKeyArg,
});

export async function getRule(client: Open5eClient, input: z.infer<typeof GetRuleInput>) {
  const docKey = resolveDocumentKey(input.documentKey);
  if (input.query.includes("_")) {
    try {
      const r = await client.getRule(input.query);
      return { text: formatRuleFull(r), structuredContent: r };
    } catch {}
  }
  const page = await client.listRules({ name: input.query, documentKey: docKey, limit: 5 });
  const r = page.results[0];
  if (!r) return { text: `No rule section matching "${input.query}".`, structuredContent: { found: false } };
  return { text: formatRuleFull(r), structuredContent: r };
}

// ─── Classes / Races / Backgrounds ──────────────────────────────────────

export const ListClassesInput = z.object({ documentKey: documentKeyArg, limit: limitArg });
export async function listClasses(client: Open5eClient, input: z.infer<typeof ListClassesInput>) {
  const docKey = resolveDocumentKey(input.documentKey);
  const page = await client.listClasses({ documentKey: docKey, limit: input.limit ?? 30 });
  const text = page.results.map((c) => `• ${c.name} — ${c.key}`).join("\n");
  return { text: text || "(no classes)", structuredContent: { count: page.count, results: page.results } };
}

export const GetClassInput = z.object({
  query: z.string().describe("Class key or name."),
  documentKey: documentKeyArg,
});
export async function getClass(client: Open5eClient, input: z.infer<typeof GetClassInput>) {
  const docKey = resolveDocumentKey(input.documentKey);
  if (input.query.includes("_")) {
    try {
      const k = await client.getClass(input.query);
      return { text: formatClassFull(k), structuredContent: k };
    } catch {}
  }
  const page = await client.listClasses({ name: input.query, documentKey: docKey, limit: 5 });
  const k = page.results[0];
  if (!k) return { text: `No class matching "${input.query}".`, structuredContent: { found: false } };
  return { text: formatClassFull(k), structuredContent: k };
}

export const GetRaceInput = z.object({
  query: z.string().describe("Race/species key or name."),
  documentKey: documentKeyArg,
});
export async function getRace(client: Open5eClient, input: z.infer<typeof GetRaceInput>) {
  const docKey = resolveDocumentKey(input.documentKey);
  if (input.query.includes("_")) {
    try {
      const r = await client.getRace(input.query);
      return { text: formatRaceFull(r), structuredContent: r };
    } catch {}
  }
  const page = await client.listRaces({ name: input.query, documentKey: docKey, limit: 5 });
  const r = page.results[0];
  if (!r) return { text: `No race matching "${input.query}".`, structuredContent: { found: false } };
  return { text: formatRaceFull(r), structuredContent: r };
}

export const GetBackgroundInput = z.object({
  query: z.string().describe("Background key or name."),
  documentKey: documentKeyArg,
});
export async function getBackground(client: Open5eClient, input: z.infer<typeof GetBackgroundInput>) {
  const docKey = resolveDocumentKey(input.documentKey);
  if (input.query.includes("_")) {
    try {
      const b = await client.getBackground(input.query);
      return { text: formatBackgroundFull(b), structuredContent: b };
    } catch {}
  }
  const page = await client.listBackgrounds({ name: input.query, documentKey: docKey, limit: 5 });
  const b = page.results[0];
  if (!b) return { text: `No background matching "${input.query}".`, structuredContent: { found: false } };
  return { text: formatBackgroundFull(b), structuredContent: b };
}

// ─── Magic items ────────────────────────────────────────────────────────

export const SearchMagicItemsInput = z.object({
  name: z.string().optional(),
  rarity: z
    .string()
    .optional()
    .describe("Rarity substring: 'common', 'uncommon', 'rare', 'very rare', 'legendary', 'artifact'."),
  requiresAttunement: z.boolean().optional(),
  documentKey: documentKeyArg,
  limit: limitArg,
});

export async function searchMagicItems(client: Open5eClient, input: z.infer<typeof SearchMagicItemsInput>) {
  const docKey = resolveDocumentKey(input.documentKey);
  const page = await client.listMagicItems({
    name: input.name,
    rarity: input.rarity,
    requiresAttunement: input.requiresAttunement,
    documentKey: docKey,
    limit: input.limit ?? 25,
  });
  const text = page.results.length
    ? `${page.count} total match${page.count === 1 ? "" : "es"}, returning ${page.results.length}:\n` +
      page.results.map(formatMagicItemLine).join("\n")
    : "(no magic items match)";
  return { text, structuredContent: { count: page.count, results: page.results } };
}

export const GetMagicItemInput = z.object({
  query: z.string().describe("Magic item key or name."),
  documentKey: documentKeyArg,
});

export async function getMagicItem(client: Open5eClient, input: z.infer<typeof GetMagicItemInput>) {
  const docKey = resolveDocumentKey(input.documentKey);
  if (input.query.includes("_")) {
    try {
      const m = await client.getMagicItem(input.query);
      return { text: formatMagicItemFull(m), structuredContent: m };
    } catch {}
  }
  const page = await client.listMagicItems({ name: input.query, documentKey: docKey, limit: 5 });
  const m = page.results[0];
  if (!m) return { text: `No magic item matching "${input.query}".`, structuredContent: { found: false } };
  return { text: formatMagicItemFull(m), structuredContent: m };
}

// ─── Helpers ────────────────────────────────────────────────────────────

/**
 * "" → undefined (cross all sources); otherwise pick a sensible default based
 * on the chosen edition. v2 (2024) uses `srd-2024`; v1 (2014) uses `wotc-srd`.
 */
function resolveDocumentKey(input: string | undefined, edition: Edition = DEFAULT_EDITION): string | undefined {
  if (input === "") return undefined;
  if (input != null) return input;
  return edition === "2024" ? DEFAULT_DOCUMENT : "wotc-srd";
}
