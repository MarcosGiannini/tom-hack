import { Boss } from "./bosses.js";
import { RhythmClock } from "./audio.js";
import { Level } from "./levels.js";
import { Player, POWER_DEFINITIONS } from "./player.js";

const VIEWPORT_WIDTH = 1280;
const VIEWPORT_HEIGHT = 720;
const overlaps = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export class GameEngine {
  constructor(canvas, input, audio, progress, options, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: false });
    this.ctx.imageSmoothingEnabled = false;
    this.input = input;
    this.audio = audio;
    this.progress = progress;
    this.options = options;
    this.callbacks = callbacks;
    this.rhythm = new RhythmClock(audio);
    this.status = "menu";
    this.lastTime = 0;
    this.time = 0;
    this.cameraX = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.shakePower = 0;
    this.shakeTimer = 0;
    this.projectiles = [];
    this.particles = [];
    this.halfTime = 0;
    this.checkpoint = null;
    this.arenaActive = false;
    this.boss = null;
    this.victoryTimer = 0;
    this.toastTimer = 0;
    this.hudTimer = 0;
    this.raf = this.raf.bind(this);
    requestAnimationFrame(this.raf);
  }

  start(stage) {
    this.stage = stage;
    this.level = new Level(stage, this.rhythm);
    this.player = new Player(this.progress, this.options, this.audio);
    this.player.reset(this.level.spawn.x, this.level.spawn.y);
    this.checkpoint = { ...this.level.spawn };
    this.boss = null;
    this.arenaActive = false;
    this.victoryTimer = 0;
    this.cameraX = 0;
    this.time = 0;
    this.halfTime = 0;
    this.projectiles.length = 0;
    this.particles.length = 0;
    this.status = "playing";
    this.lastTime = performance.now();
    this.input.clear();
    this.onPowerChanged(POWER_DEFINITIONS.pulse);
    this.callbacks.onState?.("playing");
  }

  pause() {
    if (this.status !== "playing") return;
    this.status = "paused";
    this.input.clear();
    this.callbacks.onState?.("paused");
  }

  resume() {
    if (this.status !== "paused") return;
    this.status = "playing";
    this.lastTime = performance.now();
    this.callbacks.onState?.("playing");
  }

  menu() {
    this.status = "menu";
    this.input.clear();
    this.audio.stopMusic();
    this.callbacks.onState?.("menu");
  }

  raf(timestamp) {
    const dt = Math.min(0.033, Math.max(0, (timestamp - this.lastTime) / 1000));
    this.lastTime = timestamp;
    this.input.update();
    if (this.status === "playing") {
      this.update(dt);
    } else {
      for (const action of ["left", "right", "up", "down", "jump", "shoot", "switch", "pause"]) {
        if (this.input.consume(action)) this.callbacks.onMenuInput?.(action);
      }
    }
    this.draw();
    this.input.endFrame();
    requestAnimationFrame(this.raf);
  }

  update(dt) {
    this.time += dt;
    this.rhythm.update();
    this.halfTime = Math.max(0, this.halfTime - dt);
    this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.input.consume("pause")) {
      this.callbacks.onPause?.();
      return;
    }

    this.player.update(dt, this.input, this.level, this);
    this.level.update(dt * (this.halfTime > 0 ? 0.42 : 1), this.player, this);
    this.updateCheckpoints();
    this.updateArena(dt);
    if (this.boss) this.boss.update(dt, this.player, this);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

    if (this.boss?.defeated) {
      this.victoryTimer += dt;
      if (this.victoryTimer === dt) this.audio.playSfx("victory");
      if (this.victoryTimer > 1.6) {
        this.status = "victory";
        this.callbacks.onVictory?.(this.stage);
      }
    }

    if (this.player.health <= 0) this.handleDeath();
    this.hudTimer -= dt;
    if (this.hudTimer <= 0) {
      this.callbacks.onHud?.({
        player: this.player,
        power: POWER_DEFINITIONS[this.player.currentPower],
        stage: this.stage,
        boss: this.boss,
        rhythm: this.rhythm,
        halfTime: this.halfTime
      });
      this.hudTimer = 0.04;
    }
  }

  updateCheckpoints() {
    if (this.arenaActive) return;
    if (this.options.stress) {
      const safeX = Math.floor(this.player.x / 420) * 420 + 70;
      const groundAtSafeX = this.level.platforms.find(
        (platform) =>
          platform.type === "ground" &&
          safeX >= platform.x + 20 &&
          safeX <= platform.x + platform.w - 40
      );
      if (groundAtSafeX && safeX > this.checkpoint.x) {
        this.checkpoint = { x: safeX, y: this.level.groundY - this.player.h - 8 };
      }
    }
    const candidate = this.level.checkpointFor(this.player.x);
    if (this.options.stress && candidate.x >= this.checkpoint.x) this.checkpoint = { ...candidate };
    else if (candidate.x > this.checkpoint.x && this.player.x > candidate.x + 30) this.checkpoint = { ...candidate };
  }

  updateArena(dt) {
    if (!this.arenaActive && this.player.x >= this.level.arenaX - 80) {
      this.arenaActive = true;
      this.boss = new Boss(this.stage, this.level.arenaX, this.level.groundY);
      this.audio.playSfx("boss");
      this.toast(`JEFE: ${this.stage.boss}`);
      this.projectiles = this.projectiles.filter((projectile) => projectile.owner !== "enemy");
    }
    if (!this.arenaActive) return;
    const leftWall = this.level.arenaX - 20;
    if (this.player.x < leftWall) {
      this.player.x = leftWall;
      this.player.vx = Math.max(0, this.player.vx);
    }
  }

  updateCamera(dt) {
    const target = this.arenaActive
      ? this.level.arenaX - 150
      : this.player.x - 400;
    const maxCamera = this.level.width - VIEWPORT_WIDTH;
    const clamped = Math.max(0, Math.min(maxCamera, target));
    this.cameraX += (clamped - this.cameraX) * Math.min(1, dt * 8);
    if (this.shakeTimer > 0) {
      this.shakeX = (Math.random() - 0.5) * this.shakePower * 2;
      this.shakeY = (Math.random() - 0.5) * this.shakePower * 2;
    } else {
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  updateProjectiles(dt) {
    const worldSpeed = this.halfTime > 0 ? 0.4 : 1;
    for (const projectile of this.projectiles) {
      if (projectile.delay > 0) {
        projectile.delay -= dt;
        continue;
      }
      projectile.ttl = (projectile.ttl ?? 5) - dt;
      const speed = projectile.owner === "enemy" ? worldSpeed : 1;
      projectile.x += projectile.vx * dt * speed;
      projectile.y += projectile.vy * dt * speed;
      if (projectile.gravity) projectile.vy += projectile.gravity * dt * speed;
      if (projectile.kind === "bomb" && projectile.y + projectile.h >= this.level.groundY && projectile.vy > 0) {
        projectile.y = this.level.groundY - projectile.h;
        projectile.vy = -Math.abs(projectile.vy) * 0.68;
        projectile.bounces = (projectile.bounces ?? 0) - 1;
        if (projectile.bounces < 0) projectile.ttl = 0;
        this.shake(3, 0.1);
      }
      if (projectile.kind === "ground-wave") projectile.y = this.level.groundY - projectile.h;
      if (projectile.x < -50 || projectile.x > this.level.width + 100 || projectile.ttl <= 0) {
        projectile.dead = true;
        continue;
      }

      if (projectile.owner === "player") {
        if (this.boss && !this.boss.defeated && overlaps(projectile, this.boss)) {
          if (this.boss.hurt(projectile.damage)) this.particles(projectile.x, projectile.y, projectile.color, 8);
          projectile.dead = true;
          continue;
        }
        for (const enemy of this.level.enemies) {
          if (enemy.dead || !overlaps(projectile, enemy)) continue;
          enemy.health -= projectile.damage;
          enemy.hitFlash = 0.1;
          this.particles(projectile.x, projectile.y, projectile.color, 6);
          projectile.dead = true;
          if (enemy.health <= 0) {
            enemy.dead = true;
            this.particles(enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, this.stage.color, 14);
          }
          break;
        }
      } else if (overlaps(projectile, this.player)) {
        if (this.player.damage(projectile.damage, projectile)) projectile.dead = true;
      }
    }
    this.projectiles = this.projectiles.filter((projectile) => !projectile.dead);
  }

  updateParticles(dt) {
    for (const particle of this.particles) {
      particle.life -= dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += 480 * dt;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
  }

  handleDeath() {
    if (this.options.stress) {
      this.player.respawn(this.checkpoint);
      this.toast("REINICIANDO DESDE CHECKPOINT");
      return;
    }
    this.player.lives -= 1;
    if (this.player.lives <= 0) {
      this.status = "gameover";
      this.callbacks.onGameOver?.();
      return;
    }
    this.player.respawn(this.checkpoint);
    if (this.arenaActive) {
      this.player.x = this.level.arenaX + 10;
      this.player.health = this.player.maxHealth;
    }
    this.toast(`${this.player.lives} VIDAS RESTANTES`);
  }

  addProjectile(projectile) {
    this.projectiles.push({
      ttl: 5,
      delay: 0,
      dead: false,
      ...projectile
    });
  }

  damageRadius(x, y, radius, damage) {
    for (const enemy of this.level.enemies) {
      if (enemy.dead) continue;
      const distance = Math.hypot(enemy.x + enemy.w / 2 - x, enemy.y + enemy.h / 2 - y);
      if (distance <= radius) enemy.dead = (enemy.health -= damage) <= 0;
    }
    if (this.boss && !this.boss.defeated) {
      const distance = Math.hypot(this.boss.x + this.boss.w / 2 - x, this.boss.y + this.boss.h / 2 - y);
      if (distance <= radius) this.boss.hurt(damage);
    }
  }

  particles(x, y, color, count = 12) {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 70 + Math.random() * 220;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 100,
        color,
        life: 0.25 + Math.random() * 0.45,
        size: 3 + Math.random() * 4
      });
    }
  }

  shake(power, seconds) {
    if (this.options.comfort) {
      this.shakePower = power * 0.2;
      this.shakeTimer = seconds * 0.3;
    } else {
      this.shakePower = power;
      this.shakeTimer = seconds;
    }
  }

  activateHalfTime() {
    this.halfTime = 4;
    this.audio.playSfx("switch");
    this.toast("HALF-TIME · 4 S");
    this.particles(this.player.x + 17, this.player.y + 28, POWER_DEFINITIONS.halfTime.color, 24);
  }

  onPowerChanged(power) {
    this.toast(power.name);
    this.callbacks.onPowerChanged?.(power);
  }

  flashBeat(message) {
    this.toast(message);
  }

  toast(message) {
    this.callbacks.onToast?.(message);
  }

  draw() {
    const ctx = this.ctx;
    ctx.setTransform(
      this.canvas.width / VIEWPORT_WIDTH,
      0,
      0,
      this.canvas.height / VIEWPORT_HEIGHT,
      0,
      0
    );
    ctx.save();
    if (this.status === "menu" || !this.level) {
      this.drawAttractScreen(ctx);
      ctx.restore();
      return;
    }
    ctx.translate(this.shakeX, this.shakeY);
    this.level.draw(ctx, this.cameraX, this.time, this.options.comfort);
    this.drawArena(ctx);
    if (this.boss) this.boss.draw(ctx, this.cameraX, this.time, this.options.comfort);
    this.player.draw(ctx, this.cameraX, this.options.comfort);
    this.drawProjectiles(ctx);
    this.drawParticles(ctx);
    if (this.halfTime > 0) {
      ctx.fillStyle = "rgba(80,110,255,0.09)";
      ctx.fillRect(0, 0, VIEWPORT_WIDTH, VIEWPORT_HEIGHT);
    }
    ctx.restore();
  }

  drawAttractScreen(ctx) {
    const gradient = ctx.createLinearGradient(0, 0, 0, 720);
    gradient.addColorStop(0, "#10082e");
    gradient.addColorStop(1, "#06030e");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1280, 720);
    const t = performance.now() / 1000;
    for (let i = 0; i < 18; i += 1) {
      const x = (i * 97 + t * (i % 2 ? 17 : -11)) % 1380 - 40;
      const height = 80 + (i * 47) % 240;
      ctx.fillStyle = i % 3 === 0 ? "rgba(255,61,172,0.09)" : "rgba(73,245,255,0.07)";
      ctx.fillRect(x, 650 - height, 48, height);
    }
    ctx.fillStyle = "#49f5ff";
    ctx.fillRect(0, 650, 1280, 3);
    ctx.fillStyle = "rgba(73,245,255,0.12)";
    for (let x = 0; x < 1280; x += 64) ctx.fillRect(x, 652, 2, 68);
    for (let y = 670; y < 720; y += 18) ctx.fillRect(0, y, 1280, 1);
  }

  drawArena(ctx) {
    if (!this.arenaActive) {
      const gateX = this.level.arenaX - this.cameraX;
      ctx.fillStyle = "rgba(73,245,255,0.15)";
      ctx.fillRect(gateX, 270, 4, 355);
      ctx.strokeStyle = this.stage.color;
      ctx.setLineDash([8, 10]);
      ctx.strokeRect(gateX - 8, 270, 16, 355);
      ctx.setLineDash([]);
      return;
    }
    ctx.fillStyle = "rgba(255,61,172,0.12)";
    ctx.fillRect(this.level.arenaX - 20 - this.cameraX, 150, 5, 475);
  }

  drawProjectiles(ctx) {
    for (const projectile of this.projectiles) {
      if (projectile.delay > 0) continue;
      const x = projectile.x - this.cameraX;
      if (x < -projectile.w || x > VIEWPORT_WIDTH) continue;
      ctx.fillStyle = projectile.color;
      if (projectile.kind === "laser") {
        ctx.globalAlpha = this.options.comfort ? 0.55 : 0.82;
        ctx.fillRect(x, projectile.y, projectile.w, projectile.h);
        ctx.globalAlpha = 1;
      } else if (projectile.kind === "ground-wave") {
        ctx.beginPath();
        ctx.moveTo(x, projectile.y + projectile.h);
        ctx.lineTo(x + projectile.w / 2, projectile.y);
        ctx.lineTo(x + projectile.w, projectile.y + projectile.h);
        ctx.fill();
      } else {
        ctx.fillRect(x, projectile.y, projectile.w, projectile.h);
        ctx.fillStyle = "#f7f5ff";
        ctx.fillRect(x + 2, projectile.y + 2, Math.max(2, projectile.w - 7), Math.max(2, projectile.h / 3));
      }
    }
  }

  drawParticles(ctx) {
    for (const particle of this.particles) {
      ctx.globalAlpha = Math.min(1, particle.life * 3);
      ctx.fillStyle = particle.color;
      ctx.fillRect(Math.round(particle.x - this.cameraX), Math.round(particle.y), particle.size, particle.size);
    }
    ctx.globalAlpha = 1;
  }
}
