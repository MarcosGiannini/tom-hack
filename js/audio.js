const DJ_DB = "tom-hack-dj";
const DJ_STORE = "tracks";

export class AudioManager {
  constructor(options = {}) {
    this.options = options;
    this.context = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.noiseBuffer = null;
    this.scheduler = null;
    this.nextStepTime = 0;
    this.step = 0;
    this.bpm = 128;
    this.origin = 0;
    this.stageId = "bass";
    this.mode = "procedural";
    this.customSource = null;
    this.customTrack = null;
  }

  async init() {
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) throw new Error("Este navegador no admite Web Audio.");
      this.context = new AudioContext();
      this.musicBus = this.context.createGain();
      this.sfxBus = this.context.createGain();
      this.musicBus.connect(this.context.destination);
      this.sfxBus.connect(this.context.destination);
      this.noiseBuffer = this.createNoiseBuffer();
      this.applyOptions();
    }
    if (this.context.state === "suspended") await this.context.resume();
  }

  applyOptions() {
    if (!this.context) return;
    this.musicBus.gain.setTargetAtTime(Number(this.options.musicVolume ?? 0.65), this.context.currentTime, 0.02);
    this.sfxBus.gain.setTargetAtTime(Number(this.options.sfxVolume ?? 0.8), this.context.currentTime, 0.02);
  }

  createNoiseBuffer() {
    const buffer = this.context.createBuffer(1, this.context.sampleRate, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  async startMusic(stageId = "bass", bpm = 128) {
    await this.init();
    this.stopMusic();
    this.stageId = stageId;
    this.bpm = this.customTrack ? (this.customTrack.bpm || bpm) : bpm;
    this.origin = this.context.currentTime + 0.06;

    if (this.mode === "custom" && this.customTrack?.blob) {
      await this.playCustomTrack(this.customTrack);
      return;
    }
    this.nextStepTime = this.origin;
    this.step = 0;
    this.scheduler = window.setInterval(() => this.scheduleProcedural(), 25);
    this.scheduleProcedural();
  }

  stopMusic() {
    if (this.scheduler) window.clearInterval(this.scheduler);
    this.scheduler = null;
    if (this.customSource) {
      try { this.customSource.stop(); } catch { /* ya detenida */ }
      this.customSource.disconnect();
      this.customSource = null;
    }
  }

  scheduleProcedural() {
    if (!this.context || !this.scheduler) return;
    const sixteenth = 60 / this.bpm / 4;
    while (this.nextStepTime < this.context.currentTime + 0.12) {
      this.scheduleStep(this.step, this.nextStepTime);
      this.nextStepTime += sixteenth;
      this.step = (this.step + 1) % 64;
    }
  }

  scheduleStep(step, time) {
    const style = ["bass", "synth", "tempo", "strobe", "silence"].indexOf(this.stageId);
    if (step % 4 === 0) this.kick(time, style === 3 ? 1.1 : 0.9);
    if (step % 2 === 0) this.hat(time, step % 4 === 2 ? 0.04 : 0.025);
    if (step % 8 === 7) this.noiseClap(time);
    this.acidBass(step, time, style);
    this.arpeggio(step, time, style);
    if (step % 16 === 0) this.pad(time + 0.01, style);
  }

  kick(time, velocity = 1) {
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.frequency.setValueAtTime(150, time);
    oscillator.frequency.exponentialRampToValueAtTime(42, time + 0.12);
    gain.gain.setValueAtTime(0.55 * velocity, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.28);
    oscillator.connect(gain).connect(this.musicBus);
    oscillator.start(time);
    oscillator.stop(time + 0.3);
  }

  hat(time, volume = 0.03) {
    const noise = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    noise.buffer = this.noiseBuffer;
    filter.type = "highpass";
    filter.frequency.value = 6500;
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
    noise.connect(filter).connect(gain).connect(this.musicBus);
    noise.start(time);
    noise.stop(time + 0.05);
  }

  noiseClap(time) {
    for (let layer = 0; layer < 2; layer += 1) {
      const noise = this.context.createBufferSource();
      const band = this.context.createBiquadFilter();
      const gain = this.context.createGain();
      noise.buffer = this.noiseBuffer;
      band.type = "bandpass";
      band.frequency.value = 1500;
      band.Q.value = 0.8;
      gain.gain.setValueAtTime(layer ? 0.025 : 0.055, time + layer * 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.09 + layer * 0.018);
      noise.connect(band).connect(gain).connect(this.musicBus);
      noise.start(time + layer * 0.018);
      noise.stop(time + 0.11 + layer * 0.018);
    }
  }

  acidBass(step, time, style) {
    const roots = [55, 49, 65.41, 58.27, 46.25];
    const root = roots[style] * ([1, 1, 1.5, 2][Math.floor(step / 16) % 4]);
    const patterns = [
      [0, 7, 0, 12, 0, 3, 7, 10],
      [0, 12, 7, 14, 0, 10, 7, 3],
      [0, 0, 7, 0, 12, 7, 5, 3],
      [0, 0, 0, 7, 0, 12, 0, 10],
      [0, 6, 1, 7, 0, 13, 6, 1]
    ];
    if (step % 2 !== 0 && style !== 1) return;
    const semitone = patterns[style][Math.floor(step / 2) % 8];
    this.synthNote(root * 2 ** (semitone / 12), time, 0.16, "sawtooth", 0.075, style);
  }

  arpeggio(step, time, style) {
    if (step % 2 !== (style === 2 ? 1 : 0)) return;
    const scales = [
      [0, 7, 12, 15],
      [0, 3, 7, 10],
      [0, 5, 7, 12],
      [0, 7, 10, 14],
      [0, 1, 6, 11]
    ];
    const roots = [220, 246.94, 196, 220, 164.81];
    const semitone = scales[style][Math.floor(step / 2) % scales[style].length];
    this.synthNote(roots[style] * 2 ** (semitone / 12), time, 0.09, "square", 0.022, style, true);
  }

  pad(time, style) {
    const roots = [220, 246.94, 196, 164.81, 185];
    this.synthNote(roots[style], time, 60 / this.bpm * 3.8, "triangle", 0.018, style, true);
    this.synthNote(roots[style] * 1.5, time + 0.02, 60 / this.bpm * 3.5, "triangle", 0.012, style, true);
  }

  synthNote(frequency, time, duration, wave, volume, style, wide = false) {
    const oscillator = this.context.createOscillator();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, time);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(wide ? 1900 : 850 + style * 160, time);
    filter.Q.value = wave === "sawtooth" ? 7 : 1;
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
    oscillator.connect(filter).connect(gain).connect(this.musicBus);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.03);
  }

  async playCustomTrack(track) {
    if (!track?.blob) return;
    const bytes = await track.blob.arrayBuffer();
    const buffer = await this.context.decodeAudioData(bytes.slice(0));
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(this.musicBus);
    source.start();
    this.customSource = source;
    this.origin = this.context.currentTime;
  }

  setCustomTrack(track) {
    this.customTrack = track ?? null;
    this.mode = track ? "custom" : "procedural";
  }

  setBpm(bpm) {
    const safeBpm = Math.max(70, Math.min(200, Number(bpm) || 128));
    this.bpm = safeBpm;
    if (this.customTrack) this.customTrack.bpm = safeBpm;
  }

  get currentTime() {
    return this.context?.currentTime ?? 0;
  }

  playSfx(name) {
    if (!this.context || this.context.state !== "running") return;
    const now = this.context.currentTime;
    const map = {
      jump: [320, 600, 0.12, "square", 0.08],
      doubleJump: [460, 920, 0.16, "square", 0.1],
      shot: [760, 420, 0.07, "square", 0.05],
      arpeggio: [520, 1100, 0.1, "sawtooth", 0.055],
      hurt: [160, 70, 0.22, "sawtooth", 0.11],
      switch: [440, 660, 0.08, "triangle", 0.07],
      pickup: [640, 1280, 0.18, "sine", 0.09],
      boss: [110, 55, 0.7, "sawtooth", 0.12],
      bass: [95, 42, 0.3, "sine", 0.16],
      drop: [260, 75, 0.12, "triangle", 0.08],
      victory: [440, 880, 0.55, "triangle", 0.13]
    };
    const config = map[name] ?? map.shot;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = config[3];
    oscillator.frequency.setValueAtTime(config[0], now);
    oscillator.frequency.exponentialRampToValueAtTime(config[1], now + config[2]);
    gain.gain.setValueAtTime(config[4], now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + config[2]);
    oscillator.connect(gain).connect(this.sfxBus);
    oscillator.start(now);
    oscillator.stop(now + config[2] + 0.02);
  }
}

export class RhythmClock {
  constructor(audio) {
    this.audio = audio;
    this.totalBeats = 0;
    this.beat = 1;
    this.beatInBar = 0;
    this.beatProgress = 0;
    this.lastBeat = -1;
  }

  update() {
    if (!this.audio.context) return;
    const duration = 60 / (this.audio.bpm || 128);
    const raw = Math.max(0, (this.audio.currentTime - this.audio.origin) / duration);
    this.totalBeats = Math.floor(raw);
    this.beatProgress = raw % 1;
    this.beatInBar = this.totalBeats % 4;
    this.beat = this.beatInBar + 1;
  }

  onBeat(window = 0.16) {
    return this.beatProgress < window || this.beatProgress > 1 - window;
  }

  changedBeat() {
    if (this.totalBeats === this.lastBeat) return false;
    this.lastBeat = this.totalBeats;
    return true;
  }
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DJ_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(DJ_STORE)) {
        request.result.createObjectStore(DJ_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveTrack(file, bpm) {
  const database = await openDatabase();
  const track = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    name: file.name.replace(/\.[^.]+$/, ""),
    blob: file,
    bpm,
    created: Date.now()
  };
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(DJ_STORE, "readwrite");
    transaction.objectStore(DJ_STORE).put(track);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
  return track;
}

export async function listTracks() {
  const database = await openDatabase();
  const tracks = await new Promise((resolve, reject) => {
    const request = database.transaction(DJ_STORE, "readonly").objectStore(DJ_STORE).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  database.close();
  return tracks.sort((a, b) => b.created - a.created);
}

export async function removeTrack(id) {
  const database = await openDatabase();
  await new Promise((resolve, reject) => {
    const transaction = database.transaction(DJ_STORE, "readwrite");
    transaction.objectStore(DJ_STORE).delete(id);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
  database.close();
}
