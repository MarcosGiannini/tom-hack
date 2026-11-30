import { POWER_DEFINITIONS } from "./player.js";
import { STAGES } from "./levels.js";

const byId = (id) => document.getElementById(id);

export class GameUI {
  constructor() {
    this.screens = [...document.querySelectorAll(".screen")];
    this.hud = byId("hud");
    this.touch = byId("touch-controls");
    this.toastElement = byId("toast");
    this.toastTimer = null;
    this.optionsDirty = null;
    this.currentScreen = "main";
  }

  showScreen(name) {
    this.currentScreen = name;
    for (const screen of this.screens) {
      screen.classList.toggle("hidden", screen.id !== `screen-${name}`);
    }
    const gameplay = name === null || name === "game";
    this.hud.classList.toggle("hidden", !gameplay);
    this.touch.classList.toggle("hidden", !gameplay || !matchMedia("(pointer: coarse)").matches);
  }

  enterGame() {
    for (const screen of this.screens) screen.classList.add("hidden");
    this.currentScreen = "game";
    this.hud.classList.remove("hidden");
    this.touch.classList.toggle("hidden", !matchMedia("(pointer: coarse)").matches);
  }

  renderStages(progress, onSelect) {
    const grid = byId("stage-grid");
    grid.replaceChildren();
    for (const stage of STAGES) {
      const unlocked = !stage.final || STAGES.filter((item) => !item.final).every((item) => progress.defeated.includes(item.id));
      const defeated = progress.defeated.includes(stage.id);
      const button = document.createElement("button");
      button.className = `stage-card${stage.final ? " final" : ""}`;
      button.disabled = !unlocked;
      button.dataset.number = String(stage.index).padStart(2, "0");
      button.style.setProperty("--stage-color", stage.color);
      button.innerHTML = `
        <span class="stage-world">${stage.world}</span>
        <strong>${stage.boss}</strong>
        <small>${stage.subtitle}</small>
        <span class="stage-status">${!unlocked ? "BLOQUEADA · DERROTA A LOS 4" : defeated ? "FRECUENCIA LIBERADA · REPETIR" : "SELECCIONAR"}</span>
      `;
      button.addEventListener("click", () => onSelect(stage));
      grid.append(button);
    }
    byId("stage-progress").textContent = `${progress.defeated.filter((id) => id !== "silence").length}/4 JEFES`;
  }

  updateHud({ player, power, stage, boss, rhythm, halfTime }) {
    const maxHealth = player.maxHealth;
    byId("energy-bar").style.width = `${player.health / maxHealth * 100}%`;
    byId("energy-bar").style.background = player.health / maxHealth < 0.3
      ? "linear-gradient(90deg, #ff315e, #ff8d9e)"
      : "";
    byId("energy-text").textContent = String(Math.ceil(player.health));
    byId("stage-label").textContent = stage.world;
    byId("power-label").textContent = `${power.name}${halfTime > 0 ? ` · ${Math.ceil(halfTime)} s` : ""}`;
    byId("power-label").style.color = power.color;

    const beats = [...byId("beat-indicator").children];
    beats.forEach((element, index) => element.classList.toggle("active", index === rhythm.beatInBar));
    byId("beat-indicator").classList.toggle(
      "warning",
      rhythm.beatInBar === 3 && rhythm.beatProgress > 0.62
    );

    const bossHud = byId("boss-hud");
    bossHud.classList.toggle("hidden", !boss || boss.defeated);
    if (boss) {
      byId("boss-name").textContent = boss.name;
      byId("boss-state").textContent = stage.final ? `${boss.phase}/2` : "JEFE";
      byId("boss-bar").style.width = `${boss.health / boss.maxHealth * 100}%`;
    }
  }

  toast(message, duration = 1100) {
    this.toastElement.textContent = message;
    this.toastElement.classList.add("visible");
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastElement.classList.remove("visible"), duration);
  }

  showVictory(stage, powerId, final) {
    this.showScreen("victory");
    byId("victory-title").textContent = final ? "LA MÚSICA HA VUELTO" : "FRECUENCIA LIBERADA";
    byId("victory-copy").textContent = final
      ? "DR. SILENCIO ha sido derrotado. Las cinco frecuencias vuelven a resonar juntas."
      : `${stage.boss} ha sido derrotado. Su tecnología sonora ahora es tuya.`;
    const unlocked = byId("unlocked-power");
    unlocked.classList.toggle("hidden", final);
    if (powerId) unlocked.textContent = `PODER DESBLOQUEADO · ${POWER_DEFINITIONS[powerId].name}`;
  }

  setOptions(options) {
    byId("comfort-mode").checked = options.comfort;
    byId("stress-mode").checked = options.stress;
    byId("music-volume").value = Math.round(options.musicVolume * 100);
    byId("sfx-volume").value = Math.round(options.sfxVolume * 100);
    byId("music-volume-output").textContent = `${Math.round(options.musicVolume * 100)} %`;
    byId("sfx-volume-output").textContent = `${Math.round(options.sfxVolume * 100)} %`;
    this.applyComfort(options.comfort);
  }

  applyComfort(enabled) {
    document.body.classList.toggle("comfort", enabled);
  }

  updateContinue(enabled) {
    byId("btn-continue").disabled = !enabled;
  }

  setDjBpm(value) {
    byId("dj-bpm").value = value;
    byId("dj-bpm-output").textContent = String(value);
  }

  setFileStatus(message, error = false) {
    const status = byId("dj-file-status");
    status.textContent = message;
    status.style.color = error ? "#ff5378" : "";
  }

  renderTracks(tracks, activeId, handlers) {
    const list = byId("track-list");
    list.replaceChildren();
    if (!tracks.length) {
      const empty = document.createElement("p");
      empty.className = "panel-note";
      empty.textContent = "Aún no hay pistas guardadas.";
      list.append(empty);
      return;
    }

    for (const track of tracks) {
      const row = document.createElement("div");
      row.className = `track-row${track.id === activeId ? " active" : ""}`;
      const name = document.createElement("span");
      name.textContent = track.name;
      const use = document.createElement("button");
      use.textContent = track.id === activeId ? "ACTIVA" : "USAR";
      use.addEventListener("click", () => handlers.onSelect(track));
      const remove = document.createElement("button");
      remove.className = "delete-track";
      remove.textContent = "BORRAR";
      remove.addEventListener("click", () => handlers.onRemove(track));
      row.append(name, use, remove);
      list.append(row);
    }
  }
}
