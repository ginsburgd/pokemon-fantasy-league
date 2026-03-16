import type { Express, Request, Response, NextFunction } from "express";
import { type Server } from "http";
import { storage } from "./storage";
import { seedPokemonData } from "./seed";
import { compare } from "./auth-utils";
import { simulateBattle } from "./battle-engine";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { pool } from "./db";

declare module "express-session" {
  interface SessionData {
    userId: number;
  }
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.session.userId) {
    return res.status(401).json({ message: "Not authenticated" });
  }
  next();
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  const PgStore = connectPgSimple(session);
  app.use(session({
    store: new PgStore({ pool, createTableIfMissing: true }),
    secret: process.env.SESSION_SECRET || "pokemon-league-secret-key",
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 30 * 24 * 60 * 60 * 1000 },
  }));

  await seedPokemonData();

  app.post("/api/auth/register", async (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) return res.status(400).json({ message: "Username and password required" });
      if (username.length < 3) return res.status(400).json({ message: "Username must be at least 3 characters" });
      if (password.length < 4) return res.status(400).json({ message: "Password must be at least 4 characters" });
      const existing = await storage.getUserByUsername(username);
      if (existing) return res.status(400).json({ message: "Username already taken" });
      const user = await storage.createUser({ username, password });
      req.session.userId = user.id;
      res.json({ id: user.id, username: user.username });
    } catch (error) {
      res.status(500).json({ message: "Registration failed" });
    }
  });

  app.post("/api/auth/login", async (req, res) => {
    try {
      const { username, password } = req.body;
      if (!username || !password) return res.status(400).json({ message: "Username and password required" });
      const user = await storage.getUserByUsername(username);
      if (!user) return res.status(401).json({ message: "Invalid credentials" });
      const valid = await compare(password, user.password);
      if (!valid) return res.status(401).json({ message: "Invalid credentials" });
      req.session.userId = user.id;
      res.json({ id: user.id, username: user.username });
    } catch (error) {
      res.status(500).json({ message: "Login failed" });
    }
  });

  app.post("/api/auth/logout", (req, res) => {
    req.session.destroy(() => {
      res.json({ message: "Logged out" });
    });
  });

  app.get("/api/auth/me", (req, res) => {
    if (!req.session.userId) return res.status(401).json({ message: "Not authenticated" });
    storage.getUserById(req.session.userId).then(user => {
      if (!user) return res.status(401).json({ message: "User not found" });
      res.json({ id: user.id, username: user.username });
    });
  });

  app.get("/api/pokedex", async (_req, res) => {
    try { res.json(await storage.getAllPokemon()); }
    catch { res.status(500).json({ message: "Failed to fetch Pokedex data" }); }
  });

  app.get("/api/draftable", async (_req, res) => {
    try { res.json(await storage.getDraftablePokemon()); }
    catch { res.status(500).json({ message: "Failed to fetch draftable Pokemon" }); }
  });

  app.get("/api/pokemon/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) return res.status(400).json({ message: "Invalid Pokemon ID" });
      const p = await storage.getPokemonById(id);
      if (!p) return res.status(404).json({ message: "Pokemon not found" });
      const moves = await storage.getMovesForPokemon(id);
      res.json({ ...p, moves });
    } catch { res.status(500).json({ message: "Failed to fetch Pokemon" }); }
  });

  app.post("/api/leagues", requireAuth, async (req, res) => {
    try {
      const { name, maxPlayers } = req.body;
      if (!name) return res.status(400).json({ message: "League name required" });
      const league = await storage.createLeague(req.session.userId!, { name, maxPlayers: maxPlayers || 4 });
      await storage.addActivity(league.id, req.session.userId!, "league", `League "${name}" was created`);
      res.json(league);
    } catch { res.status(500).json({ message: "Failed to create league" }); }
  });

  app.get("/api/leagues", requireAuth, async (req, res) => {
    try { res.json(await storage.getUserLeagues(req.session.userId!)); }
    catch { res.status(500).json({ message: "Failed to fetch leagues" }); }
  });

  app.get("/api/leagues/:id", requireAuth, async (req, res) => {
    try {
      const league = await storage.getLeagueById(parseInt(req.params.id));
      if (!league) return res.status(404).json({ message: "League not found" });
      const members = await storage.getLeagueMembers(league.id);
      res.json({ ...league, members });
    } catch { res.status(500).json({ message: "Failed to fetch league" }); }
  });

  app.post("/api/leagues/join", requireAuth, async (req, res) => {
    try {
      const { inviteCode } = req.body;
      if (!inviteCode) return res.status(400).json({ message: "Invite code required" });
      const league = await storage.getLeagueByInviteCode(inviteCode);
      if (!league) return res.status(404).json({ message: "League not found" });
      if (league.status !== "waiting") return res.status(400).json({ message: "League is not accepting members" });
      const isMember = await storage.isLeagueMember(league.id, req.session.userId!);
      if (isMember) return res.status(400).json({ message: "Already a member" });
      const members = await storage.getLeagueMembers(league.id);
      if (members.length >= league.maxPlayers) return res.status(400).json({ message: "League is full" });
      await storage.joinLeague(league.id, req.session.userId!);
      const user = await storage.getUserById(req.session.userId!);
      await storage.addActivity(league.id, req.session.userId!, "league", `${user?.username} joined the league`);
      res.json(league);
    } catch { res.status(500).json({ message: "Failed to join league" }); }
  });

  app.post("/api/leagues/:id/start-draft", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      const league = await storage.getLeagueById(leagueId);
      if (!league) return res.status(404).json({ message: "League not found" });
      if (league.creatorId !== req.session.userId) return res.status(403).json({ message: "Only the creator can start the draft" });
      if (league.status !== "waiting") return res.status(400).json({ message: "Draft already started" });
      const members = await storage.getLeagueMembers(leagueId);
      if (members.length < 2) return res.status(400).json({ message: "Need at least 2 players" });
      const order = members.map(m => m.userId).sort(() => Math.random() - 0.5);
      const draft = await storage.createDraft(leagueId, order);
      await storage.updateLeagueStatus(leagueId, "drafting");
      await storage.addActivity(leagueId, null, "draft", "The draft has begun!");
      res.json(draft);
    } catch { res.status(500).json({ message: "Failed to start draft" }); }
  });

  app.get("/api/leagues/:id/draft", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      const draft = await storage.getDraftByLeagueId(leagueId);
      if (!draft) return res.status(404).json({ message: "No draft found" });
      const picks = await storage.getDraftPicks(draft.id);
      const members = await storage.getLeagueMembers(leagueId);
      const order = draft.draftOrder as number[];
      const numPlayers = order.length;
      const isEvenRound = draft.currentRound % 2 === 0;
      const currentUserId = isEvenRound ? order[numPlayers - 1 - draft.currentPickIndex] : order[draft.currentPickIndex];
      res.json({ ...draft, picks, members, currentUserId });
    } catch { res.status(500).json({ message: "Failed to fetch draft" }); }
  });

  app.post("/api/leagues/:id/draft/pick", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      const { pokemonId } = req.body;
      const draft = await storage.getDraftByLeagueId(leagueId);
      if (!draft || draft.status !== "in_progress") return res.status(400).json({ message: "No active draft" });
      const order = draft.draftOrder as number[];
      const numPlayers = order.length;
      const isEvenRound = draft.currentRound % 2 === 0;
      const currentUserId = isEvenRound ? order[numPlayers - 1 - draft.currentPickIndex] : order[draft.currentPickIndex];
      if (currentUserId !== req.session.userId) return res.status(403).json({ message: "Not your turn" });
      const alreadyPicked = await storage.isPokemonDrafted(draft.id, pokemonId);
      if (alreadyPicked) return res.status(400).json({ message: "Pokemon already drafted" });
      const poke = await storage.getPokemonById(pokemonId);
      if (!poke || !poke.isDraftable) return res.status(400).json({ message: "Pokemon not draftable" });
      const pickNumber = (draft.currentRound - 1) * numPlayers + draft.currentPickIndex;
      await storage.makeDraftPick(draft.id, draft.currentRound, pickNumber, req.session.userId!, pokemonId);
      await storage.addTeamPokemon(leagueId, req.session.userId!, pokemonId);
      const user = await storage.getUserById(req.session.userId!);
      await storage.addActivity(leagueId, req.session.userId!, "draft", `${user?.username} drafted ${poke.name}!`);

      let nextPickIndex = draft.currentPickIndex + 1;
      let nextRound = draft.currentRound;
      if (nextPickIndex >= numPlayers) {
        nextPickIndex = 0;
        nextRound++;
      }
      if (nextRound > draft.totalRounds) {
        await storage.completeDraft(draft.id);
        await storage.updateLeagueStatus(leagueId, "active");
        await storage.addActivity(leagueId, null, "draft", "The draft is complete! The season begins!");
        for (const uid of order) {
          await storage.getOrCreateUserXp(uid, leagueId);
        }
      } else {
        await storage.advanceDraft(draft.id, nextRound, nextPickIndex);
      }
      res.json({ success: true });
    } catch (e: any) { res.status(500).json({ message: "Failed to make pick: " + e.message }); }
  });

  app.get("/api/leagues/:id/team", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      const userId = req.query.userId ? parseInt(req.query.userId as string) : req.session.userId!;
      const team = await storage.getUserTeam(leagueId, userId);
      const result = [];
      for (const t of team) {
        const p = await storage.getPokemonById(t.pokemonId);
        const moves = await storage.getMovesForPokemon(t.pokemonId);
        result.push({ ...t, pokemon: p, moves });
      }
      res.json(result);
    } catch { res.status(500).json({ message: "Failed to fetch team" }); }
  });

  app.post("/api/leagues/:id/simulate-week", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      const league = await storage.getLeagueById(leagueId);
      if (!league || league.status !== "active") return res.status(400).json({ message: "League not active" });
      if (league.creatorId !== req.session.userId) return res.status(403).json({ message: "Only creator can simulate" });
      const week = league.currentWeek + 1;
      const members = await storage.getLeagueMembers(leagueId);
      const userIds = members.map(m => m.userId);

      const pairs: [number, number][] = [];
      for (let i = 0; i < userIds.length; i++) {
        for (let j = i + 1; j < userIds.length; j++) {
          const existingMatchups = await storage.getLeagueMatchups(leagueId, week);
          const alreadyPaired = existingMatchups.some(m =>
            (m.user1Id === userIds[i] && m.user2Id === userIds[j]) ||
            (m.user1Id === userIds[j] && m.user2Id === userIds[i])
          );
          if (!alreadyPaired) pairs.push([userIds[i], userIds[j]]);
        }
      }

      const roundPairs = pairs.slice(0, Math.floor(userIds.length / 2));

      for (const [u1, u2] of roundPairs) {
        const matchup = await storage.createMatchup(leagueId, week, u1, u2);
        const team1Raw = await storage.getUserTeam(leagueId, u1);
        const team2Raw = await storage.getUserTeam(leagueId, u2);

        const team1 = [];
        for (const t of team1Raw) {
          const p = await storage.getPokemonById(t.pokemonId);
          const moves = await storage.getMovesForPokemon(t.pokemonId);
          if (p) team1.push({
            pokemon: p, moves,
            boosts: { attack: t.currentAttackBoost, defense: t.currentDefenseBoost, spAtk: t.currentSpAtkBoost, spDef: t.currentSpDefBoost, speed: t.currentSpeedBoost, hp: t.currentHpBoost },
          });
        }

        const team2 = [];
        for (const t of team2Raw) {
          const p = await storage.getPokemonById(t.pokemonId);
          const moves = await storage.getMovesForPokemon(t.pokemonId);
          if (p) team2.push({
            pokemon: p, moves,
            boosts: { attack: t.currentAttackBoost, defense: t.currentDefenseBoost, spAtk: t.currentSpAtkBoost, spDef: t.currentSpDefBoost, speed: t.currentSpeedBoost, hp: t.currentHpBoost },
          });
        }

        const result = simulateBattle(team1, team2);
        const winnerId = result.winner === "team1" ? u1 : result.winner === "team2" ? u2 : null;
        await storage.updateMatchupResult(matchup.id, winnerId, result.log);

        const user1 = await storage.getUserById(u1);
        const user2 = await storage.getUserById(u2);
        const winnerName = winnerId ? (winnerId === u1 ? user1?.username : user2?.username) : "Draw";
        await storage.addActivity(leagueId, null, "battle", `Week ${week}: ${user1?.username} vs ${user2?.username} - ${winnerName === "Draw" ? "Draw!" : winnerName + " wins!"}`);
      }

      const standings: { userId: number; wins: number; losses: number }[] = [];
      for (const uid of userIds) {
        const record = await storage.getUserRecord(leagueId, uid);
        standings.push({ userId: uid, ...record });
      }
      standings.sort((a, b) => b.wins - a.wins);

      const totalPlayers = standings.length;
      for (let i = 0; i < standings.length; i++) {
        const rank = i + 1;
        const baseXp = 50;
        const bonusXp = Math.floor((rank / totalPlayers) * 100);
        const totalXp = baseXp + bonusXp;
        await storage.addXp(standings[i].userId, leagueId, totalXp, `Week ${week} XP (Rank ${rank}/${totalPlayers})`);
      }

      await storage.updateLeagueWeek(leagueId, week);
      res.json({ week, matchups: roundPairs.length });
    } catch (e: any) { res.status(500).json({ message: "Failed to simulate: " + e.message }); }
  });

  app.get("/api/leagues/:id/matchups", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      const week = req.query.week ? parseInt(req.query.week as string) : undefined;
      const matchupList = await storage.getLeagueMatchups(leagueId, week);
      const result = [];
      for (const m of matchupList) {
        const u1 = await storage.getUserById(m.user1Id);
        const u2 = await storage.getUserById(m.user2Id);
        const winner = m.winnerId ? await storage.getUserById(m.winnerId) : null;
        result.push({ ...m, user1Name: u1?.username, user2Name: u2?.username, winnerName: winner?.username ?? null });
      }
      res.json(result);
    } catch { res.status(500).json({ message: "Failed to fetch matchups" }); }
  });

  app.get("/api/leagues/:id/matchups/:matchupId", requireAuth, async (req, res) => {
    try {
      const matchup = await storage.getMatchupById(parseInt(req.params.matchupId));
      if (!matchup) return res.status(404).json({ message: "Matchup not found" });
      const u1 = await storage.getUserById(matchup.user1Id);
      const u2 = await storage.getUserById(matchup.user2Id);
      res.json({ ...matchup, user1Name: u1?.username, user2Name: u2?.username });
    } catch { res.status(500).json({ message: "Failed to fetch matchup" }); }
  });

  app.get("/api/leagues/:id/standings", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      const members = await storage.getLeagueMembers(leagueId);
      const standings = [];
      for (const m of members) {
        const record = await storage.getUserRecord(leagueId, m.userId);
        const xp = await storage.getOrCreateUserXp(m.userId, leagueId);
        const team = await storage.getUserTeam(leagueId, m.userId);
        let totalStats = 0;
        for (const t of team) {
          const p = await storage.getPokemonById(t.pokemonId);
          if (p) totalStats += p.hp + p.attack + p.defense + p.specialAttack + p.specialDefense + p.speed + t.currentHpBoost + t.currentAttackBoost + t.currentDefenseBoost + t.currentSpAtkBoost + t.currentSpDefBoost + t.currentSpeedBoost;
        }
        standings.push({ userId: m.userId, username: m.username, ...record, xpBalance: xp.balance, totalStats, teamSize: team.length });
      }
      standings.sort((a, b) => b.wins - a.wins || a.losses - b.losses);
      res.json(standings);
    } catch { res.status(500).json({ message: "Failed to fetch standings" }); }
  });

  app.get("/api/leagues/:id/xp", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      const xp = await storage.getOrCreateUserXp(req.session.userId!, leagueId);
      const transactions = await storage.getXpTransactions(req.session.userId!, leagueId);
      res.json({ balance: xp.balance, transactions });
    } catch { res.status(500).json({ message: "Failed to fetch XP" }); }
  });

  app.post("/api/leagues/:id/evolve", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      const { teamPokemonId } = req.body;
      const team = await storage.getUserTeam(leagueId, req.session.userId!);
      const slot = team.find(t => t.id === teamPokemonId);
      if (!slot) return res.status(404).json({ message: "Pokemon not on your team" });
      const currentPoke = await storage.getPokemonById(slot.pokemonId);
      if (!currentPoke || !currentPoke.evolvesToId) return res.status(400).json({ message: "Pokemon cannot evolve" });
      const evolvedPoke = await storage.getPokemonById(currentPoke.evolvesToId);
      if (!evolvedPoke) return res.status(400).json({ message: "Evolution not found" });
      const cost = currentPoke.evolutionStage === 1 ? 100 : 200;
      const xp = await storage.getOrCreateUserXp(req.session.userId!, leagueId);
      if (xp.balance < cost) return res.status(400).json({ message: `Need ${cost} XP, you have ${xp.balance}` });
      await storage.deductXp(req.session.userId!, leagueId, cost, `Evolved ${currentPoke.name} to ${evolvedPoke.name}`);
      await storage.updateTeamPokemon(slot.id, evolvedPoke.id);
      const user = await storage.getUserById(req.session.userId!);
      await storage.addActivity(leagueId, req.session.userId!, "evolution", `${user?.username}'s ${currentPoke.name} evolved into ${evolvedPoke.name}!`);
      res.json({ success: true, evolved: evolvedPoke.name });
    } catch { res.status(500).json({ message: "Failed to evolve" }); }
  });

  app.post("/api/leagues/:id/boost-stat", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      const { teamPokemonId, stat } = req.body;
      const validStats = ["hp", "attack", "defense", "specialAttack", "specialDefense", "speed"];
      if (!validStats.includes(stat)) return res.status(400).json({ message: "Invalid stat" });
      const team = await storage.getUserTeam(leagueId, req.session.userId!);
      const slot = team.find(t => t.id === teamPokemonId);
      if (!slot) return res.status(404).json({ message: "Pokemon not on your team" });
      const cost = 30;
      const xp = await storage.getOrCreateUserXp(req.session.userId!, leagueId);
      if (xp.balance < cost) return res.status(400).json({ message: `Need ${cost} XP, you have ${xp.balance}` });
      await storage.deductXp(req.session.userId!, leagueId, cost, `Boosted ${stat} on team Pokemon`);
      await storage.boostTeamPokemonStat(slot.id, stat, 5);
      res.json({ success: true });
    } catch { res.status(500).json({ message: "Failed to boost stat" }); }
  });

  app.post("/api/leagues/:id/trades", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      const { receiverId, proposerPokemonId, receiverPokemonId } = req.body;
      if (receiverId === req.session.userId) return res.status(400).json({ message: "Can't trade with yourself" });
      const trade = await storage.createTrade(leagueId, req.session.userId!, receiverId, proposerPokemonId, receiverPokemonId);
      const user = await storage.getUserById(req.session.userId!);
      const receiver = await storage.getUserById(receiverId);
      await storage.addActivity(leagueId, req.session.userId!, "trade", `${user?.username} proposed a trade to ${receiver?.username}`);
      res.json(trade);
    } catch { res.status(500).json({ message: "Failed to create trade" }); }
  });

  app.get("/api/leagues/:id/trades", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      const tradeList = await storage.getLeagueTrades(leagueId);
      const result = [];
      for (const t of tradeList) {
        const proposer = await storage.getUserById(t.proposerId);
        const receiver = await storage.getUserById(t.receiverId);
        const pPoke = await storage.getPokemonById(t.proposerPokemonId);
        const rPoke = await storage.getPokemonById(t.receiverPokemonId);
        result.push({
          ...t,
          proposerName: proposer?.username,
          receiverName: receiver?.username,
          proposerPokemon: pPoke,
          receiverPokemon: rPoke,
        });
      }
      res.json(result);
    } catch { res.status(500).json({ message: "Failed to fetch trades" }); }
  });

  app.post("/api/trades/:id/accept", requireAuth, async (req, res) => {
    try {
      const trade = await storage.getTradeById(parseInt(req.params.id));
      if (!trade) return res.status(404).json({ message: "Trade not found" });
      if (trade.receiverId !== req.session.userId) return res.status(403).json({ message: "Not your trade to accept" });
      if (trade.status !== "pending") return res.status(400).json({ message: "Trade no longer pending" });
      await storage.executeTrade(trade);
      await storage.updateTradeStatus(trade.id, "accepted");
      const proposer = await storage.getUserById(trade.proposerId);
      const receiver = await storage.getUserById(trade.receiverId);
      const pPoke = await storage.getPokemonById(trade.proposerPokemonId);
      const rPoke = await storage.getPokemonById(trade.receiverPokemonId);
      await storage.addActivity(trade.leagueId, req.session.userId!, "trade", `Trade completed: ${proposer?.username}'s ${pPoke?.name} for ${receiver?.username}'s ${rPoke?.name}`);
      res.json({ success: true });
    } catch { res.status(500).json({ message: "Failed to accept trade" }); }
  });

  app.post("/api/trades/:id/reject", requireAuth, async (req, res) => {
    try {
      const trade = await storage.getTradeById(parseInt(req.params.id));
      if (!trade) return res.status(404).json({ message: "Trade not found" });
      if (trade.receiverId !== req.session.userId && trade.proposerId !== req.session.userId) return res.status(403).json({ message: "Not your trade" });
      if (trade.status !== "pending") return res.status(400).json({ message: "Trade no longer pending" });
      await storage.updateTradeStatus(trade.id, "rejected");
      res.json({ success: true });
    } catch { res.status(500).json({ message: "Failed to reject trade" }); }
  });

  app.get("/api/leagues/:id/activity", requireAuth, async (req, res) => {
    try {
      const leagueId = parseInt(req.params.id);
      res.json(await storage.getLeagueActivity(leagueId));
    } catch { res.status(500).json({ message: "Failed to fetch activity" }); }
  });

  return httpServer;
}
