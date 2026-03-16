import { pgTable, text, integer, boolean, serial, timestamp, jsonb } from "drizzle-orm/pg-core";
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

export const pokemonMoves = pgTable("pokemon_moves", {
  id: serial("id").primaryKey(),
  pokemonId: integer("pokemon_id").notNull(),
  moveName: text("move_name").notNull(),
  moveType: text("move_type").notNull(),
  power: integer("power"),
  accuracy: integer("accuracy"),
  damageClass: text("damage_class").notNull(),
});

export const insertPokemonMoveSchema = createInsertSchema(pokemonMoves).omit({ id: true });
export type InsertPokemonMove = z.infer<typeof insertPokemonMoveSchema>;
export type PokemonMove = typeof pokemonMoves.$inferSelect;

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

export const leagues = pgTable("leagues", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  inviteCode: text("invite_code").notNull().unique(),
  creatorId: integer("creator_id").notNull(),
  maxPlayers: integer("max_players").notNull().default(4),
  status: text("status").notNull().default("waiting"),
  currentWeek: integer("current_week").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertLeagueSchema = createInsertSchema(leagues).pick({
  name: true,
  maxPlayers: true,
});
export type InsertLeague = z.infer<typeof insertLeagueSchema>;
export type League = typeof leagues.$inferSelect;

export const leagueMembers = pgTable("league_members", {
  id: serial("id").primaryKey(),
  leagueId: integer("league_id").notNull(),
  userId: integer("user_id").notNull(),
  joinedAt: timestamp("joined_at").defaultNow(),
});

export type LeagueMember = typeof leagueMembers.$inferSelect;

export const drafts = pgTable("drafts", {
  id: serial("id").primaryKey(),
  leagueId: integer("league_id").notNull(),
  status: text("status").notNull().default("in_progress"),
  currentRound: integer("current_round").notNull().default(1),
  currentPickIndex: integer("current_pick_index").notNull().default(0),
  draftOrder: jsonb("draft_order").$type<number[]>().notNull(),
  totalRounds: integer("total_rounds").notNull().default(6),
  createdAt: timestamp("created_at").defaultNow(),
});

export type Draft = typeof drafts.$inferSelect;

export const draftPicks = pgTable("draft_picks", {
  id: serial("id").primaryKey(),
  draftId: integer("draft_id").notNull(),
  round: integer("round").notNull(),
  pickNumber: integer("pick_number").notNull(),
  userId: integer("user_id").notNull(),
  pokemonId: integer("pokemon_id").notNull(),
  pickedAt: timestamp("picked_at").defaultNow(),
});

export type DraftPick = typeof draftPicks.$inferSelect;

export const teamPokemon = pgTable("team_pokemon", {
  id: serial("id").primaryKey(),
  leagueId: integer("league_id").notNull(),
  userId: integer("user_id").notNull(),
  pokemonId: integer("pokemon_id").notNull(),
  currentHpBoost: integer("current_hp_boost").notNull().default(0),
  currentAttackBoost: integer("current_attack_boost").notNull().default(0),
  currentDefenseBoost: integer("current_defense_boost").notNull().default(0),
  currentSpAtkBoost: integer("current_sp_atk_boost").notNull().default(0),
  currentSpDefBoost: integer("current_sp_def_boost").notNull().default(0),
  currentSpeedBoost: integer("current_speed_boost").notNull().default(0),
});

export type TeamPokemon = typeof teamPokemon.$inferSelect;

export const matchups = pgTable("matchups", {
  id: serial("id").primaryKey(),
  leagueId: integer("league_id").notNull(),
  week: integer("week").notNull(),
  user1Id: integer("user1_id").notNull(),
  user2Id: integer("user2_id").notNull(),
  winnerId: integer("winner_id"),
  battleLog: jsonb("battle_log").$type<any[]>(),
  status: text("status").notNull().default("pending"),
  simulatedAt: timestamp("simulated_at"),
});

export type Matchup = typeof matchups.$inferSelect;

export const userXp = pgTable("user_xp", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  leagueId: integer("league_id").notNull(),
  balance: integer("balance").notNull().default(0),
});

export type UserXp = typeof userXp.$inferSelect;

export const xpTransactions = pgTable("xp_transactions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  leagueId: integer("league_id").notNull(),
  amount: integer("amount").notNull(),
  reason: text("reason").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export type XpTransaction = typeof xpTransactions.$inferSelect;

export const trades = pgTable("trades", {
  id: serial("id").primaryKey(),
  leagueId: integer("league_id").notNull(),
  proposerId: integer("proposer_id").notNull(),
  receiverId: integer("receiver_id").notNull(),
  proposerPokemonId: integer("proposer_pokemon_id").notNull(),
  receiverPokemonId: integer("receiver_pokemon_id").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at").defaultNow(),
});

export type Trade = typeof trades.$inferSelect;

export const activityLog = pgTable("activity_log", {
  id: serial("id").primaryKey(),
  leagueId: integer("league_id").notNull(),
  userId: integer("user_id"),
  type: text("type").notNull(),
  description: text("description").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export type ActivityLogEntry = typeof activityLog.$inferSelect;
