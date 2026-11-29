"use client";

import { useState, useRef, useEffect, useCallback } from "react";

// ââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââ
//  âï¸  EDIT THE SECRET ARTICLE HERE
//
//  Austin â this is the ONLY place you touch to write the real article.
//  Replace `title`, `subtitle`, and the `body` paragraphs (one string per
//  paragraph) with whatever you want. It's plain text; leave the rest alone.
// ââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââ
const SECRET_ARTICLE = {
  title: "[ CLASSIFIED ]",
  subtitle: "ICE CREAM SANDWICH PROTOCOL // EYES ONLY",
  body: [
    "// PLACEHOLDER â this is where Austin's secret article goes.",
    "You found it. The chest was never about the ice cream. The ice cream was about the chest. Or something â honestly the real article hasn't been written yet, which is exactly why you're reading this beautifully redacted placeholder instead.",
    "When Austin writes the real thing, it drops in right here: open components/IceCreamMode.jsx, find the SECRET_ARTICLE constant at the top, and swap these words for the truth. The dossier will reassemble itself.",
    "Until then: Ice Cream Sandwich Mode remains active. Tell no one. Or tell everyone. The protocol is flexible.",
  ],
  footer: "END OF TRANSMISSION",
};

const IMG = {
  sleeping: "/mike/mike_sleeping.webp",
  alert: "/mike/mike_alert.webp",
  happy: "/mike/mike_happy.webp",
  terminator: "/mike/mike_terminator.webp",
  icecream: "/mike/icecream.webp",
};

// Typed terminal copy
const TAG_TEXT = "Ice cream sandwich mode activated";
const XMIT_TEXT = "Rodgersâ¦Terminated. Target: Denver. Initiating Foggy Night Protocolâ¦";

// Timeline (ms)
const CHEST_OPEN_MS = 650;
const HAPPY_HOLD_MS = 3000; // happy â terminator
const TERM_HOLD_MS = 4000; // terminator â eye zoom
const ZOOM_MS = 1500; // eye-zoom duration â transmission
const XMIT_PAUSE_MS = 1700; // after line finishes typing â article

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ââ Synthesized Web Audio engine (no audio files) âââââââââââââââââââââââââââ
// Lazily creates/resumes an AudioContext on first user gesture (chest click),
// so autoplay policies are respected. Every call is wrapped so audio failures
// never break the experience.
function makeAudioEngine() {
  let ctx = null;
  let muted = false;

  const getCtx = () => {
    if (typeof window === "undefined") return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch {
        return null;
      }
    }
    return ctx;
  };

  const resume = () => {
    const c = getCtx();
    if (c && c.state === "suspended") {
      try {
        c.resume();
      } catch {}
    }
    return c;
  };

  const tone = ({ freq = 440, type = "sine", dur = 0.2, gain = 0.2, slideTo = null, delay = 0 }) => {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    try {
      const t0 = c.currentTime + delay;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g).connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.03);
    } catch {}
  };

  const noise = ({ dur = 0.3, gain = 0.2, delay = 0, lp = 1200 }) => {
    if (muted) return;
    const c = getCtx();
    if (!c) return;
    try {
      const t0 = c.currentTime + delay;
      const n = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, n, c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = c.createBufferSource();
      src.buffer = buf;
      const filt = c.createBiquadFilter();
      filt.type = "lowpass";
      filt.frequency.value = lp;
      const g = c.createGain();
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filt).connect(g).connect(c.destination);
      src.start(t0);
      src.stop(t0 + dur + 0.03);
    } catch {}
  };

  return {
    resume,
    setMuted: (m) => {
      muted = m;
    },
    // creak + thunk when the chest opens
    chestOpen() {
      noise({ dur: 0.4, gain: 0.1, lp: 700 });
      tone({ freq: 150, type: "sawtooth", dur: 0.32, gain: 0.1, slideTo: 70 });
      tone({ freq: 90, type: "square", dur: 0.16, gain: 0.16, delay: 0.3 }); // thunk
    },
    // little pickup blip when the sandwich is grabbed
    grab() {
      tone({ freq: 600, type: "triangle", dur: 0.08, gain: 0.14, slideTo: 900 });
    },
    // happy chime when Mike gets the sandwich
    chime() {
      [523, 659, 784, 1047].forEach((f, i) =>
        tone({ freq: f, type: "sine", dur: 0.32, gain: 0.12, delay: i * 0.08 })
      );
    },
    // dramatic power-up / transform at the Terminator moment
    powerup() {
      tone({ freq: 110, type: "sawtooth", dur: 0.85, gain: 0.16, slideTo: 880 });
      tone({ freq: 55, type: "square", dur: 0.95, gain: 0.12, slideTo: 220 });
      noise({ dur: 0.5, gain: 0.08, lp: 2200, delay: 0.1 });
    },
    // terminal "typing beep" tick as text types out
    tick() {
      tone({ freq: 1250, type: "square", dur: 0.018, gain: 0.04 });
    },
    // deep whoosh / zoom for the eye-zoom
    whoosh() {
      noise({ dur: 1.2, gain: 0.16, lp: 600 });
      tone({ freq: 420, type: "sine", dur: 1.2, gain: 0.1, slideTo: 40 });
    },
  };
}

// ââ Terminal typewriter âââââââââââââââââââââââââââââââââââââââââââââââââââââ
// Types text character-by-character with a blinking cursor. Pauses longer on
// "â¦" / "." for computer-terminal cadence and fires onTick per visible char.
function Typewriter({ text, speed = 55, className, onTick, onDone }) {
  const [n, setN] = useState(0);
  const tickRef = useRef(onTick);
  const doneRef = useRef(onDone);
  tickRef.current = onTick;
  doneRef.current = onDone;

  useEffect(() => {
    let i = 0;
    let timer = null;
    let cancelled = false;
    setN(0);

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reduced) {
      setN(text.length);
      const t = setTimeout(() => doneRef.current && doneRef.current(), 400);
      return () => clearTimeout(t);
    }

    const step = () => {
      if (cancelled) return;
      i += 1;
      setN(i);
      const ch = text[i - 1];
      if (ch && ch !== " " && ch !== "\n" && tickRef.current) tickRef.current();
      if (i < text.length) {
        let d = speed;
        if (ch === "â¦") d = speed * 8;
        else if (ch === "." || ch === ":") d = speed * 5;
        else if (ch === "\n") d = speed * 4;
        timer = setTimeout(step, d);
      } else if (doneRef.current) {
        doneRef.current();
      }
    };
    timer = setTimeout(step, speed);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [text, speed]);

  return (
    <span className={className}>
      {text.slice(0, n)}
      <span className="ic-caret" aria-hidden="true">
        â®
      </span>
    </span>
  );
}

export default function IceCreamMode() {
  // phase: sleep â opening â ready â happy â terminator â zoom â transmission â article
  const [phase, setPhase] = useState("sleep");
  const [dragging, setDragging] = useState(false);
  const [near, setNear] = useState(false);
  const [muted, setMuted] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // sandwich center, scene px
  const [eye, setEye] = useState({ x: 0, y: 0 }); // zoom flare origin, scene px

  const sceneRef = useRef(null);
  const mikeRef = useRef(null);
  const chestRef = useRef(null);
  const restRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef(null);
  const timers = useRef([]);
  const audioRef = useRef(null);

  const getAudio = () => {
    if (!audioRef.current) audioRef.current = makeAudioEngine();
    return audioRef.current;
  };

  const addTimer = (fn, ms) => {
    const id = setTimeout(fn, ms);
    timers.current.push(id);
    return id;
  };
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const toggleMute = () => {
    setMuted((m) => {
      const nm = !m;
      getAudio().setMuted(nm);
      return nm;
    });
  };

  const beepTick = useCallback(() => getAudio().tick(), []);

  // ââ Chest â sandwich ââââââââââââââââââââââââââââââââââââââââââââââââââââââ
  const openChest = useCallback(() => {
    if (phase !== "sleep") return;
    // First user gesture: unlock/resume audio, then play the open sound.
    const audio = getAudio();
    audio.resume();
    audio.chestOpen();
    setPhase("opening");
    addTimer(() => {
      // Rest spot: just above the open chest.
      const scene = sceneRef.current;
      const chest = chestRef.current;
      if (scene && chest) {
        const sr = scene.getBoundingClientRect();
        const cr = chest.getBoundingClientRect();
        restRef.current = {
          x: cr.left + cr.width * 0.5 - sr.left,
          y: cr.top - sr.top - 6,
        };
        setPos(restRef.current);
      }
      setPhase("ready");
    }, CHEST_OPEN_MS);
  }, [phase]);

  // ââ Drag ââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââââ
  const headPoint = (sr) => {
    const mr = mikeRef.current.getBoundingClientRect();
    return {
      x: mr.left + mr.width * 0.5 - sr.left,
      y: mr.top + mr.height * 0.22 - sr.top,
      r: mr.width * 0.62,
    };
  };

  const onPointerDown = (e) => {
    if (phase !== "ready") return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    getAudio().grab();
    const sr = sceneRef.current.getBoundingClientRect();
    dragRef.current = {
      sr,
      offX: e.clientX - (sr.left + pos.x),
      offY: e.clientY - (sr.top + pos.y),
    };
    setDragging(true);
  };

  const onPointerMove = (e) => {
    if (!dragging || !dragRef.current) return;
    const { offX, offY } = dragRef.current;
    const sr = sceneRef.current.getBoundingClientRect();
    const nx = clamp(e.clientX - sr.left - offX, 0, sr.width);
    const ny = clamp(e.clientY - sr.top - offY, 0, sr.height);
    setPos({ x: nx, y: ny });
    const h = headPoint(sr);
    setNear(Math.hypot(nx - h.x, ny - h.y) < h.r);
  };

  const returnToRest = () => {
    setPos(restRef.current);
    setNear(false);
  };

  const onPointerUp = (e) => {
    if (!dragging || !dragRef.current) return;
    setDragging(false);
    const { offX, offY } = dragRef.current;
    const sr = sceneRef.current.getBoundingClientRect();
    const nx = clamp(e.clientX - sr.left - offX, 0, sr.width);
    const ny = clamp(e.clientY - sr.top - offY, 0, sr.height);
    const h = headPoint(sr);
    if (Math.hypot(nx - h.x, ny - h.y) < h.r) {
      succeed();
    } else {
      returnToRest();
    }
  };

  // ââ Success timeline ââââââââââââââââââââââââââââââââââââââââââââââââââââââââ
  const succeed = () => {
    const audio = getAudio();
    setNear(false);
    setPhase("happy");
    audio.chime();
    addTimer(() => {
      audio.powerup();
      setPhase("terminator");
    }, HAPPY_HOLD_MS);
    addTimer(() => {
      // Lock the eye-zoom origin to Mike's glowing eye (52% / 22% of the image).
      const scene = sceneRef.current;
      const mike = mikeRef.current;
      if (scene && mike) {
        const sr = scene.getBoundingClientRect();
        const mr = mike.getBoundingClientRect();
        setEye({
          x: mr.left + mr.width * 0.52 - sr.left,
          y: mr.top + mr.height * 0.22 - sr.top,
        });
      }
      audio.whoosh();
      setPhase("zoom");
    }, HAPPY_HOLD_MS + TERM_HOLD_MS);
    addTimer(() => setPhase("transmission"), HAPPY_HOLD_MS + TERM_HOLD_MS + ZOOM_MS);
  };

  // After the transmission line finishes typing, reveal the article.
  const onXmitDone = useCallback(() => {
    addTimer(() => setPhase("article"), XMIT_PAUSE_MS);
  }, []);

  const reset = () => {
    clearTimers();
    setDragging(false);
    setNear(false);
    setPhase("sleep");
  };

  // ââ Derived visuals ââââââââââââââââââââââââââââââââââââââââââââââââââââââââââ
  const isTerminator =
    phase === "terminator" ||
    phase === "zoom" ||
    phase === "transmission" ||
    phase === "article";
  const sleeping = phase === "sleep" || phase === "opening" || phase === "ready";
  const alertLook = dragging && near && phase === "ready";

  let mikeSrc = IMG.sleeping;
  if (phase === "happy") mikeSrc = IMG.happy;
  else if (isTerminator) mikeSrc = IMG.terminator;
  else if (alertLook) mikeSrc = IMG.alert;

  const showSandwich = phase === "ready";
  const chestOpen = phase !== "sleep";
  const showReplay =
    phase === "happy" ||
    phase === "terminator" ||
    phase === "zoom" ||
    phase === "transmission" ||
    phase === "article";

  return (
    <div className="ic-root">
      <style>{CSS}</style>

      <div
        className="ic-stage"
        ref={sceneRef}
        data-phase={phase}
        data-sleeping={sleeping && !alertLook ? "1" : "0"}
      >
        <div className="ic-backdrop" />
        <div className="ic-floor" />
        <div className="ic-vignette" />

        {/* Mike â TOP of the stage */}
        <div className="ic-mikeSlot">
          <div
            className={
              "ic-mikeWrap" +
              (sleeping && !alertLook ? " is-sleeping" : "") +
              (phase === "zoom" ? " is-zoom" : "") +
              (phase === "happy" ? " is-pop" : "")
            }
            style={phase === "zoom" ? { transformOrigin: "52% 22%" } : undefined}
          >
            <img ref={mikeRef} className="ic-mike" src={mikeSrc} alt="Mike" draggable={false} />
            {sleeping && !alertLook && (
              <div className="ic-zzz" aria-hidden="true">
                <span>z</span>
                <span>Z</span>
                <span>z</span>
              </div>
            )}
            {phase === "happy" && (
              <div className="ic-sparkles" aria-hidden="true">
                <span>â¦</span>
                <span>â§</span>
                <span>â</span>
                <span>â¦</span>
                <span className="ic-yum">yum</span>
              </div>
            )}
          </div>
        </div>

        {/* Chest â BOTTOM of the stage */}
        <div
          ref={chestRef}
          className={"ic-chest" + (chestOpen ? " is-open" : "")}
          onClick={openChest}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openChest();
            }
          }}
          role="button"
          tabIndex={0}
          aria-label="Open the ice cream chest"
        >
          <div className="ic-chest-glow" />
          <div className="ic-chest-lid">
            <div className="ic-chest-lid-face" />
          </div>
          <div className="ic-chest-body">
            <div className="ic-chest-band" />
            <div className="ic-chest-label">ICE CREAM</div>
            <div className="ic-chest-lock" />
          </div>
          {chestOpen && <div className="ic-chest-burst" />}
        </div>

        {/* Draggable sandwich */}
        {showSandwich && (
          <img
            className={"ic-sandwich" + (dragging ? " is-drag" : "")}
            src={IMG.icecream}
            alt="Ice cream sandwich"
            draggable={false}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            style={{ left: pos.x + "px", top: pos.y + "px" }}
          />
        )}

        {/* Terminator slam text + red flash */}
        {phase === "terminator" && <div className="ic-redflash" />}
        {isTerminator && phase !== "transmission" && phase !== "article" && (
          <div className={"ic-tagline" + (phase === "zoom" ? " is-fade" : "")}>
            <div className="ic-terminal ic-tag-term">
              <Typewriter text={TAG_TEXT} speed={46} onTick={beepTick} />
            </div>
          </div>
        )}

        {/* Eye-zoom red flare */}
        {phase === "zoom" && (
          <div className="ic-flare" style={{ left: eye.x + "px", top: eye.y + "px" }} />
        )}

        {/* Transmission terminal â typed line before the secret article */}
        {phase === "transmission" && (
          <div className="ic-transmission">
            <div className="ic-terminal ic-xmit">
              <div className="ic-xmit-boot">
                <div>&gt; ESTABLISHING SECURE UPLINKâ¦â¦â¦â¦â¦â¦ OK</div>
                <div>&gt; DECRYPTING TARGET DOSSIERâ¦â¦â¦â¦â¦â¦ OK</div>
                <div>&gt;</div>
              </div>
              <Typewriter
                text={XMIT_TEXT}
                speed={82}
                className="ic-xmit-body"
                onTick={beepTick}
                onDone={onXmitDone}
              />
            </div>
          </div>
        )}

        {/* Secret article reveal */}
        {phase === "article" && (
          <div className="ic-article">
            <div className="ic-doc">
              <div className="ic-doc-top">
                <span className="ic-doc-dot" />
                TOP SECRET // {SECRET_ARTICLE.subtitle}
              </div>
              <h2 className="ic-doc-title">{SECRET_ARTICLE.title}</h2>
              {SECRET_ARTICLE.body.map((p, i) => (
                <p key={i} className="ic-doc-p">
                  {p}
                </p>
              ))}
              <div className="ic-doc-foot">{SECRET_ARTICLE.footer}</div>
              <div className="ic-stamp">REDACTED</div>
            </div>
          </div>
        )}

        {/* Mute toggle */}
        <button
          className="ic-mute"
          onClick={toggleMute}
          type="button"
          aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
          aria-pressed={muted}
          title={muted ? "Sound off" : "Sound on"}
        >
          {muted ? "ð" : "ð"}
        </button>

        {/* Replay */}
        {showReplay && (
          <button className="ic-replay" onClick={reset} type="button">
            â» Replay
          </button>
        )}
      </div>
    </div>
  );
}

const CSS = `
.ic-root{max-width:1000px;margin:0 auto;padding:24px 16px 48px;font-family:var(--font-inter),system-ui,sans-serif;}

.ic-stage{position:relative;width:100%;height:clamp(440px,72vh,700px);height:max(360px, min(clamp(440px,72vh,700px), calc(100svh - 150px)));border-radius:18px;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;box-shadow:0 20px 60px rgba(0,0,0,.4),inset 0 0 0 1px rgba(255,255,255,.05);}
.ic-backdrop{position:absolute;inset:0;background:
  radial-gradient(130% 90% at 50% 8%, #2a3447 0%, #1a2130 42%, #10141d 100%);}
.ic-floor{position:absolute;left:0;right:0;bottom:0;height:30%;background:
  linear-gradient(180deg, rgba(60,45,35,0) 0%, rgba(54,40,30,.55) 40%, rgba(40,28,20,.85) 100%);
  box-shadow:inset 0 10px 30px rgba(0,0,0,.4);}
.ic-vignette{position:absolute;inset:0;pointer-events:none;background:radial-gradient(120% 100% at 50% 40%, transparent 55%, rgba(0,0,0,.55) 100%);}

/* Mike â vertical layout, top-center */
.ic-mikeSlot{position:absolute;left:50%;top:3%;transform:translateX(-50%);width:clamp(180px,42%,340px);z-index:3;}
.ic-mikeWrap{position:relative;width:100%;will-change:transform;}
.ic-mike{display:block;width:100%;height:auto;filter:drop-shadow(0 18px 24px rgba(0,0,0,.45));}
.ic-mikeWrap.is-sleeping{animation:ic-breathe 3.6s ease-in-out infinite;}
.ic-mikeWrap.is-sleeping .ic-mike{filter:drop-shadow(0 18px 24px rgba(0,0,0,.45)) brightness(.82) saturate(.85);}
.ic-mikeWrap.is-pop{animation:ic-pop .5s cubic-bezier(.2,1.4,.5,1) 1;}
.ic-mikeWrap.is-zoom{transition:transform ${ZOOM_MS}ms cubic-bezier(.72,0,.84,0);transform:scale(3.4);z-index:20;}
@keyframes ic-breathe{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-1.4%) scale(1.012)}}
@keyframes ic-pop{0%{transform:scale(1)}40%{transform:scale(1.07)}100%{transform:scale(1)}}

/* Zzz */
.ic-zzz{position:absolute;top:0;left:70%;z-index:4;pointer-events:none;}
.ic-zzz span{position:absolute;font-family:var(--font-oswald),sans-serif;font-weight:700;color:#bcd3ff;opacity:0;text-shadow:0 2px 6px rgba(0,0,0,.5);}
.ic-zzz span:nth-child(1){font-size:18px;animation:ic-float 3s ease-in-out infinite;}
.ic-zzz span:nth-child(2){font-size:26px;left:14px;animation:ic-float 3s ease-in-out .9s infinite;}
.ic-zzz span:nth-child(3){font-size:34px;left:32px;animation:ic-float 3s ease-in-out 1.8s infinite;}
@keyframes ic-float{0%{opacity:0;transform:translate(0,0) rotate(-6deg)}20%{opacity:.95}100%{opacity:0;transform:translate(26px,-60px) rotate(10deg)}}

/* Sparkles */
.ic-sparkles{position:absolute;inset:0;z-index:5;pointer-events:none;}
.ic-sparkles span{position:absolute;color:#ffe27a;font-size:20px;opacity:0;text-shadow:0 0 8px rgba(255,210,80,.8);animation:ic-spark 1.1s ease-out infinite;}
.ic-sparkles span:nth-child(1){top:18%;left:20%;animation-delay:0s;}
.ic-sparkles span:nth-child(2){top:12%;left:66%;animation-delay:.25s;}
.ic-sparkles span:nth-child(3){top:40%;left:84%;animation-delay:.5s;font-size:24px;}
.ic-sparkles span:nth-child(4){top:50%;left:6%;animation-delay:.7s;}
@keyframes ic-spark{0%{opacity:0;transform:scale(.4) rotate(0)}40%{opacity:1;transform:scale(1.1) rotate(20deg)}100%{opacity:0;transform:scale(.5) rotate(40deg)}}
.ic-yum{color:#fff !important;font-family:var(--font-oswald),sans-serif;font-weight:700;font-size:22px !important;top:26% !important;left:40% !important;animation:ic-yum 1.4s ease-out forwards !important;text-shadow:0 2px 8px rgba(0,0,0,.6) !important;}
@keyframes ic-yum{0%{opacity:0;transform:translateY(8px) scale(.6)}30%{opacity:1;transform:translateY(-6px) scale(1.1)}100%{opacity:0;transform:translateY(-34px) scale(1)}}

/* Chest â bottom-center */
.ic-chest{position:absolute;left:50%;bottom:6%;transform:translateX(-50%);width:clamp(118px,26%,210px);aspect-ratio:1/0.82;z-index:2;cursor:pointer;transition:transform .2s;}
.ic-chest:hover{transform:translateX(-50%) translateY(-3px) scale(1.02);}
.ic-chest:focus-visible{outline:3px solid #6aa9ff;outline-offset:4px;border-radius:8px;}
.ic-chest-glow{position:absolute;inset:-18%;border-radius:50%;background:radial-gradient(circle,rgba(120,200,255,.28),transparent 68%);opacity:.5;animation:ic-pulse 2.4s ease-in-out infinite;}
@keyframes ic-pulse{0%,100%{opacity:.35;transform:scale(.95)}50%{opacity:.7;transform:scale(1.05)}}
.ic-chest-body{position:absolute;left:0;right:0;bottom:0;height:62%;border-radius:8px 8px 10px 10px;background:linear-gradient(180deg,#6b4423 0%,#53351b 60%,#3e2713 100%);box-shadow:inset 0 2px 0 rgba(255,220,170,.25),0 8px 16px rgba(0,0,0,.45);border:2px solid #2c1a0d;overflow:hidden;}
.ic-chest-band{position:absolute;top:20%;left:-2px;right:-2px;height:22%;background:repeating-linear-gradient(90deg,#caa34f 0 10%,#a9842f 10% 20%);box-shadow:inset 0 0 4px rgba(0,0,0,.4);}
.ic-chest-label{position:absolute;bottom:10%;left:0;right:0;text-align:center;font-family:var(--font-oswald),sans-serif;font-weight:700;letter-spacing:.06em;color:#fff5e0;font-size:clamp(11px,2.8vw,17px);text-shadow:0 1px 2px rgba(0,0,0,.6);}
.ic-chest-lock{position:absolute;top:36%;left:50%;width:14%;height:20%;transform:translateX(-50%);background:linear-gradient(180deg,#ffd77a,#b8860b);border:1px solid #6b4a08;border-radius:3px;z-index:2;}
.ic-chest-lid{position:absolute;left:0;right:0;bottom:62%;height:40%;transform-origin:50% 100%;transition:transform .55s cubic-bezier(.3,1.3,.5,1);z-index:3;}
.ic-chest-lid-face{position:absolute;inset:0;border-radius:10px 10px 4px 4px;background:linear-gradient(180deg,#7a4e28 0%,#5c3a1d 100%);border:2px solid #2c1a0d;box-shadow:inset 0 2px 0 rgba(255,220,170,.3);}
.ic-chest.is-open .ic-chest-lid{transform:rotateX(118deg);}
.ic-chest.is-open .ic-chest-glow{opacity:0;}
.ic-chest-burst{position:absolute;left:50%;top:40%;width:40%;height:40%;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,rgba(255,255,220,.9),rgba(255,210,120,.3) 50%,transparent 70%);animation:ic-burst .6s ease-out forwards;z-index:4;pointer-events:none;}
@keyframes ic-burst{0%{opacity:0;transform:translate(-50%,-50%) scale(.2)}40%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(2.6)}}

/* Sandwich */
.ic-sandwich{position:absolute;width:clamp(96px,17%,160px);height:auto;z-index:15;transform:translate(-50%,-50%);cursor:grab;touch-action:none;filter:drop-shadow(0 10px 14px rgba(0,0,0,.5));animation:ic-sbob 2.2s ease-in-out infinite;transition:left .35s cubic-bezier(.3,1.2,.5,1),top .35s cubic-bezier(.3,1.2,.5,1);}
.ic-sandwich.is-drag{cursor:grabbing;animation:none;transition:none;transform:translate(-50%,-50%) scale(1.08) rotate(-4deg);}
@keyframes ic-sbob{0%,100%{transform:translate(-50%,-50%) rotate(-2deg)}50%{transform:translate(-50%,-55%) rotate(2deg)}}

/* Terminal / typewriter shared look */
.ic-terminal{font-family:"Courier New",ui-monospace,SFMono-Regular,Menlo,monospace;color:#ff5a5a;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;box-sizing:border-box;max-width:100%;letter-spacing:.04em;text-shadow:0 0 6px rgba(255,50,50,.65),0 0 14px rgba(255,40,40,.35);}
.ic-caret{display:inline-block;margin-left:1px;color:#ff8a8a;animation:ic-blink 1s steps(1,end) infinite;}
@keyframes ic-blink{0%,49%{opacity:1}50%,100%{opacity:0}}

/* Terminator */
.ic-redflash{position:absolute;inset:0;z-index:18;background:radial-gradient(circle at 50% 24%,rgba(255,40,40,.9),rgba(140,0,0,.4) 40%,transparent 72%);mix-blend-mode:screen;animation:ic-flash 2.6s ease-out forwards;pointer-events:none;}
@keyframes ic-flash{0%{opacity:0}8%{opacity:1}18%{opacity:.2}24%{opacity:.9}34%{opacity:.35}100%{opacity:.35}}
/* Positioned low + clear of Mike's face (Mike sits at the top of the stage) */
.ic-tagline{position:absolute;left:50%;top:56%;transform:translate(-50%,-50%);width:min(92vw,520px);max-width:520px;box-sizing:border-box;z-index:19;text-align:center;pointer-events:none;}
.ic-tagline.is-fade{animation:ic-fadeout .6s ease forwards;}
@keyframes ic-fadeout{to{opacity:0}}
.ic-tag-term{display:block;background:linear-gradient(180deg,rgba(28,0,0,.82),rgba(12,0,0,.9));border:1px solid rgba(255,70,70,.5);border-left:4px solid #ff3b3b;border-radius:8px;padding:14px 16px;font-weight:700;font-size:clamp(13px,3.6vw,28px);line-height:1.35;letter-spacing:.08em;box-shadow:0 0 30px rgba(255,40,40,.35),inset 0 0 40px rgba(255,0,0,.08);position:relative;overflow:hidden;animation:ic-slam .45s cubic-bezier(.2,1.4,.4,1) both;}
.ic-tag-term::after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(0,0,0,0) 0px,rgba(0,0,0,0) 2px,rgba(0,0,0,.18) 3px,rgba(0,0,0,0) 4px);mix-blend-mode:multiply;animation:ic-scan 6s linear infinite;}
@keyframes ic-scan{to{background-position:0 120px}}
@keyframes ic-slam{0%{opacity:0;transform:scale(1.25);filter:blur(5px)}100%{opacity:1;transform:scale(1);filter:blur(0)}}

/* Eye zoom flare */
.ic-flare{position:absolute;z-index:19;width:16px;height:16px;transform:translate(-50%,-50%);border-radius:50%;background:radial-gradient(circle,#fff 0%,#ff2a2a 28%,#8b0000 70%,#5a0000 100%);box-shadow:0 0 40px 20px rgba(255,40,40,.8);animation:ic-grow ${ZOOM_MS}ms cubic-bezier(.7,0,.84,0) forwards;pointer-events:none;}
@keyframes ic-grow{0%{opacity:.6;width:16px;height:16px}30%{opacity:1}100%{opacity:1;width:300vmax;height:300vmax}}

/* Transmission terminal screen */
.ic-transmission{position:absolute;inset:0;z-index:24;display:flex;align-items:center;justify-content:center;padding:clamp(14px,4vw,24px);background:radial-gradient(circle at 50% 42%,#2a0000,#120000 70%,#060000);animation:ic-artin .5s ease forwards;overflow:hidden;}
.ic-transmission::after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(0,0,0,0) 0px,rgba(0,0,0,0) 2px,rgba(0,0,0,.22) 3px,rgba(0,0,0,0) 4px);animation:ic-scan 6s linear infinite;}
.ic-xmit{max-width:min(92vw,560px);width:100%;box-sizing:border-box;font-size:clamp(12px,3vw,22px);line-height:1.6;}
.ic-xmit-boot{color:#9a2a2a;text-shadow:0 0 5px rgba(255,40,40,.35);font-size:clamp(11px,2.6vw,15px);opacity:.75;margin-bottom:14px;animation:ic-bootin .4s ease both;}
@keyframes ic-bootin{from{opacity:0}to{opacity:.75}}
.ic-xmit-body{display:block;color:#ff6a6a;text-shadow:0 0 8px rgba(255,50,50,.7),0 0 18px rgba(255,40,40,.4);font-weight:700;}

/* Secret article */
.ic-article{position:absolute;inset:0;z-index:25;display:flex;align-items:center;justify-content:center;padding:18px;background:radial-gradient(circle at 50% 40%,#3a0000,#180000 70%,#0c0000);animation:ic-artin .7s ease forwards;overflow:auto;}
@keyframes ic-artin{from{opacity:0}to{opacity:1}}
.ic-doc{position:relative;max-width:620px;width:100%;background:rgba(10,8,8,.82);border:1px solid rgba(255,70,70,.4);border-radius:12px;padding:28px 26px 34px;box-shadow:0 0 50px rgba(255,40,40,.25),inset 0 0 0 1px rgba(255,255,255,.03);font-family:"Courier New",ui-monospace,monospace;animation:ic-docup .6s .15s cubic-bezier(.2,1,.4,1) both;}
@keyframes ic-docup{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:translateY(0)}}
.ic-doc-top{display:flex;align-items:center;gap:8px;font-size:11px;letter-spacing:.14em;color:#ff6a6a;text-transform:uppercase;border-bottom:1px dashed rgba(255,80,80,.35);padding-bottom:10px;margin-bottom:14px;}
.ic-doc-dot{width:9px;height:9px;border-radius:50%;background:#ff3b3b;box-shadow:0 0 10px #ff3b3b;animation:ic-pulse 1.4s infinite;}
.ic-doc-title{font-family:var(--font-oswald),sans-serif;font-weight:700;letter-spacing:.14em;color:#ff4d4d;font-size:clamp(26px,6vw,40px);text-shadow:0 0 16px rgba(255,40,40,.6);margin:0 0 16px;}
.ic-doc-p{color:#e7d9d9;font-size:14px;line-height:1.7;margin:0 0 14px;}
.ic-doc-p:first-of-type{color:#ff9a9a;}
.ic-doc-foot{margin-top:18px;font-size:11px;letter-spacing:.3em;color:#ff6a6a;text-align:right;}
.ic-stamp{position:absolute;top:40px;right:-6px;transform:rotate(12deg);border:3px solid rgba(255,60,60,.7);color:rgba(255,60,60,.8);font-family:var(--font-oswald),sans-serif;font-weight:700;letter-spacing:.1em;font-size:18px;padding:4px 14px;border-radius:6px;opacity:.75;pointer-events:none;}

/* Mute toggle */
.ic-mute{position:absolute;left:14px;top:14px;z-index:30;background:rgba(0,0,0,.55);color:#fff;border:1px solid rgba(255,255,255,.25);border-radius:999px;width:44px;height:44px;font-size:18px;line-height:1;cursor:pointer;backdrop-filter:blur(6px);transition:background .15s,transform .15s;}
.ic-mute:hover{background:rgba(255,255,255,.18);transform:scale(1.06);}
.ic-mute:focus-visible{outline:2px solid #6aa9ff;outline-offset:2px;}

/* Replay */
.ic-replay{position:absolute;right:14px;top:14px;z-index:30;background:rgba(0,0,0,.55);color:#fff;border:1px solid rgba(255,255,255,.25);border-radius:999px;padding:9px 16px;font-size:13px;font-weight:600;cursor:pointer;min-height:44px;backdrop-filter:blur(6px);transition:background .15s,transform .15s;}
.ic-replay:hover{background:rgba(255,60,60,.7);transform:scale(1.04);}
.ic-replay:focus-visible{outline:2px solid #6aa9ff;outline-offset:2px;}

@media (prefers-reduced-motion: reduce){
  .ic-mikeWrap.is-sleeping,.ic-zzz span,.ic-chest-glow,.ic-sandwich,.ic-doc-dot,.ic-sparkles span,.ic-caret,.ic-tag-term::after,.ic-transmission::after{animation:none !important;}
}
`;
