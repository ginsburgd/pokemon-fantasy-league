import type { Pokemon, PokemonMove } from "@shared/schema";

const TYPE_CHART: Record<string, Record<string, number>> = {
  normal: { rock: 0.5, ghost: 0 },
  fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5 },
  water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass: { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5 },
  ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2 },
  fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0 },
  poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5 },
  ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2 },
  flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5 },
  psychic: { fighting: 2, poison: 2, psychic: 0.5 },
  bug: { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5 },
  rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2 },
  ghost: { normal: 0, ghost: 2, psychic: 0 },
  dragon: { dragon: 2 },
  fairy: { fighting: 2, dragon: 2, fire: 0.5, poison: 0.5 },
};

function getTypeEffectiveness(moveType: string, defenderType1: string, defenderType2: string | null): number {
  let mult = 1;
  const chart = TYPE_CHART[moveType];
  if (chart) {
    if (chart[defenderType1] !== undefined) mult *= chart[defenderType1];
    if (defenderType2 && chart[defenderType2] !== undefined) mult *= chart[defenderType2];
  }
  return mult;
}

function calculateDamage(
  attackerPokemon: Pokemon,
  defenderPokemon: Pokemon,
  move: PokemonMove,
  attackBoost: number,
  defenseBoost: number,
  spAtkBoost: number,
  spDefBoost: number
): number {
  if (!move.power || move.power === 0) return 0;

  const level = 50;
  const isPhysical = move.damageClass === "physical";
  const attack = isPhysical
    ? attackerPokemon.attack + attackBoost
    : attackerPokemon.specialAttack + spAtkBoost;
  const defense = isPhysical
    ? defenderPokemon.defense + defenseBoost
    : defenderPokemon.specialDefense + spDefBoost;

  const stab = (move.moveType === attackerPokemon.primaryType || move.moveType === attackerPokemon.secondaryType) ? 1.5 : 1;
  const typeEff = getTypeEffectiveness(move.moveType, defenderPokemon.primaryType, defenderPokemon.secondaryType);
  const randomFactor = 0.85 + Math.random() * 0.15;

  const accuracyRoll = Math.random() * 100;
  if (move.accuracy && accuracyRoll > move.accuracy) return 0;

  const baseDamage = ((2 * level / 5 + 2) * move.power * (attack / defense)) / 50 + 2;
  return Math.max(1, Math.floor(baseDamage * stab * typeEff * randomFactor));
}

interface BattlePokemon {
  pokemon: Pokemon;
  moves: PokemonMove[];
  currentHp: number;
  boosts: { attack: number; defense: number; spAtk: number; spDef: number; speed: number; hp: number };
}

function selectMove(attacker: BattlePokemon, defender: BattlePokemon): PokemonMove {
  const damageableMoves = attacker.moves.filter(m => m.power && m.power > 0);
  if (damageableMoves.length === 0) return attacker.moves[0];

  if (Math.random() < 0.3) {
    return damageableMoves[Math.floor(Math.random() * damageableMoves.length)];
  }

  let bestMove = damageableMoves[0];
  let bestScore = 0;
  for (const move of damageableMoves) {
    const stab = (move.moveType === attacker.pokemon.primaryType || move.moveType === attacker.pokemon.secondaryType) ? 1.5 : 1;
    const typeEff = getTypeEffectiveness(move.moveType, defender.pokemon.primaryType, defender.pokemon.secondaryType);
    const score = (move.power || 0) * stab * typeEff * ((move.accuracy || 100) / 100);
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }
  return bestMove;
}

export interface BattleLogEntry {
  turn: number;
  attacker: string;
  defender: string;
  move: string;
  moveType: string;
  damage: number;
  attackerHpAfter?: number;
  defenderHpAfter: number;
  defenderFainted: boolean;
  message: string;
}

export interface BattleResult {
  winner: "team1" | "team2" | "draw";
  log: BattleLogEntry[];
  team1Remaining: number;
  team2Remaining: number;
}

export function simulateBattle(
  team1: { pokemon: Pokemon; moves: PokemonMove[]; boosts: { attack: number; defense: number; spAtk: number; spDef: number; speed: number; hp: number } }[],
  team2: { pokemon: Pokemon; moves: PokemonMove[]; boosts: { attack: number; defense: number; spAtk: number; spDef: number; speed: number; hp: number } }[]
): BattleResult {
  const log: BattleLogEntry[] = [];

  const battle1: BattlePokemon[] = team1.map(t => ({
    ...t,
    currentHp: t.pokemon.hp + t.boosts.hp,
  }));

  const battle2: BattlePokemon[] = team2.map(t => ({
    ...t,
    currentHp: t.pokemon.hp + t.boosts.hp,
  }));

  let idx1 = 0, idx2 = 0;
  let turn = 0;
  const maxTurns = 200;

  while (idx1 < battle1.length && idx2 < battle2.length && turn < maxTurns) {
    turn++;
    const p1 = battle1[idx1];
    const p2 = battle2[idx2];

    if (p1.moves.length === 0 || p2.moves.length === 0) break;

    const speed1 = p1.pokemon.speed + p1.boosts.speed;
    const speed2 = p2.pokemon.speed + p2.boosts.speed;
    const p1GoesFirst = speed1 > speed2 || (speed1 === speed2 && Math.random() > 0.5);

    const first = p1GoesFirst ? p1 : p2;
    const second = p1GoesFirst ? p2 : p1;

    const move1 = selectMove(first, second);
    const dmg1 = calculateDamage(
      first.pokemon, second.pokemon, move1,
      first.boosts.attack, second.boosts.defense,
      first.boosts.spAtk, second.boosts.spDef
    );
    second.currentHp = Math.max(0, second.currentHp - dmg1);

    const fainted1 = second.currentHp <= 0;
    log.push({
      turn,
      attacker: first.pokemon.name,
      defender: second.pokemon.name,
      move: move1.moveName,
      moveType: move1.moveType,
      damage: dmg1,
      defenderHpAfter: second.currentHp,
      defenderFainted: fainted1,
      message: dmg1 === 0
        ? `${first.pokemon.name} used ${move1.moveName} but it missed!`
        : `${first.pokemon.name} used ${move1.moveName} dealing ${dmg1} damage!${fainted1 ? ` ${second.pokemon.name} fainted!` : ""}`,
    });

    if (fainted1) {
      if (p1GoesFirst) { idx2++; } else { idx1++; }
      continue;
    }

    const move2 = selectMove(second, first);
    const dmg2 = calculateDamage(
      second.pokemon, first.pokemon, move2,
      second.boosts.attack, first.boosts.defense,
      second.boosts.spAtk, first.boosts.spDef
    );
    first.currentHp = Math.max(0, first.currentHp - dmg2);

    const fainted2 = first.currentHp <= 0;
    log.push({
      turn,
      attacker: second.pokemon.name,
      defender: first.pokemon.name,
      move: move2.moveName,
      moveType: move2.moveType,
      damage: dmg2,
      defenderHpAfter: first.currentHp,
      defenderFainted: fainted2,
      message: dmg2 === 0
        ? `${second.pokemon.name} used ${move2.moveName} but it missed!`
        : `${second.pokemon.name} used ${move2.moveName} dealing ${dmg2} damage!${fainted2 ? ` ${first.pokemon.name} fainted!` : ""}`,
    });

    if (fainted2) {
      if (p1GoesFirst) { idx1++; } else { idx2++; }
    }
  }

  const team1Remaining = battle1.filter(p => p.currentHp > 0).length;
  const team2Remaining = battle2.filter(p => p.currentHp > 0).length;

  let winner: "team1" | "team2" | "draw";
  if (team1Remaining > team2Remaining) winner = "team1";
  else if (team2Remaining > team1Remaining) winner = "team2";
  else winner = "draw";

  return { winner, log, team1Remaining, team2Remaining };
}
