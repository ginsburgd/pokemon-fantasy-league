import { eq, and, or, desc, asc, sql } from "drizzle-orm";
import { db } from "./db";
import {
  pokemon, pokemonMoves, users, leagues, leagueMembers, drafts, draftPicks,
  teamPokemon, matchups, userXp, xpTransactions, trades, activityLog,
  type Pokemon, type InsertPokemon, type PokemonMove, type InsertPokemonMove,
  type User, type InsertUser, type League, type InsertLeague,
  type LeagueMember, type Draft, type DraftPick, type TeamPokemon,
  type Matchup, type UserXp, type XpTransaction, type Trade, type ActivityLogEntry,
} from "@shared/schema";
import { hash, compare } from "./auth-utils";

export interface IStorage {
  getAllPokemon(): Promise<Pokemon[]>;
  getDraftablePokemon(): Promise<Pokemon[]>;
  getPokemonById(id: number): Promise<Pokemon | undefined>;
  insertPokemon(data: InsertPokemon): Promise<Pokemon>;
  getPokemonCount(): Promise<number>;
  getMovesForPokemon(pokemonId: number): Promise<PokemonMove[]>;
  insertPokemonMove(data: InsertPokemonMove): Promise<PokemonMove>;
  getPokemonMovesCount(): Promise<number>;

  createUser(data: InsertUser): Promise<User>;
  getUserById(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;

  createLeague(creatorId: number, data: InsertLeague): Promise<League>;
  getLeagueById(id: number): Promise<League | undefined>;
  getLeagueByInviteCode(code: string): Promise<League | undefined>;
  getUserLeagues(userId: number): Promise<League[]>;
  getLeagueMembers(leagueId: number): Promise<(LeagueMember & { username: string })[]>;
  joinLeague(leagueId: number, userId: number): Promise<LeagueMember>;
  isLeagueMember(leagueId: number, userId: number): Promise<boolean>;
  updateLeagueStatus(leagueId: number, status: string): Promise<void>;
  updateLeagueWeek(leagueId: number, week: number): Promise<void>;

  createDraft(leagueId: number, draftOrder: number[]): Promise<Draft>;
  getDraftByLeagueId(leagueId: number): Promise<Draft | undefined>;
  getDraftById(id: number): Promise<Draft | undefined>;
  makeDraftPick(draftId: number, round: number, pickNumber: number, userId: number, pokemonId: number): Promise<DraftPick>;
  getDraftPicks(draftId: number): Promise<DraftPick[]>;
  advanceDraft(draftId: number, round: number, pickIndex: number): Promise<void>;
  completeDraft(draftId: number): Promise<void>;
  isPokemonDrafted(draftId: number, pokemonId: number): Promise<boolean>;

  addTeamPokemon(leagueId: number, userId: number, pokemonId: number): Promise<TeamPokemon>;
  getUserTeam(leagueId: number, userId: number): Promise<TeamPokemon[]>;
  updateTeamPokemon(id: number, pokemonId: number): Promise<void>;
  boostTeamPokemonStat(id: number, stat: string, amount: number): Promise<void>;

  createMatchup(leagueId: number, week: number, user1Id: number, user2Id: number): Promise<Matchup>;
  getLeagueMatchups(leagueId: number, week?: number): Promise<Matchup[]>;
  getMatchupById(id: number): Promise<Matchup | undefined>;
  updateMatchupResult(id: number, winnerId: number | null, battleLog: any[]): Promise<void>;
  getUserRecord(leagueId: number, userId: number): Promise<{ wins: number; losses: number }>;

  getOrCreateUserXp(userId: number, leagueId: number): Promise<UserXp>;
  addXp(userId: number, leagueId: number, amount: number, reason: string): Promise<void>;
  deductXp(userId: number, leagueId: number, amount: number, reason: string): Promise<void>;
  getXpTransactions(userId: number, leagueId: number): Promise<XpTransaction[]>;

  createTrade(leagueId: number, proposerId: number, receiverId: number, proposerPokemonId: number, receiverPokemonId: number): Promise<Trade>;
  getTradeById(id: number): Promise<Trade | undefined>;
  getLeagueTrades(leagueId: number): Promise<Trade[]>;
  getUserPendingTrades(userId: number, leagueId: number): Promise<Trade[]>;
  updateTradeStatus(id: number, status: string): Promise<void>;
  executeTrade(trade: Trade): Promise<void>;

  addActivity(leagueId: number, userId: number | null, type: string, description: string): Promise<void>;
  getLeagueActivity(leagueId: number, limit?: number): Promise<ActivityLogEntry[]>;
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
    const result = await db.select({ count: sql<number>`count(*)` }).from(pokemon);
    return Number(result[0].count);
  }

  async getMovesForPokemon(pokemonId: number): Promise<PokemonMove[]> {
    return db.select().from(pokemonMoves).where(eq(pokemonMoves.pokemonId, pokemonId));
  }

  async insertPokemonMove(data: InsertPokemonMove): Promise<PokemonMove> {
    const [result] = await db.insert(pokemonMoves).values(data).returning();
    return result;
  }

  async getPokemonMovesCount(): Promise<number> {
    const result = await db.select({ count: sql<number>`count(*)` }).from(pokemonMoves);
    return Number(result[0].count);
  }

  async createUser(data: InsertUser): Promise<User> {
    const hashedPassword = await hash(data.password);
    const [result] = await db.insert(users).values({ ...data, password: hashedPassword }).returning();
    return result;
  }

  async getUserById(id: number): Promise<User | undefined> {
    const [result] = await db.select().from(users).where(eq(users.id, id));
    return result;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [result] = await db.select().from(users).where(eq(users.username, username));
    return result;
  }

  async createLeague(creatorId: number, data: InsertLeague): Promise<League> {
    const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const [league] = await db.insert(leagues).values({
      ...data,
      creatorId,
      inviteCode,
    }).returning();
    await db.insert(leagueMembers).values({ leagueId: league.id, userId: creatorId });
    return league;
  }

  async getLeagueById(id: number): Promise<League | undefined> {
    const [result] = await db.select().from(leagues).where(eq(leagues.id, id));
    return result;
  }

  async getLeagueByInviteCode(code: string): Promise<League | undefined> {
    const [result] = await db.select().from(leagues).where(eq(leagues.inviteCode, code.toUpperCase()));
    return result;
  }

  async getUserLeagues(userId: number): Promise<League[]> {
    const memberRows = await db.select().from(leagueMembers).where(eq(leagueMembers.userId, userId));
    if (memberRows.length === 0) return [];
    const leagueIds = memberRows.map(m => m.leagueId);
    const result = await db.select().from(leagues).where(
      sql`${leagues.id} IN (${sql.join(leagueIds.map(id => sql`${id}`), sql`, `)})`
    );
    return result;
  }

  async getLeagueMembers(leagueId: number): Promise<(LeagueMember & { username: string })[]> {
    const members = await db.select().from(leagueMembers).where(eq(leagueMembers.leagueId, leagueId));
    const result: (LeagueMember & { username: string })[] = [];
    for (const m of members) {
      const user = await this.getUserById(m.userId);
      result.push({ ...m, username: user?.username ?? "Unknown" });
    }
    return result;
  }

  async joinLeague(leagueId: number, userId: number): Promise<LeagueMember> {
    const [result] = await db.insert(leagueMembers).values({ leagueId, userId }).returning();
    return result;
  }

  async isLeagueMember(leagueId: number, userId: number): Promise<boolean> {
    const [result] = await db.select().from(leagueMembers)
      .where(and(eq(leagueMembers.leagueId, leagueId), eq(leagueMembers.userId, userId)));
    return !!result;
  }

  async updateLeagueStatus(leagueId: number, status: string): Promise<void> {
    await db.update(leagues).set({ status }).where(eq(leagues.id, leagueId));
  }

  async updateLeagueWeek(leagueId: number, week: number): Promise<void> {
    await db.update(leagues).set({ currentWeek: week }).where(eq(leagues.id, leagueId));
  }

  async createDraft(leagueId: number, draftOrder: number[]): Promise<Draft> {
    const [result] = await db.insert(drafts).values({ leagueId, draftOrder }).returning();
    return result;
  }

  async getDraftByLeagueId(leagueId: number): Promise<Draft | undefined> {
    const [result] = await db.select().from(drafts).where(eq(drafts.leagueId, leagueId));
    return result;
  }

  async getDraftById(id: number): Promise<Draft | undefined> {
    const [result] = await db.select().from(drafts).where(eq(drafts.id, id));
    return result;
  }

  async makeDraftPick(draftId: number, round: number, pickNumber: number, userId: number, pokemonId: number): Promise<DraftPick> {
    const [result] = await db.insert(draftPicks).values({ draftId, round, pickNumber, userId, pokemonId }).returning();
    return result;
  }

  async getDraftPicks(draftId: number): Promise<DraftPick[]> {
    return db.select().from(draftPicks).where(eq(draftPicks.draftId, draftId)).orderBy(draftPicks.round, draftPicks.pickNumber);
  }

  async advanceDraft(draftId: number, round: number, pickIndex: number): Promise<void> {
    await db.update(drafts).set({ currentRound: round, currentPickIndex: pickIndex }).where(eq(drafts.id, draftId));
  }

  async completeDraft(draftId: number): Promise<void> {
    await db.update(drafts).set({ status: "completed" }).where(eq(drafts.id, draftId));
  }

  async isPokemonDrafted(draftId: number, pokemonId: number): Promise<boolean> {
    const [result] = await db.select().from(draftPicks)
      .where(and(eq(draftPicks.draftId, draftId), eq(draftPicks.pokemonId, pokemonId)));
    return !!result;
  }

  async addTeamPokemon(leagueId: number, userId: number, pokemonId: number): Promise<TeamPokemon> {
    const [result] = await db.insert(teamPokemon).values({ leagueId, userId, pokemonId }).returning();
    return result;
  }

  async getUserTeam(leagueId: number, userId: number): Promise<TeamPokemon[]> {
    return db.select().from(teamPokemon)
      .where(and(eq(teamPokemon.leagueId, leagueId), eq(teamPokemon.userId, userId)));
  }

  async updateTeamPokemon(id: number, pokemonId: number): Promise<void> {
    await db.update(teamPokemon).set({ pokemonId }).where(eq(teamPokemon.id, id));
  }

  async boostTeamPokemonStat(id: number, stat: string, amount: number): Promise<void> {
    const colMap: Record<string, any> = {
      hp: teamPokemon.currentHpBoost,
      attack: teamPokemon.currentAttackBoost,
      defense: teamPokemon.currentDefenseBoost,
      specialAttack: teamPokemon.currentSpAtkBoost,
      specialDefense: teamPokemon.currentSpDefBoost,
      speed: teamPokemon.currentSpeedBoost,
    };
    const col = colMap[stat];
    if (!col) return;
    await db.update(teamPokemon).set({ [col.name]: sql`${col} + ${amount}` }).where(eq(teamPokemon.id, id));
  }

  async createMatchup(leagueId: number, week: number, user1Id: number, user2Id: number): Promise<Matchup> {
    const [result] = await db.insert(matchups).values({ leagueId, week, user1Id, user2Id }).returning();
    return result;
  }

  async getLeagueMatchups(leagueId: number, week?: number): Promise<Matchup[]> {
    if (week !== undefined) {
      return db.select().from(matchups).where(and(eq(matchups.leagueId, leagueId), eq(matchups.week, week)));
    }
    return db.select().from(matchups).where(eq(matchups.leagueId, leagueId)).orderBy(desc(matchups.week));
  }

  async getMatchupById(id: number): Promise<Matchup | undefined> {
    const [result] = await db.select().from(matchups).where(eq(matchups.id, id));
    return result;
  }

  async updateMatchupResult(id: number, winnerId: number | null, battleLog: any[]): Promise<void> {
    await db.update(matchups).set({ winnerId, battleLog, status: "completed", simulatedAt: new Date() }).where(eq(matchups.id, id));
  }

  async getUserRecord(leagueId: number, userId: number): Promise<{ wins: number; losses: number }> {
    const allMatchups = await db.select().from(matchups)
      .where(and(
        eq(matchups.leagueId, leagueId),
        eq(matchups.status, "completed"),
        or(eq(matchups.user1Id, userId), eq(matchups.user2Id, userId))
      ));
    let wins = 0, losses = 0;
    for (const m of allMatchups) {
      if (m.winnerId === userId) wins++;
      else if (m.winnerId !== null) losses++;
    }
    return { wins, losses };
  }

  async getOrCreateUserXp(userId: number, leagueId: number): Promise<UserXp> {
    const [existing] = await db.select().from(userXp)
      .where(and(eq(userXp.userId, userId), eq(userXp.leagueId, leagueId)));
    if (existing) return existing;
    const [created] = await db.insert(userXp).values({ userId, leagueId, balance: 0 }).returning();
    return created;
  }

  async addXp(userId: number, leagueId: number, amount: number, reason: string): Promise<void> {
    const xp = await this.getOrCreateUserXp(userId, leagueId);
    await db.update(userXp).set({ balance: xp.balance + amount }).where(eq(userXp.id, xp.id));
    await db.insert(xpTransactions).values({ userId, leagueId, amount, reason });
  }

  async deductXp(userId: number, leagueId: number, amount: number, reason: string): Promise<void> {
    const xp = await this.getOrCreateUserXp(userId, leagueId);
    await db.update(userXp).set({ balance: Math.max(0, xp.balance - amount) }).where(eq(userXp.id, xp.id));
    await db.insert(xpTransactions).values({ userId, leagueId, amount: -amount, reason });
  }

  async getXpTransactions(userId: number, leagueId: number): Promise<XpTransaction[]> {
    return db.select().from(xpTransactions)
      .where(and(eq(xpTransactions.userId, userId), eq(xpTransactions.leagueId, leagueId)))
      .orderBy(desc(xpTransactions.createdAt));
  }

  async createTrade(leagueId: number, proposerId: number, receiverId: number, proposerPokemonId: number, receiverPokemonId: number): Promise<Trade> {
    const [result] = await db.insert(trades).values({ leagueId, proposerId, receiverId, proposerPokemonId, receiverPokemonId }).returning();
    return result;
  }

  async getTradeById(id: number): Promise<Trade | undefined> {
    const [result] = await db.select().from(trades).where(eq(trades.id, id));
    return result;
  }

  async getLeagueTrades(leagueId: number): Promise<Trade[]> {
    return db.select().from(trades).where(eq(trades.leagueId, leagueId)).orderBy(desc(trades.createdAt));
  }

  async getUserPendingTrades(userId: number, leagueId: number): Promise<Trade[]> {
    return db.select().from(trades)
      .where(and(
        eq(trades.leagueId, leagueId),
        eq(trades.status, "pending"),
        or(eq(trades.proposerId, userId), eq(trades.receiverId, userId))
      ));
  }

  async updateTradeStatus(id: number, status: string): Promise<void> {
    await db.update(trades).set({ status }).where(eq(trades.id, id));
  }

  async executeTrade(trade: Trade): Promise<void> {
    const proposerTeam = await this.getUserTeam(trade.leagueId, trade.proposerId);
    const receiverTeam = await this.getUserTeam(trade.leagueId, trade.receiverId);
    const proposerSlot = proposerTeam.find(t => t.pokemonId === trade.proposerPokemonId);
    const receiverSlot = receiverTeam.find(t => t.pokemonId === trade.receiverPokemonId);
    if (proposerSlot && receiverSlot) {
      await this.updateTeamPokemon(proposerSlot.id, trade.receiverPokemonId);
      await this.updateTeamPokemon(receiverSlot.id, trade.proposerPokemonId);
    }
  }

  async addActivity(leagueId: number, userId: number | null, type: string, description: string): Promise<void> {
    await db.insert(activityLog).values({ leagueId, userId, type, description });
  }

  async getLeagueActivity(leagueId: number, limit = 20): Promise<ActivityLogEntry[]> {
    return db.select().from(activityLog)
      .where(eq(activityLog.leagueId, leagueId))
      .orderBy(desc(activityLog.createdAt))
      .limit(limit);
  }
}

export const storage = new DatabaseStorage();
