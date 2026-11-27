// sound.js
// Bruitages générés par le navigateur (Web Audio) : aucun fichier à charger.

let ctx = null;
let muted = loadMuted();

function loadMuted() {
  try {
    return localStorage.getItem("muted") === "1";
  } catch {
    return false; // stockage bloqué (navigation privée...) : son activé par défaut
  }
}

export function isMuted() {
  return muted;
}

export function setMuted(value) {
  muted = value;
  try {
    localStorage.setItem("muted", value ? "1" : "0");
  } catch {
    // pas grave : le choix ne sera juste pas retenu
  }
}

function audio() {
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
  }
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

// Les navigateurs n'autorisent le son qu'après une action du joueur (clic, touche) :
// on appelle cette fonction à ce moment-là pour "déverrouiller" l'audio.
export function unlockAudio() {
  audio();
}

// Une note : la fréquence glisse de `freq` à `to` pendant `dur` secondes
function tone({ freq, to = freq, dur = 0.15, type = "sine", vol = 0.2, delay = 0 }) {
  const ac = audio();
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur);
}

// Un bruit bref et filtré : frottement de carte, claque sur la table
function noise({ dur = 0.08, vol = 0.3, freq = 2000, delay = 0 }) {
  const ac = audio();
  if (!ac || muted) return;
  const t = ac.currentTime + delay;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = freq;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start(t);
}

export const sounds = {
  play: () => noise({ dur: 0.06, vol: 0.25, freq: 3000 }),
  figure: () => {
    noise({ dur: 0.06, vol: 0.25, freq: 3000 });
    tone({ freq: 660, to: 990, dur: 0.14, type: "triangle", vol: 0.12 });
  },
  slap: () => {
    noise({ dur: 0.12, vol: 0.7, freq: 700 });
    tone({ freq: 170, to: 55, dur: 0.18, vol: 0.45 });
  },
  miss: () => tone({ freq: 230, to: 110, dur: 0.32, type: "sawtooth", vol: 0.1 }),
  collect: () => [0, 0.05, 0.1, 0.15].forEach((d) => noise({ dur: 0.05, vol: 0.18, freq: 2500, delay: d })),
  win: () =>
    [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.3, type: "triangle", vol: 0.2, delay: i * 0.12 })),
  lose: () =>
    [392, 330, 262].forEach((f, i) => tone({ freq: f, dur: 0.4, type: "triangle", vol: 0.2, delay: i * 0.2 })),
};
