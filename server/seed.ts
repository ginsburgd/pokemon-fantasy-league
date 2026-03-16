import { db } from "./db";
import { pokemon, pokemonMoves, type InsertPokemon, type InsertPokemonMove } from "@shared/schema";
import { log } from "./index";
import { sql } from "drizzle-orm";

const LEGENDARY_IDS = [144, 145, 146, 150, 151];

interface PokeApiPokemon {
  id: number;
  name: string;
  stats: { base_stat: number; stat: { name: string } }[];
  sprites: { other: { "official-artwork": { front_default: string } } };
  types: { type: { name: string } }[];
}

interface PokeApiSpecies {
  evolution_chain: { url: string };
}

interface EvolutionChain {
  chain: EvolutionNode;
}

interface EvolutionNode {
  species: { name: string; url: string };
  evolves_to: EvolutionNode[];
}

function getStatValue(stats: PokeApiPokemon["stats"], statName: string): number {
  return stats.find((s) => s.stat.name === statName)?.base_stat ?? 0;
}

function parseSpeciesId(url: string): number {
  const parts = url.replace(/\/$/, "").split("/");
  return parseInt(parts[parts.length - 1], 10);
}

function flattenChain(
  node: EvolutionNode,
  stage: number,
  parentId: number | null,
  result: Map<number, { stage: number; evolvesFromId: number | null; evolvesToIds: number[] }>
) {
  const id = parseSpeciesId(node.species.url);
  const isGen1 = id >= 1 && id <= 151;
  const gen1ParentId = isGen1 ? id : parentId;
  const nextStage = isGen1 ? stage + 1 : stage;

  if (isGen1) {
    const evolvesFrom = parentId !== null && parentId >= 1 && parentId <= 151 ? parentId : null;
    const entry = { stage, evolvesFromId: evolvesFrom, evolvesToIds: [] as number[] };
    result.set(id, entry);

    if (evolvesFrom !== null) {
      const parent = result.get(evolvesFrom);
      if (parent) parent.evolvesToIds.push(id);
    }
  }

  for (const child of node.evolves_to) {
    flattenChain(child, nextStage, gen1ParentId, result);
  }
}

async function fetchWithRetry(url: string, retries = 3): Promise<any> {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (i === retries - 1) throw err;
      await new Promise((r) => setTimeout(r, 500 * (i + 1)));
    }
  }
}

export async function seedPokemonData(): Promise<void> {
  const existingCount = await db.select().from(pokemon);
  if (existingCount.length >= 151) {
    log("Pokemon data already seeded (151 found), skipping.", "seed");
    return;
  }

  log("Starting Pokemon data ingestion from PokeAPI...", "seed");

  const evolutionMap = new Map<number, { stage: number; evolvesFromId: number | null; evolvesToIds: number[] }>();

  const speciesPromises: Promise<void>[] = [];
  const chainUrls = new Set<string>();

  for (let i = 1; i <= 151; i++) {
    speciesPromises.push(
      (async () => {
        const species: PokeApiSpecies = await fetchWithRetry(`https://pokeapi.co/api/v2/pokemon-species/${i}`);
        chainUrls.add(species.evolution_chain.url);
      })()
    );
  }

  log("Fetching species data...", "seed");
  const batchSize = 20;
  for (let i = 0; i < speciesPromises.length; i += batchSize) {
    await Promise.all(speciesPromises.slice(i, i + batchSize));
  }

  log(`Fetching ${chainUrls.size} evolution chains...`, "seed");
  for (const url of chainUrls) {
    const chain: EvolutionChain = await fetchWithRetry(url);
    flattenChain(chain.chain, 1, null, evolutionMap);
  }

  log("Fetching Pokemon data...", "seed");
  const pokemonDataPromises: Promise<InsertPokemon>[] = [];

  for (let i = 1; i <= 151; i++) {
    pokemonDataPromises.push(
      (async () => {
        const data: PokeApiPokemon = await fetchWithRetry(`https://pokeapi.co/api/v2/pokemon/${i}`);
        const evo = evolutionMap.get(i);
        const stage = evo?.stage ?? 1;
        const isLegendary = LEGENDARY_IDS.includes(i);
        const isDraftable = stage === 1 && !isLegendary;

        return {
          id: data.id,
          name: data.name.charAt(0).toUpperCase() + data.name.slice(1),
          hp: getStatValue(data.stats, "hp"),
          attack: getStatValue(data.stats, "attack"),
          defense: getStatValue(data.stats, "defense"),
          specialAttack: getStatValue(data.stats, "special-attack"),
          specialDefense: getStatValue(data.stats, "special-defense"),
          speed: getStatValue(data.stats, "speed"),
          artworkUrl: data.sprites.other["official-artwork"].front_default,
          evolutionStage: stage,
          evolvesToId: evo?.evolvesToIds[0] ?? null,
          evolvesFromId: evo?.evolvesFromId ?? null,
          isDraftable,
          isLegendary,
          primaryType: data.types[0]?.type.name ?? "normal",
          secondaryType: data.types[1]?.type.name ?? null,
        } as InsertPokemon;
      })()
    );
  }

  const allPokemon: InsertPokemon[] = [];
  for (let i = 0; i < pokemonDataPromises.length; i += batchSize) {
    const batch = await Promise.all(pokemonDataPromises.slice(i, i + batchSize));
    allPokemon.push(...batch);
  }

  log("Inserting Pokemon into database...", "seed");
  await db.delete(pokemon);
  for (let i = 0; i < allPokemon.length; i += 50) {
    await db.insert(pokemon).values(allPokemon.slice(i, i + 50));
  }

  log(`Successfully seeded ${allPokemon.length} Pokemon!`, "seed");

  await seedPokemonMoves();
}

async function seedPokemonMoves(): Promise<void> {
  const result = await db.select({ count: sql<number>`count(*)` }).from(pokemonMoves);
  if (Number(result[0].count) > 0) {
    log("Pokemon moves already seeded, skipping.", "seed");
    return;
  }

  log("Seeding Pokemon moves from PokeAPI...", "seed");

  const draftable = await db.select().from(pokemon);
  const allPokemonIds = draftable.map(p => p.id);

  const GBA_MOVES = new Set([
    "tackle", "scratch", "pound", "headbutt", "body-slam", "take-down", "quick-attack",
    "ember", "flamethrower", "fire-blast", "fire-punch", "fire-spin",
    "water-gun", "surf", "hydro-pump", "bubble-beam", "water-pulse",
    "thunderbolt", "thunder", "thunder-punch", "thunder-shock", "thunder-wave",
    "vine-whip", "razor-leaf", "solar-beam", "mega-drain", "giga-drain", "leech-seed",
    "ice-beam", "blizzard", "ice-punch", "icy-wind", "aurora-beam",
    "psychic", "confusion", "psybeam", "hypnosis", "dream-eater",
    "earthquake", "dig", "mud-slap", "magnitude", "earth-power",
    "fly", "aerial-ace", "wing-attack", "air-slash", "drill-peck",
    "rock-slide", "rock-throw", "stone-edge", "ancient-power",
    "shadow-ball", "night-shade", "lick", "shadow-punch",
    "dragon-claw", "dragon-rage", "outrage", "dragon-breath",
    "cross-chop", "karate-chop", "low-kick", "brick-break", "seismic-toss",
    "sludge-bomb", "sludge", "poison-sting", "acid", "toxic",
    "x-scissor", "pin-missile", "signal-beam", "megahorn", "fury-cutter",
    "bite", "crunch", "pursuit", "faint-attack",
    "iron-tail", "metal-claw", "flash-cannon",
    "slash", "strength", "hyper-beam", "return", "facade", "swift",
    "double-edge", "mega-kick", "mega-punch", "tri-attack", "self-destruct", "explosion",
    "sing", "sleep-powder", "stun-spore", "disable", "supersonic",
    "swords-dance", "agility", "amnesia", "barrier", "harden",
    "rest", "recover", "soft-boiled", "moonlight", "synthesis",
    "double-team", "minimize", "substitute", "protect", "detect",
    "reflect", "light-screen", "safeguard",
    "metronome", "transform", "mimic", "encore",
    "poison-powder", "confuse-ray", "will-o-wisp", "glare",
  ]);

  for (let i = 0; i < allPokemonIds.length; i++) {
    const pokeId = allPokemonIds[i];
    try {
      const data = await fetchWithRetry(`https://pokeapi.co/api/v2/pokemon/${pokeId}`);
      const moveData: any[] = data.moves || [];

      const validMoves: InsertPokemonMove[] = [];

      for (const m of moveData) {
        const moveName = m.move.name;
        if (!GBA_MOVES.has(moveName)) continue;
        if (validMoves.length >= 8) break;

        try {
          const moveDetail = await fetchWithRetry(m.move.url);
          validMoves.push({
            pokemonId: pokeId,
            moveName: moveName.split("-").map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "),
            moveType: moveDetail.type?.name || "normal",
            power: moveDetail.power || null,
            accuracy: moveDetail.accuracy || null,
            damageClass: moveDetail.damage_class?.name || "physical",
          });
        } catch {
          continue;
        }
      }

      if (validMoves.length < 4) {
        for (const m of moveData) {
          if (validMoves.length >= 4) break;
          const moveName = m.move.name;
          if (validMoves.some(v => v.moveName === moveName.split("-").map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "))) continue;
          try {
            const moveDetail = await fetchWithRetry(m.move.url);
            if (!moveDetail.power || moveDetail.power === 0) continue;
            validMoves.push({
              pokemonId: pokeId,
              moveName: moveName.split("-").map((w: string) => w.charAt(0).toUpperCase() + w.slice(1)).join(" "),
              moveType: moveDetail.type?.name || "normal",
              power: moveDetail.power,
              accuracy: moveDetail.accuracy || 100,
              damageClass: moveDetail.damage_class?.name || "physical",
            });
          } catch {
            continue;
          }
        }
      }

      if (validMoves.length === 0) {
        const poke = draftable.find(p => p.id === pokeId);
        validMoves.push({
          pokemonId: pokeId,
          moveName: "Tackle",
          moveType: poke?.primaryType || "normal",
          power: 40,
          accuracy: 100,
          damageClass: "physical",
        });
      }

      const finalMoves = validMoves.slice(0, 4);
      for (const move of finalMoves) {
        await db.insert(pokemonMoves).values(move);
      }

      if ((i + 1) % 20 === 0) {
        log(`Seeded moves for ${i + 1}/${allPokemonIds.length} Pokemon...`, "seed");
      }
    } catch (err) {
      log(`Failed to seed moves for Pokemon ${pokeId}: ${err}`, "seed");
    }
  }

  const finalCount = await db.select({ count: sql<number>`count(*)` }).from(pokemonMoves);
  log(`Successfully seeded ${Number(finalCount[0].count)} Pokemon moves!`, "seed");
}
