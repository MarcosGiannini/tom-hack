import { AudioManager, listTracks, removeTrack, saveTrack } from "./audio.js";
import { GameEngine } from "./engine.js";
import { InputManager } from "./input.js";
import { STAGES, getStage } from "./levels.js";
import { GameUI } from "./ui.js";

const STORAGE_KEY = "tom-hack-progress-v1";
const OPTIONS_KEY = "tom-hack-options-v1";
const STAGE_POWERS = {
  bass: "bass",
  synth: "laser",
  tempo: "halfTime",
  strobe: "doubleJump"
};

const DEFAULT_PROGRESS = { defeated: [], powers: [], lastStage: null };
const DEFAULT_OPTIONS = {
  comfort: false,
  stress: false,
  musicVolume: 0.65,
  sfxVolume: 0.8,
  selectedTrackId: null,
  djBpm: 128
};

function loadStored(key, fallback) {
  try {
    const stored = JSON.parse(localStorage.getItem(key));
    return stored ? { ...fallback, ...stored } : { ...fallback };
  } catch (error) {
    console.error(`No se pudo leer ${key}`, error);
    return { ...fallback };
  }
}

let progress = loadStored(STORAGE_KEY, DEFAULT_PROGRESS);
let options = loadStored(OPTIONS_KEY, DEFAULT_OPTIONS);
const validPowers = new Set(["bass", "laser", "halfTime", "doubleJump"]);
progress.defeated = [...new Set(progress.defeated ?? [])].filter((id) => STAGES.some((stage) => stage.id === id));
progress.powers = [...new Set(progress.powers ?? [])].filter((power) => validPowers.has(power));

const input = new InputManager();
const audio = new AudioManager(options);
const ui = new GameUI();
let currentStage = null;
let tracks = [];
let tapTimes = [];
let isLaunching = false;

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error(`No se pudo guardar ${key}`, error);
    ui.toast("NO SE PUDO GUARDAR EL PROGRESO", 1800);
  }
}

function saveProgress() {
  save(STORAGE_KEY, progress);
  ui.updateContinue(Boolean(progress.lastStage));
}

function saveOptions() {
  save(OPTIONS_KEY, options);
  audio.applyOptions();
}

function handleMenuInput(action) {
  if (action === "pause" && engine.status === "paused") {
    document.getElementById("btn-resume").click();
    return;
  }

  const screen = document.querySelector(".screen:not(.hidden)");
  if (!screen) return;
  const controls = [...screen.querySelectorAll("button:not(:disabled), input:not(:disabled)")]
    .filter((control) => control.type !== "file");
  if (!controls.length) return;

  let focused = controls.includes(document.activeElement) ? document.activeElement : null;
  if (focused?.type === "range" && (action === "left" || action === "right")) {
    focused.value = String(Number(focused.value) + (action === "left" ? -Number(focused.step || 1) : Number(focused.step || 1)));
    focused.dispatchEvent(new Event("input", { bubbles: true }));
    focused.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }

  if (action === "jump" || action === "shoot") {
    (focused ?? controls[0]).click();
    return;
  }

  const step = action === "left" || action === "up" ? -1 : 1;
  if (!["left", "right", "up", "down"].includes(action)) return;
  const current = focused ? controls.indexOf(focused) : action === "left" || action === "up" ? 0 : -1;
  focused = controls[(current + step + controls.length) % controls.length];
  focused.focus();
  focused.scrollIntoView({ block: "nearest" });
}

function showStages() {
  engine.menu();
  ui.renderStages(progress, launchStage);
  ui.showScreen("stages");
}

async function launchStage(stage) {
  if (isLaunching) return;
  isLaunching = true;
  try {
    await audio.init();
    options.djBpm = Math.max(70, Math.min(200, Math.round(options.djBpm || stage.bpm)));
    if (audio.mode === "procedural") audio.setBpm(stage.bpm);
    await audio.startMusic(stage.id, stage.bpm);
    currentStage = stage;
    progress.lastStage = stage.id;
    saveProgress();
    ui.enterGame();
    engine.start(stage);
    input.active = true;
  } catch (error) {
    console.error("No se pudo iniciar la fase", error);
    ui.toast("NO SE PUDO INICIAR EL AUDIO", 2200);
    ui.showScreen("stages");
  } finally {
    isLaunching = false;
  }
}

const engine = new GameEngine(
  document.getElementById("game"),
  input,
  audio,
  progress,
  options,
  {
    onHud: (state) => ui.updateHud(state),
    onToast: (message) => ui.toast(message),
    onPowerChanged: (power) => ui.toast(power.name, 700),
    onPause: () => {
      engine.pause();
      input.active = false;
      ui.showScreen("pause");
    },
    onState: (state) => {
      input.active = state === "playing";
    },
    onMenuInput: handleMenuInput,
    onGameOver: () => {
      input.active = false;
      ui.toast("SIN SEÑAL · REINTENTA LA FASE", 2000);
      setTimeout(showStages, 1000);
    },
    onVictory: (stage) => {
      input.active = false;
      if (!progress.defeated.includes(stage.id)) progress.defeated.push(stage.id);
      const unlocked = STAGE_POWERS[stage.id];
      if (unlocked && !progress.powers.includes(unlocked)) progress.powers.push(unlocked);
      saveProgress();
      const final = stage.final;
      audio.stopMusic();
      ui.showVictory(stage, unlocked, final);
    }
  }
);

document.getElementById("btn-start").addEventListener("click", showStages);
document.getElementById("btn-continue").addEventListener("click", () => {
  const stage = getStage(progress.lastStage);
  launchStage(stage);
});
document.getElementById("btn-dj").addEventListener("click", () => {
  ui.showScreen("dj");
  refreshTracks();
});
document.getElementById("btn-options").addEventListener("click", () => ui.showScreen("options"));
document.getElementById("btn-controls").addEventListener("click", () => ui.showScreen("controls"));
document.querySelectorAll("[data-back]").forEach((button) => {
  button.addEventListener("click", () => ui.showScreen(button.dataset.back));
});

document.getElementById("btn-resume").addEventListener("click", () => {
  ui.enterGame();
  engine.resume();
  input.active = true;
});
document.getElementById("btn-restart").addEventListener("click", () => launchStage(currentStage ?? getStage("bass")));
document.getElementById("btn-quit").addEventListener("click", showStages);
document.getElementById("btn-victory-continue").addEventListener("click", showStages);

document.getElementById("comfort-mode").addEventListener("change", (event) => {
  options.comfort = event.target.checked;
  ui.applyComfort(options.comfort);
  saveOptions();
});
document.getElementById("stress-mode").addEventListener("change", (event) => {
  options.stress = event.target.checked;
  saveOptions();
  if (engine.player) {
    engine.player.maxHealth = options.stress ? 150 : 100;
    engine.player.health = Math.min(engine.player.health + (options.stress ? 50 : 0), engine.player.maxHealth);
  }
});
document.getElementById("music-volume").addEventListener("input", (event) => {
  options.musicVolume = Number(event.target.value) / 100;
  document.getElementById("music-volume-output").textContent = `${event.target.value} %`;
  saveOptions();
});
document.getElementById("sfx-volume").addEventListener("input", (event) => {
  options.sfxVolume = Number(event.target.value) / 100;
  document.getElementById("sfx-volume-output").textContent = `${event.target.value} %`;
  saveOptions();
});
document.getElementById("btn-reset-progress").addEventListener("click", () => {
  if (!window.confirm("¿Borrar las fases derrotadas y los poderes desbloqueados? La música guardada no se eliminará.")) return;
  progress = { ...DEFAULT_PROGRESS, defeated: [], powers: [] };
  engine.progress = progress;
  saveProgress();
  ui.renderStages(progress, launchStage);
  ui.toast("PROGRESO BORRADO");
});

document.getElementById("music-file").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  const validType = /\.(mp3|wav)$/i.test(file.name) || ["audio/mpeg", "audio/wav", "audio/x-wav"].includes(file.type);
  if (!validType) {
    ui.setFileStatus("Formato no compatible. Usa MP3 o WAV.", true);
    event.target.value = "";
    return;
  }
  ui.setFileStatus("Guardando en este dispositivo...");
  try {
    const track = await saveTrack(file, options.djBpm);
    options.selectedTrackId = track.id;
    saveOptions();
    audio.setCustomTrack(track);
    await refreshTracks();
    ui.setFileStatus(`«${track.name}» guardada y seleccionada.`);
  } catch (error) {
    console.error("No se pudo guardar la pista", error);
    ui.setFileStatus("No se pudo guardar la pista en IndexedDB.", true);
  } finally {
    event.target.value = "";
  }
});

document.getElementById("dj-bpm").addEventListener("input", (event) => {
  options.djBpm = Number(event.target.value);
  audio.setBpm(options.djBpm);
  document.getElementById("dj-bpm-output").textContent = String(options.djBpm);
  saveOptions();
});

document.getElementById("btn-tap").addEventListener("click", () => {
  const now = performance.now();
  tapTimes = tapTimes.filter((tap) => now - tap < 2500);
  tapTimes.push(now);
  if (tapTimes.length < 2) {
    document.getElementById("tap-info").textContent = "Sigue pulsando...";
    return;
  }
  const intervals = tapTimes.slice(1).map((tap, index) => tap - tapTimes[index]).filter((interval) => interval > 240 && interval < 1200);
  if (!intervals.length) return;
  const average = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
  options.djBpm = Math.max(70, Math.min(200, Math.round(60000 / average)));
  ui.setDjBpm(options.djBpm);
  audio.setBpm(options.djBpm);
  document.getElementById("tap-info").textContent = `${options.djBpm} BPM · ${Math.min(tapTimes.length, 8)} pulsaciones`;
  tapTimes = tapTimes.slice(-8);
  saveOptions();
});

document.getElementById("btn-use-synth").addEventListener("click", () => {
  audio.setCustomTrack(null);
  options.selectedTrackId = null;
  saveOptions();
  ui.renderTracks(tracks, null, trackHandlers);
  ui.toast("BANDA SONORA PROCEDURAL ACTIVADA");
});

const trackHandlers = {
  onSelect(track) {
    track.bpm = options.djBpm;
    options.selectedTrackId = track.id;
    audio.setCustomTrack(track);
    audio.setBpm(options.djBpm);
    saveOptions();
    ui.renderTracks(tracks, track.id, trackHandlers);
    ui.setFileStatus(`«${track.name}» lista para la siguiente fase.`);
  },
  async onRemove(track) {
    try {
      await removeTrack(track.id);
      if (options.selectedTrackId === track.id) {
        options.selectedTrackId = null;
        audio.setCustomTrack(null);
        saveOptions();
      }
      await refreshTracks();
      ui.setFileStatus(`«${track.name}» borrada de este dispositivo.`);
    } catch (error) {
      console.error("No se pudo borrar la pista", error);
      ui.setFileStatus("No se pudo borrar la pista.", true);
    }
  }
};

async function refreshTracks() {
  try {
    tracks = await listTracks();
    const selected = tracks.find((track) => track.id === options.selectedTrackId);
    if (selected) {
      selected.bpm = options.djBpm;
      audio.setCustomTrack(selected);
    } else {
      options.selectedTrackId = null;
      audio.setCustomTrack(null);
    }
    ui.renderTracks(tracks, options.selectedTrackId, trackHandlers);
  } catch (error) {
    console.error("No se pudieron leer las pistas", error);
    ui.setFileStatus("IndexedDB no está disponible en este navegador.", true);
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden && engine.status === "playing") {
    engine.pause();
    input.active = false;
    ui.showScreen("pause");
  }
});

ui.setOptions(options);
ui.setDjBpm(options.djBpm);
ui.updateContinue(Boolean(progress.lastStage));
ui.renderStages(progress, launchStage);
refreshTracks();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((error) => {
      console.error("No se pudo registrar el Service Worker", error);
    });
  });
}
