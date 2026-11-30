const STAGES = [
  {
    id: "bass",
    index: 1,
    boss: "SUB-WOOFER REX",
    world: "FASE BAJO PROFUNDO",
    subtitle: "Pista sísmica · 122 BPM",
    bpm: 122,
    power: "BASS DROP",
    color: "#ff8b3d",
    floor: "#30152b",
    sky: "#140b28",
    accent: "#ff6b35"
  },
  {
    id: "synth",
    index: 2,
    boss: "SYNTH-WAVE VIPER",
    world: "FASE NEÓN SYNTH",
    subtitle: "Autopista láser · 138 BPM",
    bpm: 138,
    power: "LASER ARPEGGIO",
    color: "#d24cff",
    floor: "#21124a",
    sky: "#0b0d30",
    accent: "#49f5ff"
  },
  {
    id: "tempo",
    index: 3,
    boss: "TEMPO CLOCKWORK",
    world: "FASE RELOJ BPM",
    subtitle: "Engranajes temporales · 110 BPM",
    bpm: 110,
    power: "HALF-TIME",
    color: "#6b83ff",
    floor: "#1a2449",
    sky: "#0a1228",
    accent: "#f8f044"
  },
  {
    id: "strobe",
    index: 4,
    boss: "STROBE-BOT 808",
    world: "FASE CAJA DE RITMOS",
    subtitle: "Fábrica percusiva · 128 BPM",
    bpm: 128,
    power: "808 DOUBLE JUMP",
    color: "#f8f044",
    floor: "#38251a",
    sky: "#171122",
    accent: "#ff3dac"
  },
  {
    id: "silence",
    index: 5,
    boss: "DR. SILENCIO",
    world: "NÚCLEO DEL SILENCIO",
    subtitle: "Antítesis sonora · 144 BPM",
    bpm: 144,
    power: "LA MÚSICA GANA",
    color: "#ff3dac",
    floor: "#250c30",
    sky: "#06030d",
    accent: "#49f5ff",
    final: true
  }
];

export { STAGES };

export function getStage(id) {
  return STAGES.find((stage) => stage.id === id) ?? STAGES[0];
}

const overlaps = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export class Level {
  constructor(stage, rhythm) {
    this.stage = stage;
    this.rhythm = rhythm;
    this.width = stage.final ? 4700 : 4300;
    this.arenaX = this.width - 920;
    this.groundY = 625;
    this.spawn = { x: 70, y: 520 };
    this.platforms = this.buildPlatforms();
    this.blocks = this.buildBlocks();
    this.hazards = this.buildHazards();
    this.enemies = this.buildEnemies();
    this.pickups = this.buildPickups();
    this.checkpoints = this.buildCheckpoints();
    this.bossStarted = false;
    this.platformBeats = 0;
    this.platformBeatProgress = 0;
  }

  buildPlatforms() {
    const groundSegments = [
      [0, 690], [760, 700], [1540, 540], [2180, 620], [2900, 830], [3820, this.width - 3820]
    ];
    if (this.stage.final) {
      groundSegments[4][1] = 760;
      groundSegments[5] = [3740, this.width - 3740];
    }
    const platforms = groundSegments.map(([x, w]) => ({ x, y: this.groundY, w, h: 95, type: "ground" }));
    platforms.push(
      { x: 680, y: 570, w: 90, h: 24, type: "neon", phase: 0 },
      { x: 1450, y: 555, w: 90, h: 24, type: "neon", phase: 1 },
      { x: 2070, y: 540, w: 110, h: 24, type: "neon", phase: 0 },
      { x: 2790, y: 550, w: 110, h: 24, type: "neon", phase: 1 },
      { x: 3720, y: 555, w: 100, h: 24, type: "neon", phase: 0 },
      { x: 350, y: 480, w: 180, h: 24, type: "platform" },
      { x: 900, y: 475, w: 210, h: 24, type: "platform" },
      { x: 1180, y: 380, w: 150, h: 24, type: "platform" },
      { x: 1660, y: 470, w: 180, h: 24, type: "platform" },
      { x: 2320, y: 440, w: 210, h: 24, type: "platform" },
      { x: 2590, y: 360, w: 150, h: 24, type: "platform" },
      { x: 3140, y: 475, w: 230, h: 24, type: "platform" },
      { x: 3460, y: 390, w: 120, h: 24, type: "platform" }
    );
    return platforms;
  }

  buildBlocks() {
    return [
      { x: 1030, y: 415, w: 48, h: 48 },
      { x: 1078, y: 415, w: 48, h: 48 },
      { x: 2435, y: 380, w: 48, h: 48 },
      { x: 2483, y: 380, w: 48, h: 48 },
      { x: 3230, y: 415, w: 48, h: 48 }
    ].map((block) => ({ ...block, broken: false }));
  }

  buildHazards() {
    return [
      { x: 690, y: 670, w: 70, h: 50, type: "spikes" },
      { x: 1460, y: 670, w: 80, h: 50, type: "spikes" },
      { x: 2080, y: 670, w: 100, h: 50, type: "spikes" },
      { x: 2800, y: 670, w: 100, h: 50, type: "spikes" },
      { x: 3740, y: 670, w: 80, h: 50, type: "spikes" }
    ];
  }

  buildEnemies() {
    const positions = [580, 930, 1260, 1780, 2370, 2680, 3210, 3520];
    return positions.map((x, index) => ({
      type: index % 3 === 0 ? "crawler" : index % 3 === 1 ? "drone" : "walker",
      x,
      originX: x,
      y: index % 3 === 1 ? 330 : 580,
      w: index % 3 === 1 ? 42 : 38,
      h: index % 3 === 1 ? 32 : 40,
      vx: index % 2 ? 64 : -64,
      health: 2,
      maxHealth: 2,
      shootTimer: 1.4 + (index % 3) * 0.5,
      phase: index,
      dead: false,
      hitFlash: 0
    }));
  }

  buildPickups() {
    return [
      [430, 440], [1210, 330], [1710, 420], [2610, 310], [3500, 340]
    ].map(([x, y]) => ({ x, y, w: 24, h: 24, collected: false, phase: x / 100 }));
  }

  buildCheckpoints() {
    return [
      { x: 780, y: 520 },
      { x: 1570, y: 520 },
      { x: 2200, y: 520 },
      { x: 2920, y: 520 }
    ];
  }

  isPlatformActive(platform) {
    if (platform.type !== "neon") return true;
    const cycle = Math.floor(this.platformBeats / 4) % 2;
    return platform.phase === cycle;
  }

  getSolidPlatforms() {
    return [
      ...this.platforms.filter((platform) => this.isPlatformActive(platform)),
      ...this.blocks.filter((block) => !block.broken)
    ];
  }

  isBlockedByArena(entity) {
    return entity.x + entity.w > this.arenaX - 20;
  }

  breakBlocksNear(x, y) {
    for (const block of this.blocks) {
      if (!block.broken && Math.abs(block.x + block.w / 2 - x) < 120 && Math.abs(block.y - y) < 120) {
        block.broken = true;
      }
    }
  }

  checkpointFor(x) {
    let checkpoint = this.spawn;
    for (const item of this.checkpoints) {
      if (x > item.x - 60) checkpoint = item;
    }
    return checkpoint;
  }

  update(dt, player, engine) {
    const beatsElapsed = dt * (this.rhythm.audio.bpm || 128) / 60;
    this.platformBeats += beatsElapsed;
    this.platformBeatProgress = this.platformBeats % 1;
    for (const hazard of this.hazards) {
      if (overlaps(player, hazard)) player.damage(this.stage.final ? 28 : 22, hazard);
    }

    for (const pickup of this.pickups) {
      if (pickup.collected || !overlaps(player, pickup)) continue;
      pickup.collected = true;
      player.health = Math.min(player.maxHealth, player.health + 25);
      engine.audio.playSfx("pickup");
      engine.particles(pickup.x + 12, pickup.y + 12, this.stage.color, 10);
    }

    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      const speed = engine.halfTime > 0 ? 0.35 : 1;
      if (enemy.type === "drone") {
        enemy.x = enemy.originX + Math.sin(engine.time * 1.3 + enemy.phase) * 65;
        enemy.y += Math.sin(engine.time * 2.2 + enemy.phase) * 7 * dt;
      } else {
        enemy.x += enemy.vx * dt * speed;
        if (Math.abs(enemy.x - enemy.originX) > 110) enemy.vx *= -1;
      }
      enemy.shootTimer -= dt * speed;
      if (enemy.shootTimer <= 0 && enemy.type === "drone") {
        const dx = player.x - enemy.x;
        const dy = player.y + 24 - (enemy.y + 16);
        const length = Math.hypot(dx, dy) || 1;
        engine.addProjectile({
          owner: "enemy",
          x: enemy.x + 10,
          y: enemy.y + 12,
          w: 12,
          h: 12,
          vx: dx / length * 180,
          vy: dy / length * 180,
          damage: 14,
          color: this.stage.color,
          kind: "enemy"
        });
        enemy.shootTimer = 2.4;
      }
      if (overlaps(player, enemy)) player.damage(18, enemy);
    }
  }

  draw(ctx, cameraX, time, comfort) {
    this.drawBackground(ctx, cameraX, time, comfort);
    for (const platform of this.platforms) this.drawPlatform(ctx, platform, cameraX, comfort);
    for (const block of this.blocks) {
      if (block.broken) continue;
      const x = block.x - cameraX;
      if (x < -block.w || x > 1280) continue;
      ctx.fillStyle = "#241442";
      ctx.fillRect(x, block.y, block.w, block.h);
      ctx.strokeStyle = this.stage.color;
      ctx.strokeRect(x + 1, block.y + 1, block.w - 2, block.h - 2);
      ctx.fillStyle = this.stage.color;
      ctx.fillRect(x + 9, block.y + 20, 30, 3);
      ctx.fillRect(x + 22, block.y + 9, 3, 30);
    }
    for (const hazard of this.hazards) this.drawHazard(ctx, hazard, cameraX);
    for (const pickup of this.pickups) {
      if (pickup.collected) continue;
      const x = pickup.x - cameraX;
      const pulse = 1 + Math.sin(time * 5 + pickup.phase) * 0.12;
      ctx.save();
      ctx.translate(x + 12, pickup.y + 12);
      ctx.scale(pulse, pulse);
      ctx.rotate(time);
      ctx.fillStyle = "#f7f5ff";
      ctx.fillRect(-7, -7, 14, 14);
      ctx.fillStyle = this.stage.color;
      ctx.fillRect(-4, -4, 8, 8);
      ctx.restore();
    }
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      this.drawEnemy(ctx, enemy, cameraX, time);
    }
  }

  drawBackground(ctx, cameraX, time, comfort) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 720);
    gradient.addColorStop(0, this.stage.sky);
    gradient.addColorStop(1, "#100820");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1280, 720);

    ctx.fillStyle = "rgba(255,255,255,0.035)";
    for (let i = 0; i < 26; i += 1) {
      const x = ((i * 197 - cameraX * 0.12) % 1480 + 1480) % 1480 - 100;
      ctx.fillRect(x, 90 + (i * 79) % 310, 2, 2);
    }
    ctx.fillStyle = this.stage.floor;
    const offset = -(cameraX * 0.22) % 320;
    for (let i = -1; i < 7; i += 1) {
      const x = offset + i * 320;
      const height = 150 + ((i + 12) % 4) * 38;
      ctx.fillRect(x, 625 - height, 230, height);
      ctx.fillStyle = this.stage.accent;
      ctx.globalAlpha = comfort ? 0.08 : 0.14;
      for (let row = 0; row < 6; row += 1) {
        ctx.fillRect(x + 22, 630 - height + row * 24, 180, 2);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = this.stage.floor;
    }
    const floorGradient = ctx.createLinearGradient(0, 560, 0, 720);
    floorGradient.addColorStop(0, "rgba(0,0,0,0)");
    floorGradient.addColorStop(1, this.stage.sky);
    ctx.fillStyle = floorGradient;
    ctx.fillRect(0, 560, 1280, 160);
  }

  drawPlatform(ctx, platform, cameraX, comfort) {
    const x = platform.x - cameraX;
    if (x + platform.w < 0 || x > 1280) return;
    const active = this.isPlatformActive(platform);
    if (platform.type === "neon") {
      if (!active && !comfort) ctx.globalAlpha = 0.18;
      else if (!active) ctx.globalAlpha = 0.1;
      ctx.fillStyle = active ? this.stage.color : "#322b44";
      ctx.fillRect(x, platform.y, platform.w, platform.h);
      if (active) {
        ctx.fillStyle = "#f7f5ff";
        ctx.fillRect(x, platform.y, platform.w, 4);
      }
      if (Math.floor(this.platformBeats) % 4 === 3 && this.platformBeatProgress > 0.62) {
        ctx.strokeStyle = "#f8f044";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.strokeRect(x - 3, platform.y - 3, platform.w + 6, platform.h + 6);
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
      return;
    }
    ctx.fillStyle = this.stage.floor;
    ctx.fillRect(x, platform.y, platform.w, platform.h);
    ctx.fillStyle = this.stage.color;
    ctx.fillRect(x, platform.y, platform.w, 5);
    ctx.fillStyle = comfort ? "#241638" : "rgba(139,89,255,0.3)";
    for (let line = 17; line < platform.h; line += 22) ctx.fillRect(x, platform.y + line, platform.w, 2);
  }

  drawHazard(ctx, hazard, cameraX) {
    const x = hazard.x - cameraX;
    if (x + hazard.w < 0 || x > 1280) return;
    ctx.fillStyle = this.stage.accent;
    const count = Math.ceil(hazard.w / 20);
    for (let i = 0; i < count; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x + i * 20, hazard.y + hazard.h);
      ctx.lineTo(x + i * 20 + 10, hazard.y);
      ctx.lineTo(x + i * 20 + 20, hazard.y + hazard.h);
      ctx.fill();
    }
  }

  drawEnemy(ctx, enemy, cameraX, time) {
    const x = enemy.x - cameraX;
    if (x + enemy.w < 0 || x > 1280) return;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(enemy.y));
    ctx.fillStyle = enemy.hitFlash > 0 ? "#ffffff" : "#20133a";
    ctx.fillRect(0, 0, enemy.w, enemy.h);
    ctx.fillStyle = this.stage.color;
    if (enemy.type === "drone") {
      ctx.fillRect(-8, 9, 8, 8);
      ctx.fillRect(enemy.w, 9, 8, 8);
      ctx.fillRect(10, 9, enemy.w - 20, 9);
    } else if (enemy.type === "crawler") {
      ctx.fillRect(5, 7, enemy.w - 10, 10);
      ctx.fillRect(2, enemy.h - 6, 10, 6 + Math.sin(time * 12) * 3);
      ctx.fillRect(enemy.w - 12, enemy.h - 6, 10, 6 - Math.sin(time * 12) * 3);
    } else {
      ctx.fillRect(5, 5, enemy.w - 10, 9);
      ctx.fillRect(6, 22, 9, 18);
      ctx.fillRect(enemy.w - 15, 22, 9, 18);
    }
    ctx.fillStyle = "#f7f5ff";
    ctx.fillRect(enemy.w / 2 - 7, 16, 14, 4);
    ctx.restore();
  }
}
