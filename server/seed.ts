import { db } from "./db";
import { pokemon, type InsertPokemon } from "@shared/schema";
import { log } from "./index";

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
}
