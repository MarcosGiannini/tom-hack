const collides = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export class Boss {
  constructor(stage, arenaX, floorY) {
    this.stage = stage;
    this.id = stage.id;
    this.name = stage.boss;
    this.arenaX = arenaX;
    this.floorY = floorY;
    this.w = this.id === "bass" ? 112 : this.id === "silence" ? 86 : 82;
    this.h = this.id === "bass" ? 108 : this.id === "silence" ? 116 : 94;
    this.x = arenaX + 560;
    this.y = floorY - this.h;
    this.vx = 0;
    this.vy = 0;
    this.maxHealth = stage.final ? 68 : 46;
    this.health = this.maxHealth;
    this.phase = 1;
    this.state = "intro";
    this.stateTimer = 1.4;
    this.attackIndex = 0;
    this.grounded = true;
    this.hitFlash = 0;
    this.defeated = false;
    this.invulnerable = 0;
  }

  update(dt, player, engine) {
    if (this.defeated) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    const clockRate = this.id === "tempo"
      ? (Math.sin(engine.time * 1.45) > 0 ? 1.65 : 0.62)
      : 1;
    this.stateTimer -= dt * (engine.halfTime > 0 ? 0.42 : 1) * clockRate;
    if (this.id === "silence" && this.health <= this.maxHealth / 2 && this.phase === 1) {
      this.phase = 2;
      this.state = "phase-shift";
      this.stateTimer = 1.8;
      engine.shake(12, 0.7);
      engine.audio.playSfx("boss");
      engine.toast("DR. SILENCIO · FASE 2");
    }
    if (this.stateTimer <= 0) {
      if (this.state.startsWith("telegraph-")) executeBossAttack(this, engine, player);
      else this.chooseAttack(engine);
    }
    if (this.state === "jump") {
      this.vy += 1750 * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.y + this.h >= this.floorY) {
        this.y = this.floorY - this.h;
        this.vy = 0;
        this.grounded = true;
        this.landAttack(engine, player);
        this.state = "recover";
        this.stateTimer = 0.7;
      }
    }
    if (collides(player, this)) player.damage(24, this);
  }

  chooseAttack(engine) {
    if (this.state === "intro" || this.state === "phase-shift") {
      this.state = "idle";
      this.stateTimer = 0.3;
      return;
    }
    if (this.id === "bass") return this.chooseBass(engine);
    if (this.id === "synth") return this.chooseSynth(engine);
    if (this.id === "tempo") return this.chooseTempo(engine);
    if (this.id === "strobe") return this.chooseStrobe(engine);

    const finalAttack = this.phase === 2 ? this.attackIndex % 4 : this.attackIndex % 2;
    this.attackIndex += 1;
    if (finalAttack === 0) return this.chooseBass(engine);
    if (finalAttack === 1) return this.chooseSynth(engine);
    if (finalAttack === 2) return this.chooseTempo(engine);
    return this.chooseStrobe(engine);
  }

  chooseBass(engine) {
    if (this.state === "recover") {
      this.state = "telegraph-jump";
      this.stateTimer = this.phase === 2 ? 0.65 : 0.85;
      return;
    }
    this.state = "telegraph-jump";
    this.stateTimer = this.phase === 2 ? 0.65 : 0.85;
    this.vx = -Math.sign(this.x - engine.player.x) * 190;
  }

  chooseSynth(engine) {
    this.state = "telegraph-laser";
    const beat = 60 / (engine.audio.bpm || this.stage.bpm);
    this.stateTimer = beat * (this.phase === 2 ? 1.5 : 2);
    this.laserTarget = clamp(engine.player.y + 27, 360, 590);
    this.laserDirection = engine.player.x < this.x ? -1 : 1;
  }

  chooseTempo(engine) {
    this.state = "telegraph-orbit";
    this.stateTimer = this.attackIndex % 2 ? 0.65 : 1.05;
  }

  chooseStrobe(engine) {
    this.state = "telegraph-bombs";
    this.stateTimer = 0.85;
    this.bombDirection = engine.player.x < this.x ? -1 : 1;
  }

  landAttack(engine) {
    if (this.state !== "jump") {
      if (this.state === "telegraph-jump") {
        this.state = "jump";
        this.stateTimer = 4;
        this.vy = -730;
        this.grounded = false;
        engine.audio.playSfx("drop");
      }
      return;
    }
    engine.shake(12, 0.35);
    engine.audio.playSfx("bass");
    for (const direction of [-1, 1]) {
      engine.addProjectile({
        owner: "enemy",
        x: this.x + this.w / 2,
        y: this.floorY - 20,
        w: 38,
        h: 20,
        vx: direction * (this.phase === 2 ? 390 : 320),
        vy: 0,
        damage: 20,
        color: this.stage.color,
        kind: "ground-wave",
        groundY: this.floorY
      });
    }
  }

  hurt(amount) {
    if (this.invulnerable > 0 || this.defeated) return false;
    this.health = Math.max(0, this.health - amount);
    this.hitFlash = 0.08;
    if (this.health <= 0) {
      this.defeated = true;
      this.state = "defeated";
    }
    return true;
  }

  draw(ctx, cameraX, time, comfort) {
    const x = Math.round(this.x - cameraX);
    const y = Math.round(this.y);
    ctx.save();
    ctx.translate(x, y);
    if (this.state.startsWith("telegraph") || this.state === "phase-shift") {
      ctx.globalAlpha = 0.35 + (comfort ? 0 : Math.sin(time * 18) * 0.15);
      ctx.strokeStyle = this.stage.color;
      ctx.lineWidth = 4;
      ctx.strokeRect(-12, -12, this.w + 24, this.h + 24);
      ctx.globalAlpha = 1;
    }
    const flash = this.hitFlash > 0 && !comfort;
    if (this.id === "bass") this.drawRex(ctx, flash);
    if (this.id === "synth") this.drawViper(ctx, time, flash);
    if (this.id === "tempo") this.drawClockwork(ctx, time, flash);
    if (this.id === "strobe") this.drawStrobe(ctx, time, flash);
    if (this.id === "silence") this.drawSilence(ctx, time, flash);

    if (this.state === "telegraph-laser") {
      const targetY = this.laserTarget - this.y;
      ctx.fillStyle = comfort ? "rgba(255,61,172,0.16)" : "rgba(255,61,172,0.3)";
      ctx.fillRect(this.laserDirection < 0 ? -800 : this.w, targetY - 6, 800, 12);
      ctx.fillStyle = "#ff3dac";
      ctx.fillRect(this.laserDirection < 0 ? -800 : this.w, targetY - 1, 800, 2);
    }
    if (this.state === "telegraph-orbit") {
      ctx.strokeStyle = "#f8f044";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.w / 2, this.h / 2, 72, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawRex(ctx, flash) {
    ctx.fillStyle = flash ? "#fff" : "#2a1534";
    ctx.fillRect(10, 20, this.w - 20, this.h - 20);
    ctx.fillStyle = this.stage.color;
    ctx.fillRect(0, 43, this.w, 28);
    ctx.fillRect(17, 0, 78, 42);
    ctx.fillStyle = "#0b0615";
    ctx.fillRect(25, 8, 30, 24);
    ctx.fillRect(61, 8, 30, 24);
    ctx.fillStyle = "#f7f5ff";
    ctx.fillRect(32, 14, 10, 5);
    ctx.fillRect(68, 14, 10, 5);
    ctx.fillStyle = "#ff3dac";
    ctx.fillRect(21, 83, 27, 25);
    ctx.fillRect(66, 83, 27, 25);
  }

  drawViper(ctx, time, flash) {
    const sway = Math.sin(time * 7) * 8;
    ctx.fillStyle = flash ? "#fff" : "#201044";
    for (let part = 0; part < 5; part += 1) {
      ctx.fillRect((part % 2 ? 9 : 22) + sway, part * 17, 42, 18);
    }
    ctx.fillStyle = this.stage.color;
    ctx.fillRect(12 + sway, 0, 58, 29);
    ctx.fillStyle = "#49f5ff";
    ctx.fillRect(19 + sway, 10, 9, 8);
    ctx.fillRect(47 + sway, 10, 9, 8);
    ctx.fillStyle = "#ff3dac";
    ctx.fillRect(0, 35, 18, 6);
    ctx.fillRect(64, 35, 18, 6);
  }

  drawClockwork(ctx, time, flash) {
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2);
    ctx.strokeStyle = flash ? "#fff" : this.stage.color;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(0, 0, 35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.rotate(time * 2);
    ctx.fillStyle = "#f8f044";
    ctx.fillRect(-4, -30, 8, 60);
    ctx.fillRect(-30, -4, 60, 8);
    ctx.restore();
    ctx.fillStyle = "#17132e";
    ctx.fillRect(12, 4, 58, 86);
    ctx.strokeStyle = this.stage.color;
    ctx.strokeRect(12, 4, 58, 86);
  }

  drawStrobe(ctx, time, flash) {
    ctx.fillStyle = flash ? "#fff" : "#33241b";
    ctx.fillRect(3, 10, this.w - 6, this.h - 10);
    ctx.fillStyle = this.stage.color;
    ctx.fillRect(0, 0, this.w, 12);
    ctx.fillRect(9, 22, 64, 36);
    ctx.fillStyle = "#ff3dac";
    ctx.fillRect(14, 27, 54, 26);
    ctx.fillStyle = "#f7f5ff";
    ctx.fillRect(19, 32, 10, 16);
    ctx.fillRect(53, 32, 10, 16);
    ctx.fillStyle = "#49f5ff";
    ctx.fillRect(13 + Math.sin(time * 10) * 5, 73, 24, 12);
    ctx.fillRect(47 - Math.sin(time * 10) * 5, 73, 24, 12);
  }

  drawSilence(ctx, time, flash) {
    ctx.fillStyle = flash ? "#fff" : "#130a23";
    ctx.fillRect(3, 18, this.w - 6, this.h - 18);
    ctx.fillStyle = this.phase === 2 ? "#ff3dac" : "#6d5b89";
    ctx.fillRect(11, 8, 64, 48);
    ctx.fillStyle = "#08030d";
    ctx.fillRect(17, 22, 52, 18);
    ctx.fillStyle = this.stage.accent;
    ctx.fillRect(24, 28, 9, 4);
    ctx.fillRect(53, 28, 9, 4);
    ctx.strokeStyle = this.stage.accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(43, 12);
    ctx.lineTo(43, -12 - Math.sin(time * 3) * 4);
    ctx.stroke();
    ctx.fillStyle = this.stage.color;
    ctx.fillRect(-8, 57, 28, 12);
    ctx.fillRect(this.w - 20, 57, 28, 12);
    ctx.fillRect(17, 91, 20, 25);
    ctx.fillRect(49, 91, 20, 25);
  }
}

export function executeBossAttack(boss, engine, player) {
  if (boss.defeated) return;
  if (boss.state === "telegraph-jump" && boss.stateTimer <= 0) boss.landAttack(engine);
  if (boss.state === "telegraph-laser" && boss.stateTimer <= 0) {
    engine.addProjectile({
      owner: "enemy",
      x: boss.laserDirection < 0 ? boss.x - 780 : boss.x + boss.w,
      y: boss.laserTarget,
      w: 780,
      h: 10,
      vx: 0,
      vy: 0,
      damage: 22,
      color: "#ff3dac",
      kind: "laser",
      ttl: 0.28
    });
    engine.shake(7, 0.25);
    boss.state = "recover";
    boss.stateTimer = boss.phase === 2 ? 0.65 : 1;
  }
  if (boss.state === "telegraph-orbit" && boss.stateTimer <= 0) {
    for (let ray = 0; ray < 10; ray += 1) {
      const angle = ray / 10 * Math.PI * 2;
      engine.addProjectile({
        owner: "enemy",
        x: boss.x + boss.w / 2,
        y: boss.y + boss.h / 2,
        w: 16,
        h: 16,
        vx: Math.cos(angle) * 220,
        vy: Math.sin(angle) * 220,
        damage: 13,
        color: "#f8f044",
        kind: "gear"
      });
    }
    boss.state = "recover";
    boss.stateTimer = boss.phase === 2 ? 0.75 : 1.15;
  }
  if (boss.state === "telegraph-bombs" && boss.stateTimer <= 0) {
    for (let bomb = 0; bomb < 3; bomb += 1) {
      engine.addProjectile({
        owner: "enemy",
        x: boss.x + boss.w / 2,
        y: boss.y + 28,
        w: 26,
        h: 26,
        vx: boss.bombDirection * (150 + bomb * 70),
        vy: -440 - bomb * 35,
        damage: 18,
        color: bomb % 2 ? "#ff3dac" : "#f8f044",
        kind: "bomb",
        gravity: 720,
        bounces: 3
      });
    }
    boss.state = "recover";
    boss.stateTimer = boss.phase === 2 ? 0.8 : 1.2;
  }
}
