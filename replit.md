# Gen-1 Fantasy Pokemon League Manager

## Overview
A fantasy Pokemon league manager app focused on Generation 1 Pokemon (IDs 1-151). Users can view draftable Pokemon (base-form, non-legendary), browse the full Pokedex, and see stats for all Gen-1 Pokemon.

## Architecture
- **Frontend**: React + TypeScript with Vite, TailwindCSS, shadcn/ui components
- **Backend**: Express.js REST API
- **Database**: PostgreSQL with Drizzle ORM
- **Data Source**: PokeAPI (seeded on first startup)

## Key Features (Phase 1)
- Pokemon database with all 151 Gen-1 Pokemon
- Evolution mapping (stage, evolves_to, evolves_from)
- Draftable Pokemon filtering (Stage 1 only, no legendaries)
- Type-based filtering and search
- Dark mode / Light mode toggle
- Responsive grid layout with Pokemon cards

## Project Structure
```
shared/schema.ts       - Drizzle schema (pokemon, users tables)
server/db.ts           - Database connection
server/storage.ts      - Storage interface (DatabaseStorage)
server/seed.ts         - PokeAPI data ingestion script
server/routes.ts       - API endpoints
client/src/pages/home.tsx - Main Pokemon grid page
client/src/components/ - UI components (pokemon-card, type-badge, stat-bar, etc.)
```

## API Endpoints
- `GET /api/pokedex` - All 151 Pokemon
- `GET /api/draftable` - Base-form, non-legendary Pokemon only
- `GET /api/pokemon/:id` - Single Pokemon by ID

## Global Rules
- Scope: Generation 1 only (IDs 1-151)
- Evolution Rule: No evolved forms or legendaries can be drafted
- Legendary IDs: 144 (Articuno), 145 (Zapdos), 146 (Moltres), 150 (Mewtwo), 151 (Mew)

## Theme
- Pokemon-themed color scheme (Red primary, Blue/Yellow accents)
- Dark mode by default with light mode toggle
- Font: Space Grotesk (sans), JetBrains Mono (mono)
