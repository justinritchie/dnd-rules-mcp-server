#!/usr/bin/env node
/**
 * D&D Rules MCP Server.
 *
 * Looks up D&D 5e content — spells, monsters, conditions, rules sections,
 * classes, races, backgrounds, magic items — via the Open5e API. Defaults
 * to the 2024 SRD ("5.5e"); pass `edition: "2014"` on any tool to query
 * the original 5e SRD instead.
 *
 * Designed to pair with roll20-character-mcp-server: that one reads YOUR
 * character; this one looks up the rules. Together they answer "what does
 * Spirit Guardians do at my level, and do I have a slot for it?"
 *
 * No auth required.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { Open5eClient } from "./client.js";
import {
  SearchSpellsInput,
  GetSpellInput,
  SearchCreaturesInput,
  GetCreatureInput,
  ListConditionsInput,
  GetConditionInput,
  SearchRulesInput,
  GetRuleInput,
  ListClassesInput,
  GetClassInput,
  GetRaceInput,
  GetBackgroundInput,
  SearchMagicItemsInput,
  GetMagicItemInput,
  searchSpells,
  getSpell,
  searchCreatures,
  getCreature,
  listConditions,
  getCondition,
  searchRules,
  getRule,
  listClasses,
  getClass,
  getRace,
  getBackground,
  searchMagicItems,
  getMagicItem,
} from "./tools.js";

const client = new Open5eClient();

interface ToolDef {
  name: string;
  description: string;
  inputSchema: z.ZodTypeAny;
  readOnly: boolean;
  handler: (input: unknown) => Promise<{ text: string; structuredContent?: unknown }>;
}

function tool<I extends z.ZodTypeAny>(def: {
  name: string;
  description: string;
  inputSchema: I;
  readOnly: boolean;
  handler: (input: z.infer<I>) => Promise<{ text: string; structuredContent?: unknown }>;
}): ToolDef {
  return {
    name: def.name,
    description: def.description,
    inputSchema: def.inputSchema,
    readOnly: def.readOnly,
    handler: (input: unknown) => def.handler(input as z.infer<I>),
  };
}

const TOOLS: ToolDef[] = [
  tool({
    name: "dnd_search_spells",
    description:
      "Search D&D spells. Filter by name substring, level (0=cantrip..9), school, class, ritual flag, concentration flag. Defaults to the 2024 SRD; pass edition='2014' for the original 5e SRD.",
    inputSchema: SearchSpellsInput,
    readOnly: true,
    handler: (input) => searchSpells(client, input),
  }),
  tool({
    name: "dnd_get_spell",
    description:
      "Get the full description and metadata for one spell. Resolves by exact slug ('srd-2024_fireball' for 2024, 'fireball' for 2014) or case-insensitive name.",
    inputSchema: GetSpellInput,
    readOnly: true,
    handler: (input) => getSpell(client, input),
  }),
  tool({
    name: "dnd_search_creatures",
    description:
      "Search creatures (monsters, NPCs). Filter by name, CR range (crMin/crMax), type (humanoid, fiend, dragon, ...), and size. Defaults to 2024 SRD; pass edition='2014' for the original 5e SRD.",
    inputSchema: SearchCreaturesInput,
    readOnly: true,
    handler: (input) => searchCreatures(client, input),
  }),
  tool({
    name: "dnd_get_creature",
    description:
      "Get the full stat block (AC, HP, speed, abilities, CR, description) for one creature, by slug or name.",
    inputSchema: GetCreatureInput,
    readOnly: true,
    handler: (input) => getCreature(client, input),
  }),
  tool({
    name: "dnd_list_conditions",
    description:
      "List the standard conditions (Blinded, Charmed, Frightened, Poisoned, etc.) plus any third-party additions (Bloodied, Slowed, ...). Conditions are essentially identical between 2014 and 2024.",
    inputSchema: ListConditionsInput,
    readOnly: true,
    handler: (input) => listConditions(client, input),
  }),
  tool({
    name: "dnd_get_condition",
    description:
      "Get the full description of a condition (e.g. 'Charmed', 'Frightened', 'Stunned').",
    inputSchema: GetConditionInput,
    readOnly: true,
    handler: (input) => getCondition(client, input),
  }),
  tool({
    name: "dnd_search_rules",
    description:
      "Search rules sections (Ability Checks, Combat, Resting, etc.). Substring filter on title.",
    inputSchema: SearchRulesInput,
    readOnly: true,
    handler: (input) => searchRules(client, input),
  }),
  tool({
    name: "dnd_get_rule",
    description: "Get the full text of a rules section by slug or title.",
    inputSchema: GetRuleInput,
    readOnly: true,
    handler: (input) => getRule(client, input),
  }),
  tool({
    name: "dnd_list_classes",
    description:
      "List classes and subclasses. The 2024 SRD also includes subclass entries here (Champion, Circle of the Land, Life Domain, etc.).",
    inputSchema: ListClassesInput,
    readOnly: true,
    handler: (input) => listClasses(client, input),
  }),
  tool({
    name: "dnd_get_class",
    description: "Get details for one class or subclass.",
    inputSchema: GetClassInput,
    readOnly: true,
    handler: (input) => getClass(client, input),
  }),
  tool({
    name: "dnd_get_race",
    description: "Get details for one race / species.",
    inputSchema: GetRaceInput,
    readOnly: true,
    handler: (input) => getRace(client, input),
  }),
  tool({
    name: "dnd_get_background",
    description:
      "Get details for one background. (2024 SRD currently has only Acolyte, Criminal, Sage, Soldier — content limitation.)",
    inputSchema: GetBackgroundInput,
    readOnly: true,
    handler: (input) => getBackground(client, input),
  }),
  tool({
    name: "dnd_search_magic_items",
    description:
      "Search magic items. Filter by name, rarity (common/uncommon/rare/very rare/legendary/artifact), and attunement requirement.",
    inputSchema: SearchMagicItemsInput,
    readOnly: true,
    handler: (input) => searchMagicItems(client, input),
  }),
  tool({
    name: "dnd_get_magic_item",
    description: "Get the full description, rarity, type, and attunement requirements of one magic item.",
    inputSchema: GetMagicItemInput,
    readOnly: true,
    handler: (input) => getMagicItem(client, input),
  }),
];

function toJsonSchema(schema: z.ZodTypeAny): Tool["inputSchema"] {
  const json = zodToJsonSchema(schema, { target: "openApi3" }) as Record<string, unknown>;
  delete json.$schema;
  delete json.definitions;
  if (json.type !== "object") {
    return { type: "object", properties: {} } as Tool["inputSchema"];
  }
  return json as Tool["inputSchema"];
}

const server = new Server(
  { name: "dnd-rules-mcp-server", version: "0.1.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  const tools: Tool[] = TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: toJsonSchema(t.inputSchema),
    annotations: {
      readOnlyHint: t.readOnly,
      destructiveHint: false,
      idempotentHint: t.readOnly,
      openWorldHint: true,
    },
  }));
  return { tools };
});

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const def = TOOLS.find((t) => t.name === req.params.name);
  if (!def) {
    return {
      isError: true,
      content: [{ type: "text" as const, text: `Unknown tool: ${req.params.name}` }],
    };
  }
  try {
    const parsed = def.inputSchema.parse(req.params.arguments ?? {});
    const result = await def.handler(parsed);
    return {
      content: [{ type: "text" as const, text: result.text }],
      structuredContent: result.structuredContent,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      isError: true,
      content: [{ type: "text" as const, text: `Error: ${msg}` }],
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[dnd-rules-mcp] up — ${TOOLS.length} tools, default edition 2024 (5.5e)`);
}

main().catch((e) => {
  console.error("[dnd-rules-mcp] fatal:", e);
  process.exit(1);
});
