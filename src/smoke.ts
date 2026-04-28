/**
 * End-to-end smoke test against api.open5e.com.
 *
 * Run: npm run build && node build/smoke.js
 */

import { Open5eClient } from "./client.js";
import {
  searchSpells,
  getSpell,
  searchCreatures,
  getCreature,
  listConditions,
  getCondition,
  searchMagicItems,
  searchRules,
  getRule,
} from "./tools.js";

const client = new Open5eClient();
const heading = (s: string) => console.log("\n=== " + s + " ===");

async function run() {
  heading("search_spells (2024 SRD, level=3, school=evocation)");
  console.log(
    (await searchSpells(client, { level: 3, school: "evocation" })).text.slice(0, 1500),
  );

  heading("get_spell ('Fireball', 2024)");
  console.log((await getSpell(client, { query: "Fireball" })).text.slice(0, 1500));

  heading("get_spell ('Counterspell', 2024) — should show new save-based mechanics");
  console.log((await getSpell(client, { query: "Counterspell" })).text.slice(0, 800));

  heading("get_spell ('Counterspell', 2014) — should show old auto-counter rules");
  console.log(
    (await getSpell(client, { query: "Counterspell", edition: "2014" })).text.slice(0, 800),
  );

  heading("search_creatures (2024 SRD, CR 1-3, type=undead)");
  console.log(
    (await searchCreatures(client, { crMin: 1, crMax: 3, type: "undead" })).text.slice(0, 1500),
  );

  heading("get_creature ('Adult Red Dragon', 2024)");
  console.log((await getCreature(client, { query: "Adult Red Dragon" })).text.slice(0, 1200));

  heading("get_creature ('Lich', 2014)");
  console.log(
    (await getCreature(client, { query: "Lich", edition: "2014" })).text.slice(0, 1200),
  );

  heading("list_conditions");
  console.log((await listConditions(client, {})).text);

  heading("get_condition ('Frightened')");
  console.log((await getCondition(client, { query: "Frightened" })).text);

  heading("search_rules (2024, name='Combat')");
  console.log((await searchRules(client, { name: "Combat" })).text.slice(0, 800));

  heading("search_magic_items (rarity='legendary')");
  console.log(
    (await searchMagicItems(client, { rarity: "legendary", limit: 10 })).text.slice(0, 1500),
  );

  console.log("\n[dnd-rules smoke] done");
}

run().catch((e) => {
  console.error("[dnd-rules smoke] FAIL:", e);
  process.exit(1);
});
