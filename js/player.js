export const POWER_DEFINITIONS = {
  pulse: { name: "ONDA SONORA", color: "#49f5ff" },
  bass: { name: "BASS DROP", color: "#ff8b3d" },
  laser: { name: "LASER ARPEGGIO", color: "#d24cff" },
  halfTime: { name: "HALF-TIME", color: "#6b83ff" },
  doubleJump: { name: "808 DOUBLE JUMP", color: "#f8f044" }
};

const overlaps = (a, b) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

export class Player {
  constructor(progress, options, audio) {
    this.progress = progress;
    this.options = options;
    this.audio = audio;
    this.w = 34;
    this.h = 58;
    this.reset(70, 500);
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.face = 1;
    this.grounded = false;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.airJumpUsed = false;
    this.invulnerable = 0;
    this.shootCooldown = 0;
    this.animTime = 0;
    this.bassDropping = false;
    this.maxHealth = this.options.stress ? 150 : 100;
    this.health = this.maxHealth;
    this.lives = 3;
    this.selectedPower = 0;
    this.halfTimeCooldown = 0;
  }

  get powers() {
    return ["pulse", ...this.progress.powers];
  }

  get currentPower() {
    return this.powers[this.selectedPower % this.powers.length] ?? "pulse";
  }

  respawn(checkpoint) {
    this.x = checkpoint.x;
    this.y = checkpoint.y;
    this.vx = 0;
    this.vy = 0;
    this.invulnerable = 1.5;
    this.health = this.maxHealth;
    this.bassDropping = false;
  }

  switchPower() {
    this.selectedPower = (this.selectedPower + 1) % this.powers.length;
    this.audio.playSfx("switch");
    return this.currentPower;
  }

  update(dt, input, level, engine) {
    this.animTime += dt;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.shootCooldown = Math.max(0, this.shootCooldown - dt);
    this.halfTimeCooldown = Math.max(0, this.halfTimeCooldown - dt);
    this.coyote = this.grounded ? 0.11 : Math.max(0, this.coyote - dt);

    if (input.consume("switch")) {
      const power = this.switchPower();
      engine.onPowerChanged(POWER_DEFINITIONS[power]);
    }

    const direction = (input.isDown("right") ? 1 : 0) - (input.isDown("left") ? 1 : 0);
    if (direction) {
      this.face = direction;
      const target = direction * 320;
      const accel = this.grounded ? 2400 : 1450;
      this.vx += Math.sign(target - this.vx) * Math.min(Math.abs(target - this.vx), accel * dt);
    } else {
      const friction = this.grounded ? 2200 : 380;
      this.vx -= Math.sign(this.vx) * Math.min(Math.abs(this.vx), friction * dt);
    }

    if (input.consume("jump")) {
      this.jumpBuffer = 0.14;
    }
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    if (this.jumpBuffer > 0) {
      if (this.grounded || this.coyote > 0) {
        this.performJump(engine);
      } else if (
        this.currentPower === "doubleJump" &&
        !this.airJumpUsed
      ) {
        this.airJumpUsed = true;
        this.performJump(engine, true);
      }
    }
    if (input.wasReleased("jump") && this.vy < -210) this.vy *= 0.48;

    if (
      this.currentPower === "bass" &&
      !this.grounded &&
      input.consume("down") &&
      !this.bassDropping
    ) {
      this.bassDropping = true;
      this.vy = 900;
      this.vx *= 0.35;
      this.audio.playSfx("drop");
    }

    if (input.consume("shoot")) this.fire(engine);
    if (input.isDown("shoot") && this.shootCooldown <= 0) {
      if (this.currentPower === "pulse") this.fire(engine);
    }

    const gravity = this.bassDropping ? 3600 : 1900;
    this.vy = Math.min(this.vy + gravity * dt, 1050);
    this.moveX(dt, level);
    this.moveY(dt, level, engine);

    this.x = Math.max(0, Math.min(level.width - this.w, this.x));
    if (this.y > 840) this.damage(this.maxHealth, { x: this.x - 40 });
  }

  performJump(engine, airJump = false) {
    const beatBonus = engine.rhythm.onBeat();
    this.vy = -(airJump ? 710 : 720) - (beatBonus ? 45 : 0);
    this.grounded = false;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.audio.playSfx(airJump ? "doubleJump" : "jump");
    if (beatBonus) engine.flashBeat("¡ON BEAT! +IMPULSO");
    if (airJump) engine.particles(this.x + this.w / 2, this.y + this.h, POWER_DEFINITIONS.doubleJump.color, 14);
  }

  moveX(dt, level) {
    this.x += this.vx * dt;
    for (const platform of level.getSolidPlatforms()) {
      if (!overlaps(this, platform)) continue;
      if (this.vx > 0) this.x = platform.x - this.w;
      else if (this.vx < 0) this.x = platform.x + platform.w;
      this.vx = 0;
    }
  }

  moveY(dt, level, engine) {
    const previousBottom = this.y + this.h;
    this.y += this.vy * dt;
    this.grounded = false;

    for (const platform of level.getSolidPlatforms()) {
      if (!overlaps(this, platform)) continue;
      if (this.vy >= 0 && previousBottom <= platform.y + 8) {
        this.y = platform.y - this.h;
        this.vy = 0;
        this.grounded = true;
        this.airJumpUsed = false;
        if (this.bassDropping) this.finishBassDrop(engine, level, platform);
        this.bassDropping = false;
      } else if (this.vy < 0) {
        this.y = platform.y + platform.h;
        this.vy = 35;
      }
    }
  }

  finishBassDrop(engine, level, platform) {
    engine.particles(this.x + this.w / 2, platform.y, POWER_DEFINITIONS.bass.color, 28);
    engine.shake(8, 0.22);
    engine.damageRadius(this.x + this.w / 2, platform.y, 160, 4);
    level.breakBlocksNear(this.x + this.w / 2, platform.y);
    this.vy = -470;
    this.grounded = false;
    this.audio.playSfx("bass");
  }

  fire(engine) {
    if (this.shootCooldown > 0) return;
    const power = this.currentPower;
    if (power === "halfTime") {
      if (this.halfTimeCooldown > 0) return;
      engine.activateHalfTime();
      this.halfTimeCooldown = 8;
      this.shootCooldown = 0.3;
      return;
    }
    if (power === "doubleJump" || power === "bass") {
      engine.toast("ACTIVA ESTE PODER CON SU GESTO");
      return;
    }
    const onBeat = engine.rhythm.onBeat();
    const count = power === "laser" ? 3 : 1;
    const spread = power === "laser" ? 0.07 : 0.03;
    for (let index = 0; index < count; index += 1) {
      engine.addProjectile({
        owner: "player",
        x: this.face > 0 ? this.x + this.w : this.x,
        y: this.y + 25 + (index - 1) * 2,
        w: 22,
        h: 8,
        vx: this.face * 760,
        vy: (index - 1) * 32,
        damage: (power === "laser" ? 0.8 : 1) * (onBeat ? 1.7 : 1),
        color: POWER_DEFINITIONS[power].color,
        kind: power,
        delay: index * spread
      });
    }
    this.shootCooldown = power === "laser" ? 0.28 : 0.18;
    this.audio.playSfx(power === "laser" ? "arpeggio" : "shot");
    if (onBeat) engine.flashBeat("¡ON BEAT! +DAÑO");
  }

  damage(amount, source = { x: this.x }) {
    if (this.invulnerable > 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.invulnerable = 1;
    const direction = source.x < this.x + this.w / 2 ? 1 : -1;
    this.vx = direction * 390;
    this.vy = -390;
    this.audio.playSfx("hurt");
    return true;
  }

  draw(ctx, cameraX, comfort = false) {
    const x = Math.round(this.x - cameraX);
    const y = Math.round(this.y);
    if (!comfort && this.invulnerable > 0 && Math.floor(this.invulnerable * 12) % 2 === 0) return;
    const step = Math.sin(this.animTime * (this.grounded ? 16 : 7)) * 3;
    ctx.save();
    ctx.translate(x + this.w / 2, y);
    if (this.face < 0) ctx.scale(-1, 1);
    ctx.translate(-this.w / 2, 0);

    ctx.fillStyle = "#15102c";
    ctx.fillRect(5, 18, 27, 36);
    ctx.fillStyle = "#8b59ff";
    ctx.fillRect(7, 24, 23, 22);
    ctx.fillStyle = "#49f5ff";
    ctx.fillRect(0, 32, 8, 20);
    ctx.fillRect(27, 32, 8, 20);
    ctx.fillStyle = "#f2a879";
    ctx.fillRect(10, 7, 18, 17);
    ctx.fillStyle = "#20163a";
    ctx.fillRect(7, 3, 25, 8);
    ctx.fillRect(28, 8, 5, 18);
    ctx.fillStyle = "#ff3dac";
    ctx.fillRect(2, 9, 8, 17);
    ctx.fillStyle = "#49f5ff";
    ctx.fillRect(3, 13, 5, 8);
    ctx.fillStyle = "#f7f5ff";
    ctx.fillRect(24, 12, 4, 3);
    ctx.fillStyle = "#0b071c";
    ctx.fillRect(13, 45, 8, 13 + step);
    ctx.fillRect(23, 45, 8, 13 - step);
    ctx.fillStyle = "#ff3dac";
    ctx.fillRect(10, 56 + step, 12, 5);
    ctx.fillRect(22, 56 - step, 12, 5);
    if (this.currentPower !== "pulse") {
      ctx.fillStyle = POWER_DEFINITIONS[this.currentPower].color;
      ctx.fillRect(10, 35, 16, 4);
    }
    ctx.restore();
  }
}
