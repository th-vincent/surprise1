// bot.js
export const BOT = {
  name: "Theotime",
  playDelay: 1200,        // temps (ms) avant que le bot pose sa carte
  minReaction: 400,      // temps de réaction minimum (ms) face à une combinaison
  maxReaction: 1200,     // temps de réaction maximum (ms)
  mistakeChance: 0.05,   // probabilité de taper à tort à chaque carte posée
};

export function randomBetween(min, max) {
  return min + Math.random() * (max - min);
};

// Selon le mode : temps de réaction du bot pour taper (en ms)
// et probabilité qu'il tape à tort après une carte posée
export const DIFFICULTIES = {
  facile:     { label: "Facile",     min: 1500, max: 2500, mistake: 0.10 },
  moyen:      { label: "Moyen",      min: 800,  max: 1400, mistake: 0.05 },
  difficile:  { label: "Difficile",  min: 400,  max: 700,  mistake: 0.02 },
  impossible: { label: "Impossible", min: 0,    max: 40,   mistake: 0 },
};
export const DEFAULT_DIFFICULTY = "moyen";

export function setDifficulty(key) {
  const d = DIFFICULTIES[key] ?? DIFFICULTIES[DEFAULT_DIFFICULTY];
  BOT.minReaction = d.min;
  BOT.maxReaction = d.max;
  BOT.mistakeChance = d.mistake;
}