import { newGame, playCard, collectPile, slap } from "./state.js";
import { getSlapType, figureCost } from "./rules.js";
import { BOT, randomBetween, DIFFICULTIES, DEFAULT_DIFFICULTY, setDifficulty } from "./bot.js";
import { cardFaceHTML } from "./cardview.js";
import { settings } from "./settings.js";
import { sounds, unlockAudio, isMuted, setMuted } from "./sound.js";
import { dealIn, flyPile, pulse } from "./effects.js";

const COLLECT_DELAY = 1500; // temps (ms) pour taper avant le ramassage du tas

const state = newGame();
let stats = newStats();
let botPlayTimer = null;
let botSlapTimer = null;
let collectTimer = null;
let gameOver = false;

const $ = (id) => document.getElementById(id);
const nameOf = (who) => (who === "player" ? "Tu" : BOT.name);
const deckOf = (who) => $(who === "player" ? "play-btn" : "computer-deck");

$("bot-name").textContent = BOT.name;

// Choix du mode
const difficultySelect = $("difficulty");
difficultySelect.innerHTML = Object.entries(DIFFICULTIES)
  .map(([key, d]) => `<option value="${key}">${d.label}</option>`)
  .join("");
difficultySelect.value = DEFAULT_DIFFICULTY;
setDifficulty(DEFAULT_DIFFICULTY);
difficultySelect.addEventListener("change", () => {
  setDifficulty(difficultySelect.value);
  difficultySelect.blur(); // rend le clavier au jeu (Entrée / Espace)
});

// Gros message animé au centre de l'écran
function showToast(text, kind) {
  const el = $("toast");
  el.textContent = text;
  el.className = "";
  void el.offsetWidth; // force le navigateur à relancer l'animation
  el.className = `show ${kind}`;
}

// ---------- Statistiques de la partie (affichées à la fin) ----------

function newStats() {
  return {
    slaps: { player: 0, computer: 0 },    // frappes réussies
    misses: { player: 0, computer: 0 },   // frappes à tort
    biggest: { player: 0, computer: 0 },  // plus gros tas ramassé
    played: 0,                            // cartes posées
    start: Date.now(),
  };
}

function recordWin(who, won) {
  stats.biggest[who] = Math.max(stats.biggest[who], won);
}

// ---------- Affichage ----------

function challengeText() {
  if (state.collecting) {
    return `${nameOf(state.collecting)} ${state.collecting === "player" ? "vas ramasser" : "va ramasser"} le tas...`;
  }
  if (state.challenge) {
    const defender = state.challenge.challenger === "player" ? "computer" : "player";
    const n = state.challenge.remaining;
    return `${defender === "player" ? "Tu dois" : BOT.name + " doit"} poser encore ${n} carte${n > 1 ? "s" : ""}`;
  }
  return "";
}

function render() {
  $("player-count").textContent = state.hands.player.length;
  $("computer-count").textContent = state.hands.computer.length;

  // On prend les 4 dernières cartes : la plus ancienne est grisée (= "il y en a d'autres dessous")
  const shown = state.pile.slice(-4);
  const hasBehind = shown.length === 4;
  $("pile").innerHTML = shown
    .map((card, i) => cardFaceHTML(card, hasBehind ? i : i + 1, hasBehind && i === 0))
    .join("");
  $("pile-number").textContent = state.pile.length;

  $("challenge-info").textContent = gameOver ? "" : challengeText();
  $("play-btn").disabled = gameOver || state.turn !== "player";
  $("end-screen").hidden = !gameOver;
}

function say(text) {
  $("message").textContent = text;
  console.log(text);
}

function showEndScreen(winner, reason) {
  const win = winner === "player";
  $("end-card").className = `end-card ${win ? "win" : "lose"}`;
  $("end-title").textContent = win ? "Victoire !" : "Défaite...";
  $("end-reason").textContent = reason;

  const row = (label, key) =>
    `<tr><td>${label}</td><td>${stats[key].player}</td><td>${stats[key].computer}</td></tr>`;
  $("end-stats").innerHTML =
    `<tr><th></th><th>Lolo</th><th>${BOT.name}</th></tr>` +
    row("Frappes réussies", "slaps") +
    row("Frappes à tort", "misses") +
    row("Plus gros tas ramassé", "biggest");

  const secs = Math.round((Date.now() - stats.start) / 1000);
  const duration = `${Math.floor(secs / 60)} min ${String(secs % 60).padStart(2, "0")} s`;
  $("end-meta").textContent = `${stats.played} cartes posées · ${duration}`;
}

// ---------- Logique de partie ----------

function endGame(winner, reason) {
  gameOver = true;
  clearTimeout(botPlayTimer);
  clearTimeout(botSlapTimer);
  clearTimeout(collectTimer);
  say(`Fin de partie : ${winner === "player" ? "tu gagnes !" : "tu perds."}`);
  showEndScreen(winner, reason);
  if (winner === "player") sounds.win();
  else sounds.lose();
  render();
}

// Fin de partie automatique : celui qui doit poser n'a plus de cartes.
// S'il y a une combinaison sur le tas, on attend : une frappe peut encore tout changer.
function checkEnd() {
  if (gameOver || !state.turn || getSlapType(state.pile) !== null) return false;
  if (state.hands[state.turn].length > 0) return false;
  if (state.turn === "player") endGame("computer", "Tu n'as plus de cartes.");
  else endGame("player", `${BOT.name} n'a plus de cartes.`);
  return true;
}

function scheduleBotTurn() {
  clearTimeout(botPlayTimer);
  if (checkEnd()) return;
  if (gameOver || state.turn !== "computer") return;
  if (getSlapType(state.pile) !== null) return; // une combinaison est sur le tas : le bot attend de taper
  botPlayTimer = setTimeout(() => {
    const result = playCard(state);
    if (!result) return endGame("player", `${BOT.name} n'a plus de cartes.`);
    say(`${BOT.name} pose ${result.card.rank}${result.card.suit}`);
    afterCardPlayed(result);
  }, BOT.playDelay);
}

// Si une défense a échoué, le tas est ramassé après un court délai
function scheduleCollect() {
  clearTimeout(collectTimer);
  if (gameOver || !state.collecting) return;
  collectTimer = setTimeout(() => {
    const result = collectPile(state);
    if (!result) return;
    recordWin(result.winner, result.won);
    flyPile($("pile"), deckOf(result.winner)); // avant render(), tant que le tas est encore affiché
    sounds.collect();
    say(`${nameOf(result.winner)} ramasse le tas (+${result.won} cartes)`);
    if (result.winner === "computer") showToast("eheh", "cheh");
    render();
    pulse(deckOf(result.winner), "bump");
    scheduleBotTurn();
  }, COLLECT_DELAY);
}

// Le bot tape quand il voit une combinaison. Juste après une carte posée (canMiss),
// il peut aussi se tromper et taper alors qu'il n'y a rien, selon le mode.
function scheduleBotSlap(canMiss = false) {
  clearTimeout(botSlapTimer);
  if (gameOver || state.pile.length === 0) return;
  const hasCombo = getSlapType(state.pile) !== null;
  if (!hasCombo && !(canMiss && Math.random() < BOT.mistakeChance)) return;
  botSlapTimer = setTimeout(() => {
    // Pour une vraie frappe, le bot vérifie que la combinaison est toujours là
    if (gameOver || (hasCombo && getSlapType(state.pile) === null)) return;
    handleSlap("computer");
  }, randomBetween(BOT.minReaction, BOT.maxReaction));
}

function afterCardPlayed(result) {
  stats.played++;
  if (figureCost(result.card) > 0) sounds.figure();
  else sounds.play();
  scheduleBotSlap(true);
  render();
  dealIn($("pile").lastElementChild, deckOf(result.who));
  scheduleCollect();
  scheduleBotTurn();
}

function handleSlap(who) {
  if (gameOver) return;
  const result = slap(state, who);
  if (!result) return;

  clearTimeout(botSlapTimer);
  if (result.ok) {
    clearTimeout(collectTimer); // la frappe annule le ramassage prévu
    stats.slaps[who]++;
    recordWin(who, result.won);
    flyPile($("pile"), deckOf(who)); // avant render(), tant que le tas est encore affiché
    sounds.slap();
    if (who === "computer") showToast("hihi", "noob");
  } else {
    stats.misses[who]++;
    sounds.miss();
    pulse(deckOf(who), "shake");
    if (who === "player") showToast("Loïïïïïse", "nullos");
    else showToast("Raté !", "rate");
  }
  say(
    result.ok
      ? `${nameOf(who)} ${who === "player" ? "tapes" : "tape"} : ${result.type} ! +${result.won} cartes`
      : `${nameOf(who)} ${who === "player" ? "tapes" : "tape"} à tort : pénalité`
  );
  render();
  if (result.ok) pulse(deckOf(who), "bump");
  scheduleBotSlap();
  scheduleBotTurn();
}

function playerPlay() {
  if (gameOver || state.turn !== "player") return;
  const result = playCard(state);
  if (!result) return endGame("computer", "Tu n'as plus de cartes.");
  say(`Tu poses ${result.card.rank}${result.card.suit}`);
  afterCardPlayed(result);
}

// Nouvelle partie sans recharger la page : le mode et les options sont conservés
function restart() {
  clearTimeout(botPlayTimer);
  clearTimeout(botSlapTimer);
  clearTimeout(collectTimer);
  Object.assign(state, newGame());
  stats = newStats();
  gameOver = false;
  say("Pose ta carte pour commencer.");
  render();
}

// ---------- Commandes ----------

// Le son ne peut démarrer qu'après une action du joueur.
// Sur iPhone, seuls le relâchement du doigt (pointerup / touchend) comptent.
for (const type of ["pointerdown", "pointerup", "touchend"]) {
  document.addEventListener(type, unlockAudio);
}

// Toucher (ou cliquer) le tas = taper. On réagit dès l'appui du doigt, sans attendre
// qu'il se relève : chaque milliseconde compte contre Theotime.
$("table").addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" && e.button !== 0) return; // clic gauche seulement
  e.preventDefault(); // évite la sélection de texte et le zoom
  pulse($("pile-area"), "tap");
  handleSlap("player");
});
$("table").addEventListener("contextmenu", (e) => e.preventDefault()); // pas de menu sur appui long

document.addEventListener("keydown", (e) => {
  if (e.code !== "Enter" && e.code !== "Space") return;
  e.preventDefault();
  unlockAudio();
  if (e.repeat) return; // touche maintenue enfoncée : on ne compte qu'un seul appui
  if (e.code === "Enter") {
    if (gameOver) restart();
    else playerPlay();
  } else {
    handleSlap("player");
  }
});

$("play-btn").addEventListener("click", (e) => {
  e.currentTarget.blur();
  playerPlay();
});

$("restart-btn").addEventListener("click", (e) => {
  e.currentTarget.blur();
  restart();
});

const muteBtn = $("mute-btn");
function renderMute() {
  muteBtn.textContent = isMuted() ? "🔇" : "🔊";
  muteBtn.setAttribute("aria-label", isMuted() ? "Activer le son" : "Couper le son");
}
muteBtn.addEventListener("click", (e) => {
  setMuted(!isMuted());
  renderMute();
  e.currentTarget.blur();
});
renderMute();

$("suit-mode").addEventListener("change", (e) => {
  settings.sameSuit = e.target.checked;
  e.target.blur(); // rend le clavier au jeu (Entrée / Espace)
  scheduleBotSlap();  // le bot réévalue le tas avec la nouvelle règle
  scheduleBotTurn();
  say(settings.sameSuit
    ? "Mode activé : tape quand 3 cartes d'affilée ont le même symbole"
    : "Mode désactivé");
});

render();
