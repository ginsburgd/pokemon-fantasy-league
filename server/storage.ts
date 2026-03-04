import { eq } from "drizzle-orm";
import { db } from "./db";
import { pokemon, type Pokemon, type InsertPokemon } from "@shared/schema";

export interface IStorage {
  getAllPokemon(): Promise<Pokemon[]>;
  getDraftablePokemon(): Promise<Pokemon[]>;
  getPokemonById(id: number): Promise<Pokemon | undefined>;
  insertPokemon(data: InsertPokemon): Promise<Pokemon>;
  getPokemonCount(): Promise<number>;
}

export class DatabaseStorage implements IStorage {
  async getAllPokemon(): Promise<Pokemon[]> {
    return db.select().from(pokemon).orderBy(pokemon.id);
  }

  async getDraftablePokemon(): Promise<Pokemon[]> {
    return db.select().from(pokemon).where(eq(pokemon.isDraftable, true)).orderBy(pokemon.id);
  }

  async getPokemonById(id: number): Promise<Pokemon | undefined> {
    const [result] = await db.select().from(pokemon).where(eq(pokemon.id, id));
    return result;
  }

  async insertPokemon(data: InsertPokemon): Promise<Pokemon> {
    const [result] = await db.insert(pokemon).values(data).returning();
    return result;
  }

  async getPokemonCount(): Promise<number> {
    const result = await db.select().from(pokemon);
    return result.length;
  }
}

export const storage = new DatabaseStorage();
