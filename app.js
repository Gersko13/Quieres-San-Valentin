// app.js
(() => {
  "use strict";

  /*************************************************************************
   * CONFIG EDITABLE (ajusta fácil)
   *************************************************************************/
  const CFG = {
    // Física / movimiento
    gravity: 2400,            // px/s^2
    jumpVel: 860,             // px/s
    moveSpeed: 280,           // px/s
    airControl: 0.75,
    friction: 0.86,

    // Combate
    playerMaxLife: 3,
    invulnTime: 0.9,          // s
    attackTime: 0.22,         // s
    attackRange: 64,          // px
    monsterHitsToDefeat: 3,

    // Cámara / mundo
    groundH: 118,             // altura del suelo
    camLerp: 0.12,
    worldPadding: 80,

    // Auto avance si no hay input
    autoWalkSpeed: 110,       // px/s
    idleHintDelay: 2.4,       // s

    // Typing effect
    typingSpeed: 44,          // chars/second

    // NO button logic
    noMaxClicks: 12,
    yesGrowPerNo: 0.15,       // escala adicional por cada NO
    noEscapeMax: 54,          // px de “escape”
  };

  const NO_PHRASES = [
    "¿Estás segura?",
    "Piénsalo una vez más…",
    "Yo sé que quieres 😳",
    "Última oportunidad…",
    "No seas malita 😅",
    "Di que sí 💘",
    "Te prometo que será lindo",
    "Vamos, una aventura más ✨",
    "Mi corazón ya dijo que sí…",
    "Solo un ‘sí’ chiquitito 🙈",
    "¿Y si lo intentamos? 💞",
    "Te invito a sonreír conmigo 😊",
    "Tu ‘sí’ se vería precioso",
    "Dale… yo te cuido 💗",
    "Ok… pero mírame tantito 🥺",
  ];

  /*************************************************************************
   * DOM
   *************************************************************************/
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  const elFade = document.getElementById("fade");
  const elDialog = document.getElementById("dialog");
  const elDialogText = document.getElementById("dialogText");
  const elSpeaker = document.getElementById("speaker");
  const elSkipHint = document.getElementById("skipHint");

  const elIntroOverlay = document.getElementById("introOverlay");
  const btnStart = document.getElementById("btnStart");

  const elFinalOverlay = document.getElementById("finalOverlay");
  const btnYes = document.getElementById("btnYes");
  const btnNo = document.getElementById("btnNo");
  const btnRow = document.getElementById("btnRow");
  const elCelebrate = document.getElementById("celebrate");
  const elCelebrateTitle = document.getElementById("celebrateTitle");
  const elCelebrateText = document.getElementById("celebrateText");
  const btnReplay = document.getElementById("btnReplay");

  const elHudLife = document.getElementById("life");
  const elSceneTag = document.getElementById("sceneTag");
  const elHintTop = document.getElementById("hintTop");

  const elMobileControls = document.getElementById("mobileControls");

  /*************************************************************************
   * HiDPI canvas scaling
   *************************************************************************/
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const w = Math.floor(rect.width * dpr);
    const h = Math.floor(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); // draw in CSS pixels
  }
  window.addEventListener("resize", resizeCanvas);

  /*************************************************************************
   * Input
   *************************************************************************/
  const input = {
    left: false,
    right: false,
    jump: false,
    attack: false,
    anySince: 0, // seconds since last input
  };

  function markInput() {
    input.anySince = 0;
  }

  const KEYMAP = new Map([
    ["ArrowLeft", "left"],
    ["ArrowRight", "right"],
    ["Space", "jump"],
    ["KeyA", "attack"],
    ["KeyX", "attack"],
  ]);

  window.addEventListener("keydown", (e) => {
    const k = KEYMAP.get(e.code);
    if (!k) return;
    e.preventDefault();
    input[k] = true;
    markInput();
  });

  window.addEventListener("keyup", (e) => {
    const k = KEYMAP.get(e.code);
    if (!k) return;
    e.preventDefault();
    input[k] = false;
    markInput();
  });

  // Tap / Enter to skip typing
  window.addEventListener("pointerdown", () => {
    if (typing.active) typing.skip = true;
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && typing.active) typing.skip = true;
  });

  // Mobile controls
  const isTouch = "ontouchstart" in window || navigator.maxTouchPoints > 0;
  elMobileControls.setAttribute("aria-hidden", String(!isTouch));
  elHintTop.textContent = isTouch ? "Usa los botones en pantalla" : "Flechas + Espacio + A/X";

  function bindPadButtons() {
    const buttons = elMobileControls.querySelectorAll(".padBtn");
    buttons.forEach((b) => {
      const code = b.getAttribute("data-key");
      const mapped = KEYMAP.get(code === "Space" ? "Space" : code);
      if (!mapped) return;

      const down = (ev) => {
        ev.preventDefault();
        input[mapped] = true;
        markInput();
      };
      const up = (ev) => {
        ev.preventDefault();
        input[mapped] = false;
        markInput();
      };

      b.addEventListener("pointerdown", down);
      b.addEventListener("pointerup", up);
      b.addEventListener("pointercancel", up);
      b.addEventListener("pointerleave", up);
    });
  }
  bindPadButtons();

  /*************************************************************************
   * Typing effect
   *************************************************************************/
  const typing = {
    active: false,
    skip: false,
    text: "",
    shown: "",
    t: 0,
    speaker: "Narrador",
    start(speaker, text) {
      this.active = true;
      this.skip = false;
      this.text = text;
      this.shown = "";
      this.t = 0;
      this.speaker = speaker || "Narrador";
      elSpeaker.textContent = this.speaker;
      elDialogText.textContent = "";
      elSkipHint.style.opacity = "1";
    },
    update(dt) {
      if (!this.active) return;
      if (this.skip) {
        this.shown = this.text;
        elDialogText.textContent = this.shown;
        this.active = false;
        elSkipHint.style.opacity = "0.35";
        return;
      }
      this.t += dt * CFG.typingSpeed;
      const n = Math.floor(this.t);
      const next = this.text.slice(0, n);
      if (next !== this.shown) {
        this.shown = next;
        elDialogText.textContent = this.shown;
      }
      if (this.shown.length >= this.text.length) {
        this.active = false;
        elSkipHint.style.opacity = "0.35";
      }
    },
  };

  /*************************************************************************
   * Utility
   *************************************************************************/
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  function aabb(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function nowSec() {
    return performance.now() / 1000;
  }

  /*************************************************************************
   * World / entities
   *************************************************************************/
  const world = {
    w: 2400,
    h: 720,
    groundY: 0, // computed per resize (CSS pixels)
  };

  const cam = {
    x: 0,
    y: 0,
  };

  function updateGround() {
    const rect = canvas.getBoundingClientRect();
    world.h = rect.height;
    world.w = rect.width; // camera view width (world can be larger)
    world.groundY = rect.height - CFG.groundH;
  }

  class Player {
    constructor() {
      this.w = 44;
      this.h = 58;
      this.x = 120;
      this.y = 0;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1; // 1 right, -1 left
      this.onGround = false;

      this.life = CFG.playerMaxLife;
      this.invuln = 0;
      this.attack = 0;

      this.anim = {
        walk: 0,
        bob: 0,
      };
    }

    reset(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;
      this.onGround = false;
      this.life = CFG.playerMaxLife;
      this.invuln = 0;
      this.attack = 0;
    }

    rect() {
      return { x: this.x, y: this.y, w: this.w, h: this.h };
    }

    hurt(dir) {
      if (this.invuln > 0) return;
      this.life = Math.max(0, this.life - 1);
      this.invuln = CFG.invulnTime;
      this.vx = 380 * dir;
      this.vy = -420;
    }

    update(dt, bounds) {
      // timers
      this.invuln = Math.max(0, this.invuln - dt);
      this.attack = Math.max(0, this.attack - dt);

      // input
      const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (move !== 0) this.facing = Math.sign(move);

      const speed = this.onGround ? CFG.moveSpeed : CFG.moveSpeed * CFG.airControl;
      const targetVx = move * speed;
      this.vx = lerp(this.vx, targetVx, this.onGround ? 0.22 : 0.10);

      // friction when no input on ground
      if (this.onGround && move === 0) this.vx *= CFG.friction;

      // jump
      if (input.jump && this.onGround) {
        this.vy = -CFG.jumpVel;
        this.onGround = false;
      }

      // attack (edge-trigger-ish)
      if (input.attack && this.attack <= 0) {
        this.attack = CFG.attackTime;
      }

      // gravity
      this.vy += CFG.gravity * dt;

      // integrate
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // bounds
      const leftBound = bounds?.minX ?? -999999;
      const rightBound = bounds?.maxX ?? 999999;

      this.x = clamp(this.x, leftBound, rightBound - this.w);

      // ground
      if (this.y + this.h >= world.groundY) {
        this.y = world.groundY - this.h;
        this.vy = 0;
        this.onGround = true;
      } else {
        this.onGround = false;
      }

      // anim
      this.anim.walk += Math.abs(this.vx) * dt * 0.035;
      this.anim.bob += dt * 4.2;
    }

    attackBox() {
      if (this.attack <= 0) return null;
      const range = CFG.attackRange;
      const ax = this.facing === 1 ? this.x + this.w : this.x - range;
      return { x: ax, y: this.y + 10, w: range, h: this.h - 16 };
    }

    draw(g, ox, oy) {
      const x = this.x - ox;
      const y = this.y - oy;

      const bob = Math.sin(this.anim.bob) * 1.8;
      const walk = Math.sin(this.anim.walk) * 1.0;

      // blink / invuln flicker
      if (this.invuln > 0 && Math.floor(this.invuln * 18) % 2 === 0) return;

      // body base (cartoon-pixel-ish)
      // shadow
      g.globalAlpha = 0.18;
      g.fillStyle = "#2b1b28";
      g.beginPath();
      g.ellipse(x + this.w / 2, world.groundY - oy + 8, 18, 6, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;

      // legs (overalls)
      const legY = y + 44 + bob;
      g.fillStyle = "#2c7be5"; // soft blue
      g.fillRect(x + 10, legY, 10, 12 + walk);
      g.fillRect(x + 24, legY, 10, 12 - walk);

      // shoes
      g.fillStyle = "#6b3a2b";
      g.fillRect(x + 8, legY + 12, 14, 6);
      g.fillRect(x + 22, legY + 12, 14, 6);

      // torso (overalls)
      g.fillStyle = "#2c7be5";
      g.fillRect(x + 8, y + 28 + bob, 28, 20);

      // shirt
      g.fillStyle = "#ff4b6a";
      g.fillRect(x + 8, y + 28 + bob, 28, 8);

      // buttons
      g.fillStyle = "#ffe9a6";
      g.fillRect(x + 14, y + 36 + bob, 4, 4);
      g.fillRect(x + 26, y + 36 + bob, 4, 4);

      // head
      g.fillStyle = "#ffd6bf";
      g.fillRect(x + 10, y + 10 + bob, 24, 18);

      // hat
      g.fillStyle = "#ff3b4d";
      g.fillRect(x + 8, y + 4 + bob, 28, 10);
      g.fillRect(x + (this.facing === 1 ? 18 : 6), y + 14 + bob, 16, 4);

      // moustache
      g.fillStyle = "#2b1b28";
      g.fillRect(x + 14, y + 20 + bob, 16, 3);

      // eyes
      g.fillStyle = "#2b1b28";
      g.fillRect(x + 16, y + 14 + bob, 3, 3);
      g.fillRect(x + 25, y + 14 + bob, 3, 3);

      // arm (attack)
      const armY = y + 32 + bob;
      g.fillStyle = "#ffd6bf";
      if (this.attack > 0) {
        // extend arm forward
        const ax = this.facing === 1 ? x + 34 : x + 2;
        g.fillRect(ax, armY, 14, 6);
        // sparkle
        g.fillStyle = "#fff2d6";
        g.fillRect(this.facing === 1 ? x + 48 : x - 6, armY - 6, 6, 6);
      } else {
        g.fillRect(x + (this.facing === 1 ? 34 : 2), armY, 8, 6);
      }

      // (debug) attack box
      // const ab = this.attackBox();
      // if (ab) { g.strokeStyle = "rgba(255,0,0,0.5)"; g.strokeRect(ab.x - ox, ab.y - oy, ab.w, ab.h); }
    }
  }

  class Monster {
    constructor(type = 1) {
      this.type = type;
      this.w = type === 1 ? 44 : 52;
      this.h = type === 1 ? 34 : 40;
      this.x = 0;
      this.y = 0;
      this.vx = type === 1 ? 140 : 190;
      this.dir = -1;
      this.hp = CFG.monsterHitsToDefeat;
      this.hurt = 0;
      this.dead = false;
      this.deathT = 0;
      this.patrolMin = 0;
      this.patrolMax = 0;
      this.anim = 0;
    }

    spawn(x, groundY, patrolMin, patrolMax) {
      this.x = x;
      this.y = groundY - this.h;
      this.patrolMin = patrolMin;
      this.patrolMax = patrolMax;
      this.dir = -1;
      this.hp = CFG.monsterHitsToDefeat;
      this.hurt = 0;
      this.dead = false;
      this.deathT = 0;
      this.anim = 0;
    }

    rect() {
      return { x: this.x, y: this.y, w: this.w, h: this.h };
    }

    hit() {
      if (this.dead) return;
      this.hp = Math.max(0, this.hp - 1);
      this.hurt = 0.18;
      if (this.hp <= 0) {
        this.dead = true;
        this.deathT = 0.65;
      }
    }

    update(dt) {
      this.anim += dt * 8;

      this.hurt = Math.max(0, this.hurt - dt);

      if (this.dead) {
        this.deathT = Math.max(0, this.deathT - dt);
        // simple fall + fade (handled in draw)
        return;
      }

      // patrol
      this.x += this.vx * this.dir * dt;

      if (this.x < this.patrolMin) {
        this.x = this.patrolMin;
        this.dir = 1;
      }
      if (this.x + this.w > this.patrolMax) {
        this.x = this.patrolMax - this.w;
        this.dir = -1;
      }
    }

    draw(g, ox, oy) {
      const x = this.x - ox;
      const y = this.y - oy;

      // shadow
      g.globalAlpha = 0.16;
      g.fillStyle = "#2b1b28";
      g.beginPath();
      g.ellipse(x + this.w / 2, world.groundY - oy + 8, 16, 5, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;

      // death animation
      let alpha = 1;
      let drop = 0;
      if (this.dead) {
        alpha = clamp(this.deathT / 0.65, 0, 1);
        drop = (1 - alpha) * 18;
      }

      g.save();
      g.globalAlpha = alpha;

      // hurt flash
      if (this.hurt > 0) {
        g.globalAlpha = alpha * (Math.floor(this.hurt * 40) % 2 ? 0.45 : 1);
      }

      const bounce = Math.sin(this.anim) * 1.6;

      if (this.type === 1) {
        // monster type 1 (goomba-like but original): squishy blob with feet
        g.fillStyle = "#b989ff"; // lilac
        g.fillRect(x + 6, y + 6 + bounce + drop, this.w - 12, this.h - 10);

        // face patch
        g.fillStyle = "#ffeef7";
        g.fillRect(x + 12, y + 14 + bounce + drop, this.w - 24, 12);

        // eyes
        g.fillStyle = "#2b1b28";
        g.fillRect(x + 18, y + 16 + bounce + drop, 4, 4);
        g.fillRect(x + this.w - 22, y + 16 + bounce + drop, 4, 4);

        // tiny horns
        g.fillStyle = "#8a5cff";
        g.fillRect(x + 10, y + 2 + bounce + drop, 6, 6);
        g.fillRect(x + this.w - 16, y + 2 + bounce + drop, 6, 6);

        // feet
        g.fillStyle = "#6b3a2b";
        g.fillRect(x + 10, y + this.h - 6 + drop, 10, 6);
        g.fillRect(x + this.w - 20, y + this.h - 6 + drop, 10, 6);
      } else {
        // monster type 2: shelly critter (original)
        g.fillStyle = "#4fd1ff"; // baby blue
        g.fillRect(x + 6, y + 10 + bounce + drop, this.w - 12, this.h - 14);

        // shell
        g.fillStyle = "#ffd6e8";
        g.fillRect(x + 10, y + 6 + bounce + drop, this.w - 20, 16);

        // eyes
        g.fillStyle = "#2b1b28";
        g.fillRect(x + 18, y + 20 + bounce + drop, 4, 4);
        g.fillRect(x + this.w - 22, y + 20 + bounce + drop, 4, 4);

        // mouth
        g.fillStyle = "#ff6fae";
        g.fillRect(x + this.w / 2 - 6, y + 26 + bounce + drop, 12, 3);

        // feet
        g.fillStyle = "#6b3a2b";
        g.fillRect(x + 12, y + this.h - 6 + drop, 12, 6);
        g.fillRect(x + this.w - 24, y + this.h - 6 + drop, 12, 6);
      }

      // hp dots
      if (!this.dead) {
        g.globalAlpha = 0.9;
        for (let i = 0; i < CFG.monsterHitsToDefeat; i++) {
          g.fillStyle = i < this.hp ? "#ff6fae" : "rgba(0,0,0,0.12)";
          g.fillRect(x + 10 + i * 10, y - 10, 7, 7);
        }
      }

      g.restore();
    }
  }

  class Princess {
    constructor() {
      this.w = 44;
      this.h = 64;
      this.x = 0;
      this.y = 0;
      this.t = 0;
    }
    spawn(x, groundY) {
      this.x = x;
      this.y = groundY - this.h;
      this.t = 0;
    }
    update(dt) {
      this.t += dt;
    }
    rect() {
      return { x: this.x, y: this.y, w: this.w, h: this.h };
    }
    draw(g, ox, oy) {
      const x = this.x - ox;
      const y = this.y - oy;
      const bob = Math.sin(this.t * 2.4) * 2.4;

      // shadow
      g.globalAlpha = 0.16;
      g.fillStyle = "#2b1b28";
      g.beginPath();
      g.ellipse(x + this.w / 2, world.groundY - oy + 8, 16, 5, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;

      // dress (pink)
      g.fillStyle = "#ff9dc9";
      g.fillRect(x + 8, y + 26 + bob, 28, 34);

      // skirt flare
      g.fillStyle = "#ff6fae";
      g.fillRect(x + 4, y + 46 + bob, 36, 14);

      // head
      g.fillStyle = "#ffd6bf";
      g.fillRect(x + 12, y + 8 + bob, 20, 18);

      // hair
      g.fillStyle = "#7a4a2e";
      g.fillRect(x + 10, y + 10 + bob, 24, 12);

      // eyes
      g.fillStyle = "#2b1b28";
      g.fillRect(x + 16, y + 14 + bob, 3, 3);
      g.fillRect(x + 25, y + 14 + bob, 3, 3);

      // crown
      g.fillStyle = "#ffe9a6";
      g.fillRect(x + 14, y + 2 + bob, 16, 6);
      g.fillRect(x + 16, y - 2 + bob, 4, 6);
      g.fillRect(x + 22, y - 4 + bob, 4, 8);
      g.fillRect(x + 28, y - 2 + bob, 4, 6);

      // arms
      g.fillStyle = "#ffd6bf";
      g.fillRect(x + 4, y + 30 + bob, 6, 8);
      g.fillRect(x + 34, y + 30 + bob, 6, 8);

      // tiny heart
      const hx = x + this.w / 2 + Math.sin(this.t * 2) * 10;
      const hy = y - 10 + bob - (Math.sin(this.t * 3) * 6);
      drawHeart(g, hx, hy, 8, "rgba(255,111,174,0.85)");
    }
  }

  function drawHeart(g, x, y, s, color) {
    g.save();
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x - s, y - s, x - 2.2 * s, y + s * 0.6, x, y + 2 * s);
    g.bezierCurveTo(x + 2.2 * s, y + s * 0.6, x + s, y - s, x, y);
    g.fill();
    g.restore();
  }

  /*************************************************************************
   * Background drawing (pastel game scene)
   *************************************************************************/
  function drawBackground(g, viewW, viewH, camX) {
    // Sky gradient
    const grad = g.createLinearGradient(0, 0, 0, viewH);
    grad.addColorStop(0, "#cfefff");
    grad.addColorStop(0.55, "#f6ebff");
    grad.addColorStop(1, "#fff3f9");
    g.fillStyle = grad;
    g.fillRect(0, 0, viewW, viewH);

    // subtle hearts in sky
    g.globalAlpha = 0.08;
    for (let i = 0; i < 10; i++) {
      const px = (i * 170 + (camX * 0.12)) % (viewW + 200) - 100;
      const py = 70 + (i % 4) * 48;
      drawHeart(g, px, py, 10 + (i % 3) * 3, "#ff6fae");
    }
    g.globalAlpha = 1;

    // Clouds (parallax)
    g.save();
    g.globalAlpha = 0.95;
    for (let i = 0; i < 7; i++) {
      const cx = (i * 220 - (camX * 0.25)) % (viewW + 260) - 140;
      const cy = 90 + (i % 3) * 44;
      drawCloud(g, cx, cy, 1.0 + (i % 2) * 0.25);
    }
    g.restore();

    // Distant hills
    g.globalAlpha = 0.25;
    g.fillStyle = "#7cf6c8";
    g.beginPath();
    g.moveTo(0, world.groundY - 140);
    g.quadraticCurveTo(viewW * 0.2, world.groundY - 210, viewW * 0.38, world.groundY - 150);
    g.quadraticCurveTo(viewW * 0.58, world.groundY - 80, viewW * 0.78, world.groundY - 170);
    g.quadraticCurveTo(viewW * 0.92, world.groundY - 230, viewW, world.groundY - 140);
    g.lineTo(viewW, world.groundY);
    g.lineTo(0, world.groundY);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;

    // Ground
    const gGrad = g.createLinearGradient(0, world.groundY, 0, viewH);
    gGrad.addColorStop(0, "#fff2d6");
    gGrad.addColorStop(1, "#ffd6e8");
    g.fillStyle = gGrad;
    g.fillRect(0, world.groundY, viewW, viewH - world.groundY);

    // Ground stripes
    g.globalAlpha = 0.20;
    g.fillStyle = "#bda6ff";
    for (let i = 0; i < 18; i++) {
      const sx = (i * 90 - (camX * 0.9)) % (viewW + 120) - 60;
      g.fillRect(sx, world.groundY + 18, 44, 6);
    }
    g.globalAlpha = 1;

    // Castle (simple) near far right in rescue scene; we draw always but parallaxed
    const castleX = viewW * 0.75 - (camX * 0.12);
    const castleY = world.groundY - 190;
    drawCastle(g, castleX, castleY);
  }

  function drawCloud(g, x, y, s) {
    g.fillStyle = "rgba(255,255,255,0.92)";
    g.beginPath();
    g.ellipse(x, y, 26 * s, 16 * s, 0, 0, Math.PI * 2);
    g.ellipse(x + 22 * s, y - 6 * s, 22 * s, 14 * s, 0, 0, Math.PI * 2);
    g.ellipse(x + 44 * s, y, 26 * s, 16 * s, 0, 0, Math.PI * 2);
    g.fill();
  }

  function drawCastle(g, x, y) {
    g.save();
    g.globalAlpha = 0.75;

    // base
    g.fillStyle = "rgba(255,248,253,0.95)";
    g.fillRect(x, y + 40, 140, 150);

    // towers
    g.fillStyle = "rgba(255,214,232,0.95)";
    g.fillRect(x - 22, y + 24, 44, 166);
    g.fillRect(x + 118, y + 24, 44, 166);

    // tops
    g.fillStyle = "rgba(189,166,255,0.9)";
    g.fillRect(x - 26, y + 8, 52, 24);
    g.fillRect(x + 114, y + 8, 52, 24);
    g.fillRect(x, y + 16, 140, 26);

    // door
    g.fillStyle = "rgba(255,111,174,0.85)";
    g.fillRect(x + 56, y + 116, 28, 74);

    // windows
    g.fillStyle = "rgba(43,27,40,0.25)";
    g.fillRect(x + 22, y + 76, 18, 24);
    g.fillRect(x + 100, y + 76, 18, 24);

    // tiny flags
    g.fillStyle = "rgba(255,111,174,0.9)";
    g.fillRect(x - 6, y, 6, 14);
    g.fillRect(x + 140, y, 6, 14);
    g.beginPath();
    g.moveTo(x - 6, y);
    g.lineTo(x - 26, y + 8);
    g.lineTo(x - 6, y + 16);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(x + 146, y);
    g.lineTo(x + 166, y + 8);
    g.lineTo(x + 146, y + 16);
    g.closePath();
    g.fill();

    g.restore();
  }

  /*************************************************************************
   * Confetti hearts particles
   *************************************************************************/
  const particles = [];
  function spawnCelebration(viewW) {
    particles.length = 0;
    const n = 130;
    for (let i = 0; i < n; i++) {
      particles.push({
        x: Math.random() * viewW,
        y: -20 - Math.random() * 200,
        vx: (Math.random() - 0.5) * 120,
        vy: 80 + Math.random() * 260,
        r: 6 + Math.random() * 10,
        a: 0.7 + Math.random() * 0.3,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 4,
        life: 2.8 + Math.random() * 1.4,
        emoji: Math.random() < 0.33 ? "💖" : Math.random() < 0.66 ? "💘" : "💝",
      });
    }
  }

  function updateParticles(dt, viewW, viewH) {
    for (const p of particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.vy += 180 * dt;
      if (p.x < -60) p.x = viewW + 60;
      if (p.x > viewW + 60) p.x = -60;
      if (p.y > viewH + 80) {
        p.y = -40 - Math.random() * 200;
        p.vy = 80 + Math.random() * 240;
      }
    }
  }

  function drawParticles(g) {
    g.save();
    g.font = "20px ui-rounded, system-ui, Apple Color Emoji, Segoe UI Emoji";
    for (const p of particles) {
      if (p.life <= 0) continue;
      g.globalAlpha = p.a * clamp(p.life / 1.2, 0, 1);
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.fillText(p.emoji, -10, 10);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    g.restore();
    g.globalAlpha = 1;
  }

  /*************************************************************************
   * Scene machine
   *************************************************************************/
  const player = new Player();
  const monster1 = new Monster(1);
  const monster2 = new Monster(2);
  const princess = new Princess();

  let scene = null;
  let sceneTime = 0;

  let transition = {
    active: false,
    t: 0,
    dir: 1, // 1 fade in (from black), -1 fade out (to black)
    next: null,
  };

  function setFade(alpha) {
    elFade.style.opacity = String(clamp(alpha, 0, 1));
  }

  function goToScene(name) {
    // fade out then switch
    transition.active = true;
    transition.dir = -1;
    transition.t = 0;
    transition.next = name;
  }

  const SCENES = {
    INTRO: {
      tag: "INTRO",
      enter() {
        sceneTime = 0;
        setFade(0);
        elIntroOverlay.setAttribute("aria-hidden", "false");
        elFinalOverlay.setAttribute("aria-hidden", "true");
        elCelebrate.setAttribute("aria-hidden", "true");
        setFinalButtonsReset();

        // place player
        player.reset(120, world.groundY - player.h);

        typing.start("Narrador", "Tengo una misión especial: llegar hasta ti… y convertir este momento en un recuerdo bonito. 💘");
      },
      update(dt) {
        // idle little animation
        player.update(dt, { minX: 40, maxX: canvas.getBoundingClientRect().width - 40 });
      },
      draw() {},
    },

    PATH1: {
      tag: "CAMINO 1",
      enter() {
        sceneTime = 0;
        elIntroOverlay.setAttribute("aria-hidden", "true");
        elFinalOverlay.setAttribute("aria-hidden", "true");
        elCelebrate.setAttribute("aria-hidden", "true");
        setFinalButtonsReset();

        // world setup
        level.bounds = { minX: 40, maxX: 1600 };
        level.goalX = 860;
        level.lockCamera = false;
        level.showMonster = false;

        player.reset(120, world.groundY - player.h);

        typing.start("Narrador", "Empieza el camino… y sí, me pongo nervioso. Pero por ti, voy con todo.");
      },
      update(dt) {
        const noInput = input.anySince > CFG.idleHintDelay;
        if (noInput) {
          // auto-walk slowly
          player.vx = lerp(player.vx, CFG.autoWalkSpeed, 0.06);
          player.facing = 1;
        }
        player.update(dt, level.bounds);

        if (player.x > level.goalX) {
          goToScene("BATTLE1");
        }
      },
      draw() {},
    },

    BATTLE1: {
      tag: "BATALLA 1",
      enter() {
        sceneTime = 0;
        level.bounds = { minX: 120, maxX: 980 };
        level.lockCamera = true;
        level.arenaX = 160;
        level.arenaW = 880;

        player.x = level.bounds.minX + 40;
        player.y = world.groundY - player.h;
        player.vx = 0; player.vy = 0;
        player.life = CFG.playerMaxLife;

        monster1.spawn(level.bounds.maxX - 160, world.groundY, level.bounds.minX + 260, level.bounds.maxX - 120);

        typing.start("Narrador", "Primera prueba: un monstruito quiere interponerse… pero mi valentía se acuerda de ti.");
      },
      update(dt) {
        player.update(dt, level.bounds);
        monster1.update(dt);

        // attack collision
        const ab = player.attackBox();
        if (ab && !monster1.dead && aabb(ab, monster1.rect())) {
          monster1.hit();
        }

        // player collision
        if (!monster1.dead && aabb(player.rect(), monster1.rect())) {
          player.hurt(-monster1.dir);
          syncLifeHud();
          if (player.life <= 0) {
            // reset battle softly
            player.life = CFG.playerMaxLife;
            player.x = level.bounds.minX + 40;
            player.y = world.groundY - player.h;
            monster1.spawn(level.bounds.maxX - 160, world.groundY, level.bounds.minX + 260, level.bounds.maxX - 120);
            typing.start("Narrador", "Ok… respiro… y vuelvo. Por ti, no me rindo.");
          }
        }

        // win condition
        if (monster1.dead && monster1.deathT <= 0) {
          goToScene("PATH2");
        }
      },
      draw(g, ox, oy) {
        monster1.draw(g, ox, oy);
        drawArenaHint(g, ox, oy, "Ataca con A/X");
      },
    },

    PATH2: {
      tag: "CAMINO 2",
      enter() {
        sceneTime = 0;
        level.bounds = { minX: 40, maxX: 2200 };
        level.goalX = 1720;
        level.lockCamera = false;

        // keep player position but move forward a bit
        player.x = 1040;
        player.y = world.groundY - player.h;
        player.vx = 0; player.vy = 0;
        player.life = CFG.playerMaxLife;
        syncLifeHud();

        typing.start("Narrador", "Sigo avanzando… porque hay algo que quiero decirte al final. Y me emociona.");
      },
      update(dt) {
        const noInput = input.anySince > CFG.idleHintDelay;
        if (noInput) {
          player.vx = lerp(player.vx, CFG.autoWalkSpeed, 0.06);
          player.facing = 1;
        }
        player.update(dt, level.bounds);

        if (player.x > level.goalX) goToScene("BATTLE2");
      },
      draw() {},
    },

    BATTLE2: {
      tag: "BATALLA 2",
      enter() {
        sceneTime = 0;
        level.bounds = { minX: 1220, maxX: 2080 };
        level.lockCamera = true;

        player.x = level.bounds.minX + 40;
        player.y = world.groundY - player.h;
        player.vx = 0; player.vy = 0;
        player.life = CFG.playerMaxLife;
        syncLifeHud();

        monster2.spawn(level.bounds.maxX - 180, world.groundY, level.bounds.minX + 240, level.bounds.maxX - 140);

        typing.start("Narrador", "Última prueba. Y esta sí corre rápido… pero mi razón para ganar eres tú.");
      },
      update(dt) {
        player.update(dt, level.bounds);
        monster2.update(dt);

        const ab = player.attackBox();
        if (ab && !monster2.dead && aabb(ab, monster2.rect())) monster2.hit();

        if (!monster2.dead && aabb(player.rect(), monster2.rect())) {
          player.hurt(-monster2.dir);
          syncLifeHud();
          if (player.life <= 0) {
            player.life = CFG.playerMaxLife;
            player.x = level.bounds.minX + 40;
            player.y = world.groundY - player.h;
            monster2.spawn(level.bounds.maxX - 180, world.groundY, level.bounds.minX + 240, level.bounds.maxX - 140);
            typing.start("Narrador", "Ups… me tropecé. Pero vuelvo. Yo por ti… vuelvo siempre.");
          }
        }

        if (monster2.dead && monster2.deathT <= 0) goToScene("RESCUE");
      },
      draw(g, ox, oy) {
        monster2.draw(g, ox, oy);
        drawArenaHint(g, ox, oy, "Saltar con Espacio");
      },
    },

    RESCUE: {
      tag: "RESCATE",
      enter() {
        sceneTime = 0;
        level.bounds = { minX: 2000, maxX: 2600 };
        level.lockCamera = false;
        level.goalX = 2360;

        player.x = 2060;
        player.y = world.groundY - player.h;
        player.vx = 0; player.vy = 0;
        player.life = CFG.playerMaxLife;
        syncLifeHud();

        princess.spawn(2440, world.groundY);

        typing.start("Narrador", "Y al fin… ahí estás. Y todo se siente más bonito. 💗");
      },
      update(dt) {
        princess.update(dt);

        const noInput = input.anySince > CFG.idleHintDelay;
        if (noInput) {
          player.vx = lerp(player.vx, CFG.autoWalkSpeed, 0.06);
          player.facing = 1;
        }
        player.update(dt, level.bounds);

        // If reaches princess, move to FINAL
        if (aabb(player.rect(), princess.rect()) || player.x > level.goalX) {
          goToScene("FINAL");
        }
      },
      draw(g, ox, oy) {
        princess.draw(g, ox, oy);
      },
    },

    FINAL: {
      tag: "FINAL",
      enter() {
        sceneTime = 0;
        level.lockCamera = true;
        level.bounds = { minX: 2100, maxX: 2600 };

        // center both
        player.x = 2260;
        player.y = world.groundY - player.h;
        player.vx = 0; player.vy = 0;
        princess.spawn(2420, world.groundY);

        typing.start("Narrador", "No necesito un castillo, ni un final perfecto… solo necesito que tú estés conmigo.");
        // Show final overlay after a tiny beat (or when typing ends)
        showFinalOverlaySoon();
      },
      update(dt) {
        princess.update(dt);
        player.update(dt, level.bounds);
      },
      draw(g, ox, oy) {
        princess.draw(g, ox, oy);
      },
    },
  };

  const level = {
    bounds: { minX: 0, maxX: 999999 },
    goalX: 0,
    lockCamera: false,
    arenaX: 0,
    arenaW: 0,
  };

  function drawArenaHint(g, ox, oy, text) {
    // subtle sign
    const w = 180, h = 34;
    const x = (canvas.getBoundingClientRect().width - w) / 2;
    const y = world.groundY - 110;
    g.save();
    g.globalAlpha = 0.9;
    g.fillStyle = "rgba(255,255,255,0.75)";
    roundRect(g, x, y, w, h, 12, true, false);
    g.fillStyle = "rgba(43,27,40,0.75)";
    g.font = "12px ui-rounded, system-ui";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, x + w / 2, y + h / 2);
    g.restore();
  }

  function roundRect(g, x, y, w, h, r, fill, stroke) {
    const rr = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.arcTo(x + w, y, x + w, y + h, rr);
    g.arcTo(x + w, y + h, x, y + h, rr);
    g.arcTo(x, y + h, x, y, rr);
    g.arcTo(x, y, x + w, y, rr);
    if (fill) g.fill();
    if (stroke) g.stroke();
  }

  let finalOverlayTimer = null;
  function showFinalOverlaySoon() {
    if (finalOverlayTimer) clearTimeout(finalOverlayTimer);
    finalOverlayTimer = setTimeout(() => {
      elFinalOverlay.setAttribute("aria-hidden", "false");
      // If typing still active, let it be; overlay can coexist.
    }, 520);
  }

  /*************************************************************************
   * Final buttons logic (SI / NO)
   *************************************************************************/
  let noClicks = 0;
  let yesScale = 1;
  let noPhraseIndex = 0;
  let noOffset = { x: 0, y: 0 };

  function setFinalButtonsReset() {
    noClicks = 0;
    yesScale = 1;
    noPhraseIndex = 0;
    noOffset = { x: 0, y: 0 };

    btnYes.style.transform = "scale(1)";
    btnNo.style.transform = "translate(0px,0px) scale(1)";
    btnNo.style.opacity = "1";
    btnNo.textContent = "NO";
    btnNo.disabled = false;
    btnYes.disabled = false;

    elCelebrate.setAttribute("aria-hidden", "true");
  }

  function nudgeNoButton() {
    // Moves within a radius, still clickable early.
    const rect = btnRow.getBoundingClientRect();
    const max = CFG.noEscapeMax;

    // scale escape with clicks
    const t = clamp(noClicks / CFG.noMaxClicks, 0, 1);
    const mag = lerp(10, max, t);

    // random-ish but stable direction
    const ang = (Math.random() * 0.9 + 0.05) * Math.PI * 2;
    let dx = Math.cos(ang) * mag;
    let dy = Math.sin(ang) * (mag * 0.45);

    // keep within container (approx)
    dx = clamp(dx, -rect.width * 0.18, rect.width * 0.18);
    dy = clamp(dy, -rect.height * 0.20, rect.height * 0.20);

    noOffset.x = dx;
    noOffset.y = dy;

    // also shrink a bit after many clicks
    const shrink = clamp(1 - t * 0.35, 0.6, 1);

    btnNo.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${shrink.toFixed(2)})`;
    btnNo.style.opacity = String(clamp(1 - t * 0.55, 0.28, 1));
  }

  btnNo.addEventListener("click", () => {
    noClicks++;
    noPhraseIndex = (noPhraseIndex + 1) % NO_PHRASES.length;

    // grow YES
    yesScale = 1 + noClicks * CFG.yesGrowPerNo;
    btnYes.style.transform = `scale(${yesScale.toFixed(2)})`;

    // change NO text
    btnNo.textContent = NO_PHRASES[noPhraseIndex];

    // optional escape movement
    nudgeNoButton();

    // After enough NO, make YES dominant
    const t = clamp(noClicks / CFG.noMaxClicks, 0, 1);
    if (t >= 1) {
      // practically only YES remains “easy” to click
      btnNo.style.opacity = "0.22";
      btnNo.style.transform = `translate(${noOffset.x.toFixed(1)}px, ${noOffset.y.toFixed(1)}px) scale(0.62)`;
      btnYes.style.transform = `scale(${(yesScale + 0.55).toFixed(2)})`;
    }
  });

  btnYes.addEventListener("click", () => {
    btnYes.disabled = true;
    btnNo.disabled = true;

    // Celebration particles
    const rect = canvas.getBoundingClientRect();
    spawnCelebration(rect.width);

    elCelebrateTitle.textContent = "¡Sabía que dirías que sí! 💖";
    elCelebrateText.textContent = "Prometo cuidarte bonito… y hacerte reír siempre que pueda.";
    elCelebrate.setAttribute("aria-hidden", "false");
  });

  btnReplay.addEventListener("click", () => {
    setFinalButtonsReset();
    elFinalOverlay.setAttribute("aria-hidden", "true");
    elIntroOverlay.setAttribute("aria-hidden", "false");
    goToScene("INTRO");
  });

  /*************************************************************************
   * Intro start
   *************************************************************************/
  btnStart.addEventListener("click", () => {
    elIntroOverlay.setAttribute("aria-hidden", "true");
    goToScene("PATH1");
  });

  /*************************************************************************
   * HUD
   *************************************************************************/
  function syncLifeHud() {
    elHudLife.textContent = "❤".repeat(player.life) + "♡".repeat(Math.max(0, CFG.playerMaxLife - player.life));
  }

  /*************************************************************************
   * Main loop
   *************************************************************************/
  let lastT = nowSec();

  function setScene(name) {
    scene = SCENES[name];
    elSceneTag.textContent = scene.tag;
    syncLifeHud();
    scene.enter();
  }

  function updateTransition(dt) {
    if (!transition.active) return;

    transition.t += dt;

    // fade duration
    const dur = 0.32;
    const p = clamp(transition.t / dur, 0, 1);

    if (transition.dir === -1) {
      // fade out
      setFade(p);
      if (p >= 1) {
        // switch
        setScene(transition.next);
        transition.dir = 1;
        transition.t = 0;
      }
    } else {
      // fade in
      setFade(1 - p);
      if (p >= 1) {
        transition.active = false;
        setFade(0);
      }
    }
  }

  function update(dt) {
    // Track idle time
    input.anySince += dt;

    // typing update
    typing.update(dt);

    // Scene update
    if (scene && !transition.active) scene.update(dt);

    // particles during celebration overlay (still draw on canvas behind)
    const rect = canvas.getBoundingClientRect();
    updateParticles(dt, rect.width, rect.height);

    // Transition
    updateTransition(dt);

    // UI helper: show dialog always, but when final overlay is active we keep it visible too (cute)
    // optional: slightly hide skip hint when not typing
    if (!typing.active) elSkipHint.style.opacity = "0.35";
  }

  function draw() {
    resizeCanvas();
    updateGround();

    const rect = canvas.getBoundingClientRect();
    const viewW = rect.width;
    const viewH = rect.height;

    // camera
    const targetCamX = (() => {
      if (!scene) return 0;
      if (level.lockCamera) {
        // keep camera around bounds center
        const center = (level.bounds.minX + level.bounds.maxX) / 2;
        return clamp(center - viewW / 2, 0, Math.max(0, 2600 - viewW));
      }
      return clamp(player.x - viewW * 0.42, 0, Math.max(0, 2600 - viewW));
    })();

    cam.x = lerp(cam.x, targetCamX, CFG.camLerp);
    cam.y = 0;

    // Clear
    ctx.clearRect(0, 0, viewW, viewH);

    // Background
    drawBackground(ctx, viewW, viewH, cam.x);

    // Decorations (simple platforms / posts)
    drawDecor(ctx, viewW, viewH, cam.x);

    // Entities
    player.draw(ctx, cam.x, cam.y);

    // scene-specific draws
    if (scene && scene.draw) scene.draw(ctx, cam.x, cam.y);

    // Celebration particles (on canvas)
    drawParticles(ctx);
  }

  function drawDecor(g, viewW, viewH, camX) {
    // Simple pastel “posts” to look like a game path
    g.save();
    g.globalAlpha = 0.85;
    for (let i = 0; i < 10; i++) {
      const wx = 220 + i * 240;
      const x = wx - camX;
      if (x < -80 || x > viewW + 80) continue;
      // tiny sign/flower
      g.fillStyle = "rgba(255,255,255,0.55)";
      g.fillRect(x, world.groundY - 46, 20, 46);
      g.fillStyle = "rgba(189,166,255,0.55)";
      g.fillRect(x - 6, world.groundY - 66, 32, 20);
      drawHeart(g, x + 10, world.groundY - 56, 7, "rgba(255,111,174,0.65)");
    }
    g.restore();
  }

  function loop() {
    const t = nowSec();
    const dt = clamp(t - lastT, 0, 0.033);
    lastT = t;

    update(dt);
    draw();

    requestAnimationFrame(loop);
  }

  /*************************************************************************
   * Boot
   *************************************************************************/
  function boot() {
    resizeCanvas();
    updateGround();
    setScene("INTRO");
    syncLifeHud();

    // Start loop
    requestAnimationFrame(loop);
  }

  // Start in INTRO, overlays visible
  elIntroOverlay.setAttribute("aria-hidden", "false");
  elFinalOverlay.setAttribute("aria-hidden", "true");
  setFinalButtonsReset();

  // Start game after first layout
  setTimeout(boot, 0);

  // If user clicks canvas while intro overlay visible, do nothing special.
})();
