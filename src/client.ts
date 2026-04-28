/**
 * Open5e v2 API client.
 *
 * Open5e is a public, no-auth REST API that aggregates the official D&D 5e
 * 2024 SRD ("System Reference Document 5.2", license CC-BY 4.0) plus several
 * 5e-compatible third-party sources (Advanced 5th Edition, Kobold Press
 * Tome of Beasts, etc.). API uses Django REST Framework conventions —
 * filter and search via query params with double-underscore notation.
 *
 *   v2 base: https://api.open5e.com/v2/
 *   pagination: ?limit=N&page=N → {count, next, previous, results}
 *   filtering:  ?level=3&school__key=evocation&document__key=srd-2024
 *   substring:  ?name__icontains=fireball
 *
 * Default source is `srd-2024` (the WotC 2024 / 5.5e SRD). Override with
 * the `documentKey` arg on any tool that takes one.
 */

export const DEFAULT_DOCUMENT = "srd-2024";
export const DEFAULT_GAMESYSTEM = "5e-2024";

/** D&D edition selector. Routes to different Open5e API versions internally. */
export type Edition = "2024" | "2014";
export const DEFAULT_EDITION: Edition = "2024";

const BASE_V2 = "https://api.open5e.com/v2";
const BASE_V1 = "https://api.open5e.com/v1";

/**
 * v1 (2014) → v2-shaped spell. Open5e changed field names between versions
 * (level_int → level, school string → school object, classes CSV → array).
 */
function normalizeV1Spell(raw: Record<string, unknown>): Spell {
  const schoolName = (raw.school as string) ?? "";
  const classesRaw = (raw.classes ?? raw.dnd_class) as string | undefined;
  const classes: KeyName[] = classesRaw
    ? classesRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((n) => ({ name: n, key: n.toLowerCase() }))
    : [];
  return {
    key: (raw.slug as string) ?? "",
    name: (raw.name as string) ?? "",
    desc: raw.desc as string | undefined,
    level: (raw.level_int as number) ?? undefined,
    higher_level: raw.higher_level as string | undefined,
    school: schoolName ? { name: schoolName, key: schoolName.toLowerCase() } : undefined,
    classes,
    ritual: (raw.ritual as string)?.toLowerCase() === "yes",
    concentration: (raw.concentration as string)?.toLowerCase() === "yes",
    casting_time: raw.casting_time as string | undefined,
    range_text: raw.range as string | undefined,
    duration: raw.duration as string | undefined,
    components: raw.components
      ? {
          verbal: ((raw.components as string) || "").toUpperCase().includes("V"),
          somatic: ((raw.components as string) || "").toUpperCase().includes("S"),
          material: ((raw.components as string) || "").toUpperCase().includes("M"),
        }
      : undefined,
    material: raw.material as string | undefined,
    document: raw.document__title
      ? {
          name: raw.document__title as string,
          key: (raw.document__slug as string) ?? "wotc-srd",
          display_name: raw.document__title as string,
        }
      : undefined,
  };
}

function normalizeV1Creature(raw: Record<string, unknown>): Creature {
  // v1 puts CR as a string (e.g. "21", "1/4") in `challenge_rating`, with the
  // numeric value in `cr`. We normalize to the v2 shape (numeric).
  let cr: number | undefined;
  if (typeof raw.cr === "number") cr = raw.cr;
  else if (typeof raw.challenge_rating === "string") {
    const s = raw.challenge_rating as string;
    if (s.includes("/")) {
      const [num, den] = s.split("/").map(Number);
      cr = den ? num / den : Number(s);
    } else cr = Number(s);
    if (!Number.isFinite(cr)) cr = undefined;
  }
  return {
    key: (raw.slug as string) ?? "",
    name: (raw.name as string) ?? "",
    desc: raw.desc as string | undefined,
    size: raw.size ? { name: raw.size as string, key: (raw.size as string).toLowerCase() } : undefined,
    type: raw.type ? { name: raw.type as string, key: (raw.type as string).toLowerCase() } : undefined,
    alignment: raw.alignment as string | undefined,
    challenge_rating: cr,
    hit_points: raw.hit_points as number | undefined,
    hit_dice: raw.hit_dice as string | undefined,
    armor_class: typeof raw.armor_class === "number" ? raw.armor_class : undefined,
    armor_detail: raw.armor_desc as string | undefined,
    speed: raw.speed as Record<string, number | string> | undefined,
    ability_scores: {
      str: raw.strength as number,
      dex: raw.dexterity as number,
      con: raw.constitution as number,
      int: raw.intelligence as number,
      wis: raw.wisdom as number,
      cha: raw.charisma as number,
    },
    document: raw.document__title
      ? {
          name: raw.document__title as string,
          key: (raw.document__slug as string) ?? "wotc-srd",
          display_name: raw.document__title as string,
        }
      : undefined,
  };
}

function normalizeV1Condition(raw: Record<string, unknown>): Condition {
  return {
    key: (raw.slug as string) ?? "",
    name: (raw.name as string) ?? "",
    descriptions: raw.desc
      ? [{ desc: raw.desc as string, document: (raw.document__slug as string) ?? "wotc-srd" }]
      : [],
    document: raw.document__title
      ? {
          name: raw.document__title as string,
          key: (raw.document__slug as string) ?? "wotc-srd",
          display_name: raw.document__title as string,
        }
      : undefined,
  };
}

export interface PageResult<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface SourceRef {
  name: string;
  key: string;
  type?: string;
  display_name?: string;
}

export interface KeyName {
  name: string;
  key: string;
}

export interface Spell {
  key: string;
  name: string;
  desc?: string;
  level?: number;
  higher_level?: string;
  school?: KeyName;
  classes?: KeyName[];
  ritual?: boolean;
  concentration?: boolean;
  casting_time?: string;
  range?: number;
  range_unit?: string;
  range_text?: string;
  duration?: string;
  target_type?: string;
  components?: { verbal?: boolean; somatic?: boolean; material?: boolean };
  material?: string;
  document?: SourceRef;
  [k: string]: unknown;
}

export interface Creature {
  key: string;
  name: string;
  document?: SourceRef;
  size?: KeyName;
  type?: KeyName;
  alignment?: string;
  challenge_rating?: number;
  hit_points?: number;
  hit_dice?: string;
  /** v2: flat number; v1 (after normalize): same flat shape via wrapper. */
  armor_class?: number;
  armor_detail?: string;
  /**
   * v2 speed map keys mix numeric speeds (walk/fly/climb/swim/burrow) with a
   * `unit` string ("feet"). Treat any non-number value as metadata.
   */
  speed?: Record<string, number | string>;
  ability_scores?: Record<string, number>;
  desc?: string;
  [k: string]: unknown;
}

export interface Condition {
  key: string;
  name: string;
  document?: SourceRef;
  descriptions?: Array<{ desc: string; document?: string; gamesystem?: string }>;
  [k: string]: unknown;
}

export interface RuleSection {
  key: string;
  name: string;
  desc?: string;
  document?: SourceRef;
  [k: string]: unknown;
}

export interface Klass {
  key: string;
  name: string;
  desc?: string;
  document?: SourceRef;
  hit_die?: number;
  [k: string]: unknown;
}

export interface Race {
  key: string;
  name: string;
  desc?: string;
  document?: SourceRef;
  [k: string]: unknown;
}

export interface Background {
  key: string;
  name: string;
  desc?: string;
  document?: SourceRef;
  [k: string]: unknown;
}

export interface MagicItem {
  key: string;
  name: string;
  desc?: string;
  /** v2 returns rarity as {name, key, rank}, not a string. */
  rarity?: KeyName & { rank?: number };
  category?: KeyName | string;
  weapon?: unknown;
  armor?: unknown;
  size?: string;
  weight?: number;
  cost?: unknown;
  requires_attunement?: boolean | string;
  attunement_detail?: string;
  document?: SourceRef;
  [k: string]: unknown;
}

export interface Item {
  key: string;
  name: string;
  desc?: string;
  document?: SourceRef;
  [k: string]: unknown;
}

export class Open5eError extends Error {
  constructor(public status: number, public path: string, public body: string) {
    super(`Open5e ${status} on ${path}: ${body.slice(0, 200)}`);
    this.name = "Open5eError";
  }
}

export class Open5eClient {
  constructor(private baseV2: string = BASE_V2, private baseV1: string = BASE_V1) {}

  private async getRaw<T>(
    base: string,
    path: string,
    params: Record<string, string | number | undefined>,
  ): Promise<T> {
    const url = new URL(`${base.replace(/\/$/, "")}${path}`);
    for (const [k, v] of Object.entries(params)) {
      if (v == null || v === "") continue;
      url.searchParams.set(k, String(v));
    }
    const r = await fetch(url.toString(), {
      headers: { Accept: "application/json", "User-Agent": "dnd-rules-mcp-server/0.1" },
    });
    if (!r.ok) {
      const body = await r.text().catch(() => "");
      throw new Open5eError(r.status, url.pathname + url.search, body);
    }
    return (await r.json()) as T;
  }

  private get<T>(path: string, params: Record<string, string | number | undefined>): Promise<T> {
    return this.getRaw<T>(this.baseV2, path, params);
  }

  private getV1<T>(path: string, params: Record<string, string | number | undefined>): Promise<T> {
    return this.getRaw<T>(this.baseV1, path, params);
  }

  // ─── Spells ───────────────────────────────────────────────────────────

  async listSpells(opts: {
    name?: string;
    level?: number;
    schoolKey?: string;
    classKey?: string;
    documentKey?: string;
    gamesystemKey?: string;
    ritual?: boolean;
    concentration?: boolean;
    edition?: Edition;
    limit?: number;
  }): Promise<PageResult<Spell>> {
    const edition: Edition = opts.edition ?? DEFAULT_EDITION;
    if (edition === "2014") {
      // v1 endpoint, document__slug=wotc-srd. v1 uses different field names.
      const v1 = await this.getV1<PageResult<Record<string, unknown>>>("/spells/", {
        name__icontains: opts.name,
        level_int: opts.level,
        school__iexact: opts.schoolKey,
        dnd_class__icontains: opts.classKey,
        document__slug: opts.documentKey ?? "wotc-srd",
        ritual: opts.ritual === undefined ? undefined : opts.ritual ? "yes" : "no",
        concentration: opts.concentration === undefined ? undefined : opts.concentration ? "yes" : "no",
        limit: opts.limit ?? 25,
      });
      return { ...v1, results: v1.results.map(normalizeV1Spell) };
    }
    return this.get<PageResult<Spell>>("/spells/", {
      name__icontains: opts.name,
      level: opts.level,
      school__key: opts.schoolKey,
      classes__key: opts.classKey,
      document__key: opts.documentKey,
      gamesystem__key: opts.gamesystemKey,
      ritual: opts.ritual === undefined ? undefined : String(opts.ritual),
      concentration: opts.concentration === undefined ? undefined : String(opts.concentration),
      limit: opts.limit ?? 25,
    });
  }

  async getSpell(key: string, edition?: Edition): Promise<Spell> {
    if (edition === "2014") {
      const raw = await this.getV1<Record<string, unknown>>(
        `/spells/${encodeURIComponent(key)}/`,
        {},
      );
      return normalizeV1Spell(raw);
    }
    return this.get<Spell>(`/spells/${encodeURIComponent(key)}/`, {});
  }

  // ─── Creatures (monsters) ─────────────────────────────────────────────

  async listCreatures(opts: {
    name?: string;
    crMin?: number;
    crMax?: number;
    typeKey?: string;
    sizeKey?: string;
    documentKey?: string;
    gamesystemKey?: string;
    edition?: Edition;
    limit?: number;
  }): Promise<PageResult<Creature>> {
    const edition: Edition = opts.edition ?? DEFAULT_EDITION;
    if (edition === "2014") {
      // v1 uses /monsters/, `cr` is decimal, type/size are flat strings.
      const v1 = await this.getV1<PageResult<Record<string, unknown>>>("/monsters/", {
        name__icontains: opts.name,
        cr__gte: opts.crMin,
        cr__lte: opts.crMax,
        type__iexact: opts.typeKey,
        size__iexact: opts.sizeKey,
        document__slug: opts.documentKey ?? "wotc-srd",
        limit: opts.limit ?? 20,
      });
      return { ...v1, results: v1.results.map(normalizeV1Creature) };
    }
    // v2 creature filters use flat keys for type/size (NOT type__key) but
    // standard double-underscore for ranges. Discovered via probing.
    return this.get<PageResult<Creature>>("/creatures/", {
      name__icontains: opts.name,
      challenge_rating__gte: opts.crMin,
      challenge_rating__lte: opts.crMax,
      type: opts.typeKey,
      size: opts.sizeKey,
      document__key: opts.documentKey,
      gamesystem__key: opts.gamesystemKey,
      limit: opts.limit ?? 20,
    });
  }

  async getCreature(key: string, edition?: Edition): Promise<Creature> {
    if (edition === "2014") {
      const raw = await this.getV1<Record<string, unknown>>(
        `/monsters/${encodeURIComponent(key)}/`,
        {},
      );
      return normalizeV1Creature(raw);
    }
    return this.get<Creature>(`/creatures/${encodeURIComponent(key)}/`, {});
  }

  // ─── Conditions ───────────────────────────────────────────────────────
  // Open5e v2 has 21 conditions across `core` and `a5e-ag`; the standard 15
  // (Blinded, Charmed, …, Unconscious) live under `core` regardless of edition.
  // We always use v2 for conditions — the 2014 vs 2024 distinction barely
  // matters here (the rules text is essentially identical) and v2 is cleaner.

  async listConditions(opts: { limit?: number; documentKey?: string } = {}): Promise<PageResult<Condition>> {
    return this.get<PageResult<Condition>>("/conditions/", {
      limit: opts.limit ?? 30,
      document__key: opts.documentKey,
    });
  }

  async getCondition(key: string): Promise<Condition> {
    return this.get<Condition>(`/conditions/${encodeURIComponent(key)}/`, {});
  }

  // ─── Rules sections ───────────────────────────────────────────────────

  async listRules(opts: { name?: string; documentKey?: string; limit?: number } = {}): Promise<PageResult<RuleSection>> {
    return this.get<PageResult<RuleSection>>("/rules/", {
      name__icontains: opts.name,
      document__key: opts.documentKey,
      limit: opts.limit ?? 30,
    });
  }

  async getRule(key: string): Promise<RuleSection> {
    return this.get<RuleSection>(`/rules/${encodeURIComponent(key)}/`, {});
  }

  // ─── Classes / Races / Backgrounds ────────────────────────────────────

  async listClasses(opts: { name?: string; documentKey?: string; limit?: number } = {}): Promise<PageResult<Klass>> {
    return this.get<PageResult<Klass>>("/classes/", {
      name__icontains: opts.name,
      document__key: opts.documentKey,
      limit: opts.limit ?? 30,
    });
  }

  async getClass(key: string): Promise<Klass> {
    return this.get<Klass>(`/classes/${encodeURIComponent(key)}/`, {});
  }

  async listRaces(opts: { name?: string; documentKey?: string; limit?: number } = {}): Promise<PageResult<Race>> {
    return this.get<PageResult<Race>>("/races/", {
      name__icontains: opts.name,
      document__key: opts.documentKey,
      limit: opts.limit ?? 30,
    });
  }

  async getRace(key: string): Promise<Race> {
    return this.get<Race>(`/races/${encodeURIComponent(key)}/`, {});
  }

  async listBackgrounds(opts: { name?: string; documentKey?: string; limit?: number } = {}): Promise<PageResult<Background>> {
    return this.get<PageResult<Background>>("/backgrounds/", {
      name__icontains: opts.name,
      document__key: opts.documentKey,
      limit: opts.limit ?? 30,
    });
  }

  async getBackground(key: string): Promise<Background> {
    return this.get<Background>(`/backgrounds/${encodeURIComponent(key)}/`, {});
  }

  // ─── Magic items ──────────────────────────────────────────────────────

  async listMagicItems(opts: {
    name?: string;
    rarity?: string;
    requiresAttunement?: boolean;
    documentKey?: string;
    limit?: number;
  } = {}): Promise<PageResult<MagicItem>> {
    // Open5e v2's URL-level rarity filter is broken (every variant returns the
    // full set), so we fetch a wider window and filter rarity client-side.
    const wantedLimit = opts.limit ?? 25;
    const fetchLimit = opts.rarity ? Math.min(200, Math.max(50, wantedLimit * 4)) : wantedLimit;
    const page = await this.get<PageResult<MagicItem>>("/magicitems/", {
      name__icontains: opts.name,
      requires_attunement: opts.requiresAttunement === undefined ? undefined : String(opts.requiresAttunement),
      document__key: opts.documentKey,
      limit: fetchLimit,
    });
    if (opts.rarity) {
      const want = opts.rarity.toLowerCase();
      const filtered = page.results.filter(
        (m) => (m.rarity?.key ?? "").toLowerCase().includes(want) || (m.rarity?.name ?? "").toLowerCase().includes(want),
      );
      return {
        count: filtered.length,
        next: null,
        previous: null,
        results: filtered.slice(0, wantedLimit),
      };
    }
    return page;
  }

  async getMagicItem(key: string): Promise<MagicItem> {
    return this.get<MagicItem>(`/magicitems/${encodeURIComponent(key)}/`, {});
  }

  // ─── Mundane items (weapons, armor, gear) ────────────────────────────

  async listItems(opts: { name?: string; documentKey?: string; limit?: number } = {}): Promise<PageResult<Item>> {
    return this.get<PageResult<Item>>("/items/", {
      name__icontains: opts.name,
      document__key: opts.documentKey,
      limit: opts.limit ?? 25,
    });
  }
}
