"use client";

import { useRef, useEffect, useState, useCallback } from "react";

// ────────────────────────────────────────────────────────────────────────────
//  🍨  ICE CREAM STACK  —  a "Stack"-style tower game for HSPN.
//  A sliding ice cream sandwich is dropped onto the tower; overhang slices off,
//  Steelers playoff milestones celebrate along the way, a miss = "YOU'RE FIRED".
//  Standalone client canvas game. Reuses the existing /mike/*.webp art.
// ────────────────────────────────────────────────────────────────────────────

const IMG = {
  happy: "/mike/mike_happy.webp",
  alert: "/mike/mike_alert.webp",
  terminator: "/mike/mike_terminator.webp",
  sleeping: "/mike/mike_sleeping.webp",
};

// Height milestones (by sandwiches stacked). Progressive Steelers playoff run.
const MILESTONES = {
  5: { text: "PLAYOFF BERTH!", sub: "The Steelers are dancing in January", img: IMG.happy, tier: 1 },
  10: { text: "DIVISION CHAMPS!", sub: "The AFC North belongs to Pittsburgh", img: IMG.happy, tier: 2 },
  15: { text: "AFC CHAMPIONSHIP GAME!", sub: "One win from the big one", img: IMG.alert, tier: 3 },
  20: { text: "SUPER BOWL BOUND!", sub: "AFC CHAMPIONS", img: IMG.happy, tier: 4 },
  25: { text: "SUPER BOWL CHAMPIONS!", sub: "Mike hoists the Lombardi", img: IMG.terminator, tier: 5 },
};

function milestoneFor(score) {
  if (MILESTONES[score]) return MILESTONES[score];
  if (score > 25 && (score - 25) % 10 === 0) {
    return { text: "DYNASTY!", sub: "Another ring for the trophy case", img: IMG.terminator, tier: 5 };
  }
  return null;
}

const BEST_KEY = "hspn_ice_cream_stack_best";

export default function IceCreamStackGame() {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const gRef = useRef(null);
  const rafRef = useRef(0);
  const audioRef = useRef(null);

  const [phase, setPhase] = useState("ready"); // ready | playing | milestone | over
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [muted, setMuted] = useState(false);
  const [milestone, setMilestone] = useState(null); // {text,sub,img,tier}

  const mutedRef = useRef(false);
  const phaseRef = useRef("ready");
  useEffect(() => { mutedRef.current = muted; }, [muted]);
  useEffect(() => { phaseRef.current = phase; }, [phase]);

  // ── Best score (localStorage, guarded) ──────────────────────────────────
  useEffect(() => {
    try {
      const v = parseInt(window.localStorage.getItem(BEST_KEY) || "0", 10);
      if (!Number.isNaN(v)) setBest(v);
    } catch (e) { /* ignore */ }
  }, []);

  const saveBest = useCallback((v) => {
    try { window.localStorage.setItem(BEST_KEY, String(v)); } catch (e) { /* ignore */ }
  }, []);

  // ── Audio (synthesized, lazy, guarded) ──────────────────────────────────
  const ensureAudio = useCallback(() => {
    try {
      if (!audioRef.current) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioRef.current = new AC();
      }
      if (audioRef.current.state === "suspended") audioRef.current.resume();
      return audioRef.current;
    } catch (e) { return null; }
  }, []);

  const tone = useCallback((freq, dur, type, gain, when) => {
    if (mutedRef.current) return;
    const ac = audioRef.current;
    if (!ac) return;
    try {
      const t0 = ac.currentTime + (when || 0);
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = type || "sine";
      osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain || 0.18, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(ac.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    } catch (e) { /* ignore */ }
  }, []);

  const sfxClack = useCallback(() => tone(150, 0.12, "square", 0.14), [tone]);
  const sfxPerfect = useCallback(() => {
    tone(880, 0.14, "triangle", 0.16);
    tone(1320, 0.18, "sine", 0.12, 0.05);
  }, [tone]);
  const sfxBuzzer = useCallback(() => {
    tone(120, 0.5, "sawtooth", 0.2);
    tone(90, 0.6, "square", 0.16, 0.02);
  }, [tone]);
  const sfxFanfare = useCallback((tier) => {
    const notes = [523, 659, 784, 1047, 1319];
    const n = Math.min(2 + tier, notes.length);
    for (let i = 0; i < n; i++) tone(notes[i], 0.22, "triangle", 0.16, i * 0.11);
    if (tier >= 5) {
      tone(1047, 0.5, "sine", 0.14, n * 0.11);
      tone(1568, 0.5, "sine", 0.12, n * 0.11 + 0.04);
    }
  }, [tone]);

  // ── Game state helpers ───────────────────────────────────────────────────
  const freshGame = useCallback((W, H) => {
    const blockH = H / 18;
    const baseW = W * 0.62;
    return {
      W, H, blockH,
      activeY: H * 0.30,
      baseW,
      stack: [{ x: (W - baseW) / 2, w: baseW, idx: 0 }],
      active: { x: 0, w: baseW, dir: 1, idx: 1 },
      score: 0,
      camShift: 0,
      pieces: [],     // sliced falling chunks
      particles: [],  // milestone shower + confetti
      flash: 0,
      perfectAt: 0,
      speedMul: 1,
      celebrateUntil: 0,
      last: 0,
    };
  }, []);

  const rescale = useCallback((g, r) => {
    g.blockH *= r; g.activeY *= r; g.baseW *= r; g.camShift *= r;
    g.stack.forEach((b) => { b.x *= r; b.w *= r; });
    g.active.x *= r; g.active.w *= r;
    g.pieces.forEach((p) => { p.x *= r; p.y *= r; p.w *= r; p.h *= r; p.vx *= r; p.vy *= r; });
    g.particles.forEach((p) => { p.x *= r; p.y *= r; p.size *= r; p.vx *= r; p.vy *= r; });
  }, []);

  // ── Drawing ──────────────────────────────────────────────────────────────
  const drawSandwich = useCallback((ctx, x, y, w, h, idx, bright) => {
    const r = Math.min(6, h * 0.16, w * 0.5);
    const tint = Math.sin(idx * 0.7) * 4;   // subtle per-block hue drift
    const lift = bright ? 6 : 0;            // brighten the active (held) block
    const small = h < 13 || w < 14;

    // layer bands: thick chocolate wafers top & bottom, cream in the middle
    const topH = h * 0.30;
    const botH = h * 0.30;
    const creamY = y + topH;
    const creamH = h - topH - botH;

    // deep chocolate wafer tones (matte, shaded)
    const chHi  = "hsl(" + (26 + tint) + ", 46%, " + (21 + lift) + "%)"; // lit edge
    const chMid = "hsl(" + (24 + tint) + ", 50%, " + (15 + lift) + "%)"; // body
    const chLo  = "hsl(" + (22 + tint) + ", 56%, " + (9 + lift)  + "%)"; // deep interior
    const chEdge = "hsla(" + (31 + tint) + ", 46%, " + (34 + lift) + "%, 0.85)";
    // vanilla cream tones
    const crLight = "hsl(" + (43 + tint) + ", 44%, 93%)";
    const crMid   = "hsl(" + (41 + tint) + ", 40%, 87%)";
    const crShade = "hsl(" + (37 + tint) + ", 32%, 78%)";

    // ---- soft drop shadow under the whole block (depth) ----
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.38)";
    ctx.shadowBlur = Math.max(3, h * 0.2);
    ctx.shadowOffsetY = Math.max(2, h * 0.09);
    ctx.fillStyle = chMid;
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.restore();

    // ---- clip to this block's rect so slicing crops the drawing cleanly ----
    ctx.save();
    roundRect(ctx, x, y, w, h, r);
    ctx.clip();

    // cream middle: vertical gradient, shaded where it meets the wafers
    const gc = ctx.createLinearGradient(0, creamY, 0, creamY + creamH);
    gc.addColorStop(0, crShade);
    gc.addColorStop(0.2, crMid);
    gc.addColorStop(0.5, crLight);
    gc.addColorStop(0.8, crMid);
    gc.addColorStop(1, crShade);
    ctx.fillStyle = gc;
    ctx.fillRect(x, creamY - 1, w, creamH + 2);

    // faint cream texture streaks so it reads as ice cream, not flat white
    if (!small) {
      ctx.save();
      ctx.globalAlpha = 0.045;
      ctx.strokeStyle = "#6b5a33";
      ctx.lineWidth = Math.max(0.5, w * 0.004);
      const streaks = Math.max(3, Math.floor(w / (h * 0.55)));
      for (let i = 1; i < streaks; i++) {
        const sx = x + (i / streaks) * w + Math.sin(i * 2.3 + idx) * h * 0.06;
        ctx.beginPath();
        ctx.moveTo(sx, creamY + creamH * 0.22);
        ctx.lineTo(sx, creamY + creamH * 0.78);
        ctx.stroke();
      }
      ctx.restore();
    }

    // bright sheen just below the top wafer
    ctx.fillStyle = "rgba(255,255,255,0.4)";
    ctx.fillRect(x, creamY + creamH * 0.14, w, Math.max(1, creamH * 0.1));

    // ---- top chocolate wafer ----
    const gt = ctx.createLinearGradient(0, y, 0, creamY);
    gt.addColorStop(0, chHi);
    gt.addColorStop(0.3, chMid);
    gt.addColorStop(1, chLo);
    ctx.fillStyle = gt;
    ctx.fillRect(x, y, w, topH);
    ctx.fillStyle = chEdge; // lit top rim
    ctx.fillRect(x, y, w, Math.max(1, h * 0.035));

    // ---- bottom chocolate wafer ----
    const gb = ctx.createLinearGradient(0, y + h - botH, 0, y + h);
    gb.addColorStop(0, chLo);
    gb.addColorStop(0.7, chMid);
    gb.addColorStop(1, chHi);
    ctx.fillStyle = gb;
    ctx.fillRect(x, y + h - botH, w, botH);

    // soft inner shadow on the cream where each wafer presses in
    const shTop = ctx.createLinearGradient(0, creamY, 0, creamY + creamH * 0.22);
    shTop.addColorStop(0, "rgba(54,36,8,0.3)");
    shTop.addColorStop(1, "rgba(54,36,8,0)");
    ctx.fillStyle = shTop;
    ctx.fillRect(x, creamY, w, creamH * 0.22);
    const shBot = ctx.createLinearGradient(0, creamY + creamH, 0, creamY + creamH * 0.78);
    shBot.addColorStop(0, "rgba(54,36,8,0.3)");
    shBot.addColorStop(1, "rgba(54,36,8,0)");
    ctx.fillStyle = shBot;
    ctx.fillRect(x, creamY + creamH * 0.78, w, creamH * 0.22);

    // ---- the signature grid of punched dimple holes on both wafers ----
    const cols = Math.max(2, Math.round(w / (h * 0.62)));
    const hr = Math.max(1, h * 0.05);
    const topRowY = y + topH * 0.5;
    const botRowY = y + h - botH * 0.5;
    for (let i = 0; i < cols; i++) {
      const hx = x + ((i + 0.5) / cols) * w;
      const rows = [topRowY, botRowY];
      for (let j = 0; j < rows.length; j++) {
        const hy = rows[j];
        // dark radial = the recessed hole
        const hg = ctx.createRadialGradient(hx - hr * 0.3, hy - hr * 0.3, hr * 0.1, hx, hy, hr);
        hg.addColorStop(0, "rgba(0,0,0,0.5)");
        hg.addColorStop(0.65, "rgba(0,0,0,0.34)");
        hg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(hx, hy, hr, 0, Math.PI * 2);
        ctx.fill();
        // lit lower rim = embossed, 3D look
        if (!small) {
          ctx.strokeStyle = chEdge;
          ctx.lineWidth = Math.max(0.5, hr * 0.3);
          ctx.beginPath();
          ctx.arc(hx, hy, hr * 0.78, Math.PI * 0.15, Math.PI * 0.85);
          ctx.stroke();
        }
      }
    }

    // brighten the whole active block slightly when it is the held piece
    if (bright) {
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(x, y, w, h);
    }

    ctx.restore(); // end clip

    // ---- edge highlight + outline so it reads as a solid 3D object ----
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.13)";
    roundRect(ctx, x + 0.9, y + 0.9, w - 1.8, h - 1.8, r);
    ctx.stroke();
    ctx.strokeStyle = "rgba(0,0,0,0.42)";
    roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r);
    ctx.stroke();
  }, []);

  const render = useCallback(() => {
    const g = gRef.current;
    const canvas = canvasRef.current;
    if (!g || !canvas) return;
    const ctx = canvas.getContext("2d");
    const { W, H, blockH } = g;

    // background: twilight stadium
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#1b2740");
    bg.addColorStop(0.55, "#101a2e");
    bg.addColorStop(1, "#0a1120");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    // faint field glow at base
    const fg = ctx.createRadialGradient(W / 2, H, 0, W / 2, H, H * 0.6);
    fg.addColorStop(0, "rgba(255,196,0,0.10)");
    fg.addColorStop(1, "rgba(255,196,0,0)");
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, W, H);

    // stack (top-down from newest placed)
    const top = g.stack.length - 1;
    const maxRows = Math.ceil(H / blockH) + 2;
    for (let k = 0; k < maxRows; k++) {
      const i = top - k;
      if (i < 0) break;
      const b = g.stack[i];
      const y = g.activeY + blockH + k * blockH - g.camShift;
      if (y > H + blockH) continue;
      drawSandwich(ctx, b.x, y, b.w, blockH, b.idx, false);
    }

    // active sliding block
    if (phaseRef.current === "playing" || phaseRef.current === "milestone") {
      const a = g.active;
      const ay = g.activeY - g.camShift;
      const bright = g.flash > 0;
      drawSandwich(ctx, a.x, ay, a.w, blockH, a.idx, bright);
      if (g.flash > 0) {
        ctx.save();
        ctx.globalAlpha = g.flash * 0.6;
        ctx.fillStyle = "#fff";
        roundRect(ctx, a.x, ay, a.w, blockH, 4);
        ctx.fill();
        ctx.restore();
      }
    }

    // falling sliced pieces
    g.pieces.forEach((p) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x + p.w / 2, p.y + p.h / 2);
      ctx.rotate(p.rot);
      drawSandwich(ctx, -p.w / 2, -p.h / 2, p.w, p.h, p.idx, false);
      ctx.restore();
    });

    // particles (milestone shower + confetti)
    g.particles.forEach((p) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.type === "confetti") {
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      } else {
        drawSandwich(ctx, -p.size / 2, -p.size / 2, p.size, p.size * 0.6, p.idx, false);
      }
      ctx.restore();
    });

    // "PERFECT!" floating text
    if (g.perfectAt > 0) {
      ctx.save();
      const t = g.perfectAt;
      ctx.globalAlpha = Math.min(1, t);
      ctx.fillStyle = "#ffd23f";
      ctx.font = `700 ${Math.round(blockH * 0.8)}px var(--font-oswald), system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = 8;
      ctx.fillText("PERFECT!", W / 2, g.activeY + blockH * 1.6 - (1 - t) * 20);
      ctx.restore();
    }
  }, [drawSandwich]);

  // ── Milestone trigger ──────────────────────────────────────────────────
  const triggerMilestone = useCallback((g, m) => {
    // Non-blocking celebration: announce the milestone, but keep play running.
    setMilestone(m);
    g.celebrateUntil = performance.now() + 1800;
    sfxFanfare(m.tier);
    // sandwich shower
    const count = 18 + m.tier * 10;
    for (let i = 0; i < count; i++) {
      g.particles.push({
        type: "sandwich",
        x: Math.random() * g.W,
        y: -Math.random() * g.H * 0.6,
        vx: (Math.random() - 0.5) * 60,
        vy: 120 + Math.random() * 160,
        rot: Math.random() * 6,
        vrot: (Math.random() - 0.5) * 6,
        size: g.blockH * (0.7 + Math.random() * 0.6),
        idx: Math.floor(Math.random() * 8),
        life: 2.4,
      });
    }
    // confetti for the big tiers
    if (m.tier >= 4) {
      const colors = ["#ffd23f", "#ffffff", "#101820", "#c60c30", "#a5acaf"];
      for (let i = 0; i < 60 + m.tier * 20; i++) {
        g.particles.push({
          type: "confetti",
          x: Math.random() * g.W,
          y: -Math.random() * g.H * 0.4,
          vx: (Math.random() - 0.5) * 120,
          vy: 100 + Math.random() * 180,
          rot: Math.random() * 6,
          vrot: (Math.random() - 0.5) * 10,
          size: g.blockH * (0.3 + Math.random() * 0.3),
          color: colors[i % colors.length],
          life: 2.6,
        });
      }
    }
  }, [sfxFanfare]);

  // ── Game over ────────────────────────────────────────────────────────────
  const endGame = useCallback((g) => {
    setPhase("over");
    phaseRef.current = "over";
    g.celebrateUntil = 0;
    setMilestone(null);
    sfxBuzzer();
    setBest((b) => {
      if (g.score > b) { saveBest(g.score); return g.score; }
      return b;
    });
  }, [sfxBuzzer, saveBest]);

  // ── Drop action ────────────────────────────────────────────────────────
  const drop = useCallback(() => {
    const g = gRef.current;
    if (!g) return;
    const a = g.active;
    const below = g.stack[g.stack.length - 1];
    const overlapL = Math.max(a.x, below.x);
    const overlapR = Math.min(a.x + a.w, below.x + below.w);
    const overlap = overlapR - overlapL;

    if (overlap <= 0) { endGame(g); return; }

    const perfectTol = Math.max(3, g.W * 0.012);
    const dx = a.x - below.x;
    let nx, nw;
    if (Math.abs(dx) <= perfectTol) {
      nx = below.x; nw = below.w;
      g.perfectAt = 1;
      g.flash = 1;
      sfxPerfect();
    } else {
      nx = overlapL; nw = overlap;
      // sliced-off chunk falls away
      let px, pw;
      if (a.x < overlapL) { px = a.x; pw = overlapL - a.x; }
      else { px = overlapR; pw = a.x + a.w - overlapR; }
      if (pw > 0.5) {
        g.pieces.push({
          x: px, y: g.activeY - g.camShift, w: pw, h: g.blockH,
          vx: (px < overlapL ? -1 : 1) * (40 + Math.random() * 40),
          vy: -20, rot: 0, vrot: (px < overlapL ? -1 : 1) * 3,
          idx: a.idx, life: 1,
        });
      }
      sfxClack();
    }

    const placed = { x: nx, w: nw, idx: a.idx };
    g.stack.push(placed);
    g.score += 1;
    setScore(g.score);
    g.camShift = g.blockH;
    g.speedMul = 1 + Math.min(g.score * 0.05, 1.6);

    // spawn next active block
    const startLeft = Math.random() < 0.5;
    g.active = {
      x: startLeft ? 0 : g.W - nw,
      w: nw,
      dir: startLeft ? 1 : -1,
      idx: a.idx + 1,
    };

    const m = milestoneFor(g.score);
    if (m) triggerMilestone(g, m);
  }, [endGame, sfxPerfect, sfxClack, triggerMilestone]);

  // ── Start / restart ──────────────────────────────────────────────────────
  const startGame = useCallback(() => {
    ensureAudio();
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const g = freshGame(rect.width, rect.height);
    g.last = performance.now();
    gRef.current = g;
    setScore(0);
    setMilestone(null);
    setPhase("playing");
    phaseRef.current = "playing";
  }, [ensureAudio, freshGame]);

  // ── Input ──────────────────────────────────────────────────────────────
  const onPress = useCallback(() => {
    ensureAudio();
    const p = phaseRef.current;
    if (p === "ready" || p === "over") { startGame(); return; }
    if (p === "playing") { drop(); return; }
  }, [ensureAudio, startGame, drop]);

  // ── Main loop + resize ───────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext("2d");

    const fit = () => {
      const rect = wrap.getBoundingClientRect();
      const cssW = rect.width;
      const cssH = rect.height;
      if (cssW < 2 || cssH < 2) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      let g = gRef.current;
      if (!g) {
        g = freshGame(cssW, cssH);
        g.last = performance.now();
        gRef.current = g;
      } else if (g.W && Math.abs(g.W - cssW) > 0.5) {
        rescale(g, cssW / g.W);
        g.W = cssW; g.H = cssH;
      }
    };
    fit();

    const loop = (now) => {
      const g = gRef.current;
      if (g) {
        const dt = Math.min(0.05, (now - g.last) / 1000);
        g.last = now;
        const ph = phaseRef.current;

        // slide active block
        if (ph === "playing") {
          const a = g.active;
          const speed = g.W * 0.42 * g.speedMul;
          a.x += a.dir * speed * dt;
          if (a.x <= 0) { a.x = 0; a.dir = 1; }
          else if (a.x + a.w >= g.W) { a.x = g.W - a.w; a.dir = -1; }
        }

        // ease camera
        if (g.camShift > 0) {
          g.camShift = Math.max(0, g.camShift - g.blockH * dt * 9);
        }
        // decay flash / perfect text
        if (g.flash > 0) g.flash = Math.max(0, g.flash - dt * 3);
        if (g.perfectAt > 0) g.perfectAt = Math.max(0, g.perfectAt - dt * 1.1);

        // sliced pieces
        g.pieces.forEach((p) => {
          p.vy += 900 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.rot += p.vrot * dt;
          p.life -= dt * 0.8;
        });
        g.pieces = g.pieces.filter((p) => p.life > 0 && p.y < g.H + 100);

        // particles
        g.particles.forEach((p) => {
          p.vy += 320 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.rot += p.vrot * dt;
          p.life -= dt * 0.5;
        });
        g.particles = g.particles.filter((p) => p.life > 0 && p.y < g.H + 120);

        // retire the non-blocking milestone toast once it has run its course
        if (g.celebrateUntil && now >= g.celebrateUntil) {
          g.celebrateUntil = 0;
          setMilestone(null);
        }

        render();
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    window.addEventListener("resize", fit);

    return () => {
      cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [freshGame, rescale, render]);

  // keyboard: space / enter to drop
  useEffect(() => {
    const onKey = (e) => {
      if (e.code === "Space" || e.key === " " || e.code === "Enter") {
        e.preventDefault();
        onPress();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onPress]);

  return (
    <div className="stk-root">
      <style>{CSS}</style>

      <div className="stk-head">
        <h1 className="stk-title">Ice Cream Stack</h1>
        <p className="stk-sub">
          Tap to drop the sandwich. Line it up — overhang gets sliced. Miss and
          you&apos;re fired.
        </p>
      </div>

      <div className="stk-hud">
        <div className="stk-hud-score">
          <span className="stk-hud-num">{score}</span>
          <span className="stk-hud-lbl">height</span>
        </div>
        <div className="stk-hud-right">
          <div className="stk-best">BEST&nbsp;{best}</div>
          <button
            type="button"
            className="stk-mute"
            aria-label={muted ? "Unmute" : "Mute"}
            onClick={() => setMuted((m) => !m)}
          >
            {muted ? "🔇" : "🔊"}
          </button>
        </div>
      </div>

      <div
        className="stk-stage"
        ref={wrapRef}
        onPointerDown={(e) => { e.preventDefault(); onPress(); }}
        role="button"
        tabIndex={0}
        aria-label="Ice Cream Stack game — tap to drop"
      >
        <canvas ref={canvasRef} className="stk-canvas" />

        {phase === "ready" && (
          <div className="stk-overlay stk-ready">
            <div className="stk-card">
              <div className="stk-emoji">🍨</div>
              <h2>Ice Cream Stack</h2>
              <p>Stack the sandwiches as high as you can.</p>
              <p className="stk-dim">Tap / click / spacebar to drop.</p>
              <button type="button" className="stk-btn" onClick={(e) => { e.stopPropagation(); onPress(); }}>
                Tap to Start
              </button>
            </div>
          </div>
        )}

        {milestone && phase !== "over" && (
          <div className={"stk-overlay stk-milestone tier-" + milestone.tier} aria-live="polite">
            <img className="stk-mike" src={milestone.img} alt="Coach Mike celebrates" draggable={false} />
            <div className="stk-banner">
              <span className="stk-banner-main">{milestone.text}</span>
              <span className="stk-banner-sub">{milestone.sub}</span>
            </div>
          </div>
        )}

        {phase === "over" && (
          <div className="stk-overlay stk-over" aria-live="polite">
            <div className="stk-card stk-fired">
              <img className="stk-mike-fired" src={IMG.alert} alt="Coach Mike is not pleased" draggable={false} />
              <h2 className="stk-fired-title">YOU&apos;RE FIRED!</h2>
              <p className="stk-fired-sub">The tower toppled. Clean out your locker.</p>
              <div className="stk-scores">
                <div><span className="stk-big">{score}</span><span className="stk-lbl">height</span></div>
                <div><span className="stk-big">{best}</span><span className="stk-lbl">best</span></div>
              </div>
              <button type="button" className="stk-btn stk-btn-red" onClick={(e) => { e.stopPropagation(); onPress(); }}>
                Play Again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const CSS = `
.stk-root{max-width:520px;margin:0 auto;padding:18px 14px 42px;font-family:var(--font-inter),system-ui,sans-serif;color:#e8eef4;}
.stk-head{text-align:center;margin-bottom:12px;}
.stk-title{font-family:var(--font-oswald),sans-serif;font-weight:700;text-transform:uppercase;letter-spacing:.04em;font-size:clamp(26px,6vw,40px);color:#f4f7fb;margin:0;text-shadow:0 2px 10px rgba(0,0,0,.4);}
.stk-sub{color:#9aa6b2;font-size:13px;margin:4px auto 0;max-width:34ch;line-height:1.4;}

.stk-hud{display:flex;align-items:center;justify-content:space-between;max-width:460px;margin:0 auto 8px;padding:0 2px;}
.stk-hud-score{display:flex;align-items:baseline;gap:7px;}
.stk-hud-num{font-family:var(--font-oswald),sans-serif;font-weight:700;font-size:30px;color:#ffd23f;line-height:1;}
.stk-hud-lbl{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#8894a2;}
.stk-hud-right{display:flex;align-items:center;gap:10px;}
.stk-best{font-family:var(--font-oswald),sans-serif;font-weight:600;letter-spacing:.08em;font-size:14px;color:#cdd8e4;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.1);border-radius:999px;padding:4px 12px;}
.stk-mute{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);border-radius:10px;width:40px;height:40px;font-size:18px;cursor:pointer;line-height:1;color:#fff;}
.stk-mute:hover{background:rgba(255,255,255,.14);}

.stk-stage{position:relative;width:100%;max-width:460px;aspect-ratio:9/16;margin:0 auto;border-radius:16px;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;cursor:pointer;box-shadow:0 20px 60px rgba(0,0,0,.45),inset 0 0 0 1px rgba(255,255,255,.06);}
.stk-stage:focus-visible{outline:3px solid #6aa9ff;outline-offset:3px;}
.stk-canvas{display:block;width:100%;height:100%;}

.stk-overlay{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;}
.stk-card{pointer-events:auto;background:rgba(8,12,22,.82);border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:26px 24px;text-align:center;max-width:86%;backdrop-filter:blur(6px);box-shadow:0 20px 50px rgba(0,0,0,.5);}
.stk-card h2{font-family:var(--font-oswald),sans-serif;font-weight:700;text-transform:uppercase;letter-spacing:.04em;font-size:clamp(22px,5vw,32px);margin:0 0 6px;color:#fff;}
.stk-card p{color:#aeb8c4;font-size:14px;margin:4px 0;}
.stk-card .stk-dim{color:#7f8b99;font-size:12px;}
.stk-emoji{font-size:44px;margin-bottom:6px;}
.stk-btn{pointer-events:auto;margin-top:16px;background:#ffd23f;color:#20160a;border:none;border-radius:999px;padding:13px 30px;font-family:var(--font-oswald),sans-serif;font-weight:700;letter-spacing:.06em;text-transform:uppercase;font-size:16px;cursor:pointer;min-height:48px;transition:transform .12s,background .15s;}
.stk-btn:hover{transform:scale(1.05);background:#ffdd66;}
.stk-btn:active{transform:scale(.98);}
.stk-btn-red{background:#c60c30;color:#fff;}
.stk-btn-red:hover{background:#e01339;}

/* milestone */
.stk-milestone{flex-direction:column;gap:8px;justify-content:flex-end;padding-bottom:12%;animation:stk-toast 1.8s ease forwards;}
.stk-mike{width:40%;max-width:180px;height:auto;filter:drop-shadow(0 12px 22px rgba(0,0,0,.55));animation:stk-pop .5s cubic-bezier(.2,1.5,.4,1) both;}
.stk-banner{display:flex;flex-direction:column;align-items:center;gap:2px;background:linear-gradient(180deg,rgba(198,12,48,.96),rgba(140,8,34,.96));border:2px solid #ffd23f;border-radius:12px;padding:10px 22px;box-shadow:0 10px 30px rgba(0,0,0,.5);animation:stk-slam .45s cubic-bezier(.2,1.5,.4,1) both;max-width:92%;}
.stk-banner-main{font-family:var(--font-oswald),sans-serif;font-weight:700;text-transform:uppercase;letter-spacing:.03em;font-size:clamp(20px,5.2vw,30px);color:#fff;text-align:center;line-height:1.05;text-shadow:0 2px 0 rgba(0,0,0,.4);}
.stk-banner-sub{font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#ffe9a0;text-align:center;}
.tier-5 .stk-banner{background:linear-gradient(180deg,rgba(255,196,0,.98),rgba(214,150,0,.98));}
.tier-5 .stk-banner-main{color:#20160a;text-shadow:0 2px 0 rgba(255,255,255,.3);}
.tier-5 .stk-banner-sub{color:#4a3410;}

/* fired */
.stk-fired{border-color:rgba(198,12,48,.6);}
.stk-mike-fired{width:140px;max-width:48%;height:auto;margin:0 auto 6px;display:block;filter:drop-shadow(0 10px 20px rgba(0,0,0,.5)) saturate(.85);animation:stk-shake .5s ease both;}
.stk-fired-title{color:#ff4d4d !important;font-size:clamp(26px,6.4vw,38px) !important;text-shadow:0 0 16px rgba(255,40,40,.5);}
.stk-fired-sub{color:#c6a0a0 !important;}
.stk-scores{display:flex;gap:26px;justify-content:center;margin:14px 0 2px;}
.stk-scores>div{display:flex;flex-direction:column;align-items:center;}
.stk-big{font-family:var(--font-oswald),sans-serif;font-weight:700;font-size:34px;color:#ffd23f;line-height:1;}
.stk-lbl{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#8894a2;margin-top:2px;}

/* light site theme: the dark game card stays as-is, but the page chrome
   around it (title, subtitle, HUD) needs readable dark-on-light colors */
html:not(.dark) .stk-title{color:#0b2345;text-shadow:none;}
html:not(.dark) .stk-sub{color:#44566a;}
html:not(.dark) .stk-hud-num{color:#b8860b;}
html:not(.dark) .stk-hud-lbl,html:not(.dark) .stk-lbl{color:#5a6a7b;}
html:not(.dark) .stk-best{color:#1f3350;background:rgba(0,0,0,.05);border-color:rgba(0,0,0,.18);}
html:not(.dark) .stk-mute{color:#1f3350;background:rgba(0,0,0,.05);border-color:rgba(0,0,0,.18);}
html:not(.dark) .stk-mute:hover{background:rgba(0,0,0,.1);}

@keyframes stk-fade{from{opacity:0}to{opacity:1}}
@keyframes stk-toast{0%{opacity:0;transform:translateY(-16px) scale(.92)}9%{opacity:1;transform:translateY(0) scale(1)}80%{opacity:1;transform:translateY(0) scale(1)}100%{opacity:0;transform:translateY(-10px) scale(.98)}}
@keyframes stk-pop{0%{opacity:0;transform:scale(.4)}100%{opacity:1;transform:scale(1)}}
@keyframes stk-slam{0%{opacity:0;transform:scale(1.6)}100%{opacity:1;transform:scale(1)}}
@keyframes stk-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px) rotate(-2deg)}40%{transform:translateX(6px) rotate(2deg)}60%{transform:translateX(-4px)}80%{transform:translateX(4px)}}

@media (prefers-reduced-motion: reduce){
  .stk-mike,.stk-banner,.stk-mike-fired,.stk-milestone{animation:none !important;}
}
`;
