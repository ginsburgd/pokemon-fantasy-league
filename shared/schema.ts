import { pgTable, text, varchar, integer, boolean, serial } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const pokemon = pgTable("pokemon", {
  id: integer("id").primaryKey(),
  name: text("name").notNull(),
  hp: integer("hp").notNull(),
  attack: integer("attack").notNull(),
  defense: integer("defense").notNull(),
  specialAttack: integer("special_attack").notNull(),
  specialDefense: integer("special_defense").notNull(),
  speed: integer("speed").notNull(),
  artworkUrl: text("artwork_url").notNull(),
  evolutionStage: integer("evolution_stage").notNull().default(1),
  evolvesToId: integer("evolves_to_id"),
  evolvesFromId: integer("evolves_from_id"),
  isDraftable: boolean("is_draftable").notNull().default(false),
  isLegendary: boolean("is_legendary").notNull().default(false),
  primaryType: text("primary_type").notNull(),
  secondaryType: text("secondary_type"),
});

export const insertPokemonSchema = createInsertSchema(pokemon);
export type InsertPokemon = z.infer<typeof insertPokemonSchema>;
export type Pokemon = typeof pokemon.$inferSelect;

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
