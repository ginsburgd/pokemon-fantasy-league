import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { seedPokemonData } from "./seed";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  await seedPokemonData();

  app.get("/api/pokedex", async (_req, res) => {
    try {
      const allPokemon = await storage.getAllPokemon();
      res.json(allPokemon);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch Pokedex data" });
    }
  });

  app.get("/api/draftable", async (_req, res) => {
    try {
      const draftable = await storage.getDraftablePokemon();
      res.json(draftable);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch draftable Pokemon" });
    }
  });

  app.get("/api/pokemon/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid Pokemon ID" });
      }
      const p = await storage.getPokemonById(id);
      if (!p) {
        return res.status(404).json({ message: "Pokemon not found" });
      }
      res.json(p);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch Pokemon" });
    }
  });

  return httpServer;
}
