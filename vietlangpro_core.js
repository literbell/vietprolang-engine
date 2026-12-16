/**
 * Vietprolang Core v2.0 — Thư viện lõi dùng chung cho Composer / Player / Export / Convert
 * Quy tắc: A..U phím trắng (A3→G6), chữ thường là nốt giáng, -/+ dịch 1 quãng tám,
 *          ~ luyến giai điệu, _ nối trường độ, (1) nghỉ, | vạch nhịp, |: :| nhắc lại,
 *          [Am] hợp âm, . staccato, @ fermata, # dấu thăng.
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "vietprolang_music_score";
  const LEGACY_KEYS = ["vietprolang_current_score", "vietprolang_score"];

  // Phím trắng A→U (piano): A3 B3 C4 … G4 A4 … G6
  const BASE_FREQ = {
    A: 220.00, B: 246.94, C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.00,
    H: 440.00, I: 493.88, J: 523.25, K: 587.33, L: 659.26, M: 698.46, N: 783.99,
    O: 880.00, P: 987.77, Q: 1046.50, R: 1174.66, S: 1318.51, T: 1396.91, U: 1567.98,
    // Phím đen (giáng của chữ hoa tương ứng) — không có c f j m q t
    a: 207.65, b: 233.08, d: 277.18, e: 311.13, g: 369.99,
    h: 415.30, i: 466.16, k: 554.37, l: 622.25, n: 739.99,
    o: 830.61, p: 932.33, r: 1108.73, s: 1244.51, u: 1479.98
  };

  // Bậc trên khuông (C4 = 0) để vẽ PDF & Notation
  const NOTE_STEPS = {
    A: -2, a: -2.5, B: -1, b: -1.5,
    C: 0, d: 0.5, D: 1, e: 1.5, E: 2, F: 3, g: 3.5, G: 4,
    H: 5, h: 4.5, I: 6, i: 5.5, J: 7, K: 8, k: 7.5, L: 9, l: 8.5,
    M: 10, N: 11, n: 10.5, O: 12, o: 11.5, P: 13, p: 12.5,
    Q: 14, R: 15, r: 14.5, S: 16, s: 15.5, T: 17, U: 18, u: 17.5
  };

  const SYMBOL_MIDI = {
    A: 57, a: 56, B: 59, b: 58, C: 60,
    D: 62, d: 61, E: 64, e: 63, F: 65,
    G: 67, g: 66, H: 69, h: 68, I: 71, i: 70,
    J: 72, K: 74, k: 73, L: 76, l: 75, M: 77,
    N: 79, n: 78, O: 81, o: 80, P: 83, p: 82,
    Q: 84, R: 86, r: 85, S: 88, s: 87, T: 89, U: 91, u: 90
  };

  const NAME_MAP = {
    A: "A3", B: "B3", C: "C4", D: "D4", E: "E4", F: "F4", G: "G4",
    H: "A4", I: "B4", J: "C5", K: "D5", L: "E5", M: "F5", N: "G5",
    O: "A5", P: "B5", Q: "C6", R: "D6", S: "E6", T: "F6", U: "G6",
    a: "Ab3", b: "Bb3", d: "Db4", e: "Eb4", g: "Gb4",
    h: "Ab4", i: "Bb4", k: "Db5", l: "Eb5", n: "Gb5",
    o: "Ab5", p: "Bb5", r: "Db6", s: "Eb6", u: "Gb6"
  };

  /**
   * Tính tần số (Hz):
   * - modifier "-" : hạ 1 quãng tám (12 nửa cung)
   * - modifier "+" : nâng 1 quãng tám (12 nửa cung)
   * - modifier "#" : nâng 1 nửa cung (dấu thăng tường minh)
   */
  function getFrequency(letter, modifier) {
    const base = BASE_FREQ[letter];
    if (base == null) return null;
    if (modifier === "-") return Number((base / 2).toFixed(2));
    if (modifier === "+") return Number((base * 2).toFixed(2));
    if (modifier === "#") return Number((base * Math.pow(2, 1 / 12)).toFixed(2));
    return base;
  }

  function getMidiNumber(letter, modifier) {
    const base = SYMBOL_MIDI[letter];
    if (base == null) return null;
    if (modifier === "-") return base - 12;
    if (modifier === "+") return base + 12;
    if (modifier === "#") return base + 1;
    return base;
  }

  function parseBeats(t) {
    if (!t) return 1;
    const str = String(t).trim();
    if (str.includes("/")) {
      const p = str.split("/");
      const den = parseFloat(p[1]);
      return den ? (parseFloat(p[0]) / den) : 1;
    }
    return parseFloat(str) || 1;
  }

  function parseHeaders(text) {
    let title = "Untitled", tempo = 100, meter = "4/4";
    String(text || "").split(/\r?\n/).forEach((line) => {
      const s = line.trim();
      if (/^(TITLE|Name|NAME)\s*:/i.test(s)) {
        title = s.split(":").slice(1).join(":").trim() || "Untitled";
      } else if (/^TEMPO\s*:?\s*\d+/i.test(s)) {
        const m = s.match(/TEMPO\s*:?\s*(\d+)/i);
        if (m) tempo = parseInt(m[1], 10) || 100;
      } else if (/^METER\s*:?\s*\d+\s*\/\s*\d+/i.test(s)) {
        const m = s.match(/METER\s*:?\s*(\d+\s*\/\s*\d+)/i);
        if (m) meter = m[1].replace(/\s+/g, "");
      }
    });
    return { title, tempo, meter };
  }

  /* Mở rộng đoạn nhắc lại |: ... :| */
  function expandRepeats(tokens) {
    const out = [];
    let repeatBuf = null;
    for (const tok of tokens) {
      if (tok === "|:") {
        repeatBuf = [];
      } else if (tok === ":|") {
        if (repeatBuf) {
          out.push(...repeatBuf, ...repeatBuf);
          repeatBuf = null;
        }
      } else if (tok === "|" || tok === "||") {
        continue;
      } else {
        if (repeatBuf !== null) repeatBuf.push(tok);
        else out.push(tok);
      }
    }
    if (repeatBuf) out.push(...repeatBuf);
    return out;
  }

  function parseMusic(text, opts) {
    opts = opts || {};
    const headers = parseHeaders(text);
    const beat = 60 / headers.tempo;
    const result = [];
    const lines = String(text || "").split(/\r?\n/);
    const body = [];

    lines.forEach((line) => {
      const t = line.trim();
      if (!t || t.startsWith("#")) return;
      if (/^(TITLE|Name|NAME|TEMPO|METER)\s*:?/i.test(t)) return;
      body.push(t);
    });

    const rawTokens = body.join(" ").split(/\s+/).filter(Boolean);
    const tokens = opts.keepRepeats ? rawTokens.filter(x => x !== "|" && x !== "||") : expandRepeats(rawTokens);

    let pendingChord = null;
    let beatCursor = 0;

    tokens.forEach((token, tokIdx) => {
      if (token === "|" || token === "||" || token === "|:" || token === ":|") return;

      let work = token;
      const cm = work.match(/^\[([^\]]+)\](.*)$/);
      if (cm) {
        pendingChord = cm[1];
        work = cm[2];
        if (!work) return;
      }

      // 1. Chuỗi luyến nhiều nốt (~) hoặc nối trường độ (_)
      if (work.includes("~") || work.includes("_")) {
        const isTie = work.includes("_");
        const groupId = (isTie ? "tie_" : "slur_") + tokIdx;
        const parts = work.split(/[~_]/);
        const parsedNotes = [];

        parts.forEach((sp, i) => {
          const nm = sp.match(/^([A-Ua-u])([#+-]?)(\d+(?:\.\d+)?(?:\/\d+)?)?([.@]*)$/);
          if (!nm) return;
          const letter = nm[1];
          const mod = nm[2] || "";
          const durStr = nm[3] || "1";
          const flags = nm[4] || "";
          let beats = parseBeats(durStr);
          if (flags.includes("@")) beats *= 1.5;

          const freq = getFrequency(letter, mod);
          const midi = getMidiNumber(letter, mod);
          if (!freq) return;

          let step = NOTE_STEPS[letter] != null ? NOTE_STEPS[letter] : 0;
          if (mod === "-") step -= 7;
          if (mod === "+") step += 7;

          parsedNotes.push({
            raw: sp,
            isRest: false,
            frequency: freq,
            midi,
            endFrequency: i > 0 ? "legato" : null,
            duration: beats * beat,
            beats,
            isLegato: true,
            slurId: isTie ? null : groupId,
            tieId: isTie ? groupId : null,
            staccato: flags.includes("."),
            fermata: flags.includes("@"),
            letter,
            modifier: mod,
            step,
            chord: i === 0 ? pendingChord : null
          });
        });

        if (isTie && parsedNotes.length > 0 && !opts.preserveTieParts) {
          // Gộp trường độ nối (_) thành 1 sự kiện âm thanh liền mạch cho Player & MIDI
          const totalBeats = parsedNotes.reduce((s, n) => s + n.beats, 0);
          const first = parsedNotes[0];
          const last = parsedNotes[parsedNotes.length - 1];
          result.push({
            ...first,
            raw: token,
            duration: totalBeats * beat,
            beats: totalBeats,
            staccato: last.staccato,
            fermata: last.fermata,
            startBeat: beatCursor
          });
          beatCursor += totalBeats;
        } else {
          parsedNotes.forEach((pn) => {
            pn.startBeat = beatCursor;
            result.push(pn);
            beatCursor += pn.beats;
          });
        }
        pendingChord = null;
        return;
      }

      // 2. Nghỉ: (1), (1/2), (3.5) — và hỗ trợ legacy R1, -1
      let m = work.match(/^\((\d+(?:\.\d+)?(?:\/\d+)?)\)$/);
      if (m) {
        const beats = parseBeats(m[1]);
        result.push({
          raw: token,
          isRest: true,
          frequency: null,
          midi: null,
          duration: beats * beat,
          beats,
          startBeat: beatCursor,
          chord: pendingChord,
          letter: "(",
          modifier: "",
          step: 0
        });
        beatCursor += beats;
        pendingChord = null;
        return;
      }

      m = work.match(/^(?:R|-)(\d+(?:\.\d+)?(?:\/\d+)?)$/);
      if (m && m[1]) {
        const beats = parseBeats(m[1]);
        result.push({
          raw: token,
          isRest: true,
          frequency: null,
          midi: null,
          duration: beats * beat,
          beats,
          startBeat: beatCursor,
          chord: pendingChord,
          letter: "R",
          modifier: "",
          step: 0
        });
        beatCursor += beats;
        pendingChord = null;
        return;
      }

      // 3. Nốt đơn chuẩn & mở rộng (C1, d1/2, G3.5, C1., C4@, F#1)
      m = work.match(/^([A-Ua-u])([#+-]?)(\d+(?:\.\d+)?(?:\/\d+)?)?([.@]*)$/);
      if (m) {
        const letter = m[1], mod = m[2] || "", dur = m[3] || "1", flags = m[4] || "";
        let beats = parseBeats(dur);
        if (flags.includes("@")) beats *= 1.5;

        const freq = getFrequency(letter, mod);
        const midi = getMidiNumber(letter, mod);
        if (!freq) return;

        let step = NOTE_STEPS[letter];
        if (step == null) step = 0;
        if (mod === "-") step -= 7;
        if (mod === "+") step += 7;

        result.push({
          raw: token,
          isRest: false,
          frequency: freq,
          midi,
          endFrequency: null,
          duration: beats * beat,
          beats,
          isLegato: false,
          staccato: flags.includes("."),
          fermata: flags.includes("@"),
          startBeat: beatCursor,
          chord: pendingChord,
          letter,
          modifier: mod,
          step
        });
        beatCursor += beats;
        pendingChord = null;
      }
    });

    return { notes: result, tempo: headers.tempo, meter: headers.meter, title: headers.title, beat };
  }

  /**
   * Phân rã mọi trường độ lẻ (3.5, 2.5, 1.75...) thành hình nốt chuẩn nhạc lý có nối Tie
   */
  function decomposeToStandardNotes(notes) {
    const STANDARD_UNITS = [
      { val: 4,     dotted: false },
      { val: 3,     dotted: true  },
      { val: 2,     dotted: false },
      { val: 1.5,   dotted: true  },
      { val: 1,     dotted: false },
      { val: 0.75,  dotted: true  },
      { val: 0.5,   dotted: false },
      { val: 0.375, dotted: true  },
      { val: 0.25,  dotted: false }
    ];
    const EPS = 0.005;
    const result = [];

    notes.forEach((n, idx) => {
      let remain = Number(n.beats) || 1;
      const parts = [];
      while (remain > EPS) {
        const found = STANDARD_UNITS.find(u => u.val <= remain + EPS);
        if (!found) break;
        parts.push(found);
        remain -= found.val;
      }

      if (parts.length <= 1) {
        const u = parts[0] || { val: n.beats, dotted: false };
        result.push({ ...n, beats: u.val, isDotted: u.dotted });
      } else {
        const tieGroupId = n.tieId || ("decomp_" + idx);
        parts.forEach((u, pIdx) => {
          result.push({
            ...n,
            beats: u.val,
            isDotted: u.dotted,
            isLegato: true,
            tieId: tieGroupId,
            chord: pIdx === 0 ? n.chord : null
          });
        });
      }
    });

    return result;
  }

  function saveScore(text) {
    try {
      localStorage.setItem(STORAGE_KEY, text);
      LEGACY_KEYS.forEach((k) => localStorage.setItem(k, text));
      localStorage.setItem(STORAGE_KEY + "_updated", new Date().toISOString());
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadScore() {
    try {
      const mainVal = localStorage.getItem(STORAGE_KEY);
      if (mainVal) return mainVal;
      for (const k of LEGACY_KEYS) {
        const v = localStorage.getItem(k);
        if (v) return v;
      }
      return "";
    } catch (e) {
      return "";
    }
  }

  function beatsPerBarFromMeter(meter) {
    const m = String(meter || "4/4").match(/(\d+)\s*\/\s*(\d+)/);
    return m ? parseInt(m[1], 10) || 4 : 4;
  }

  /** Build Type-0 MIDI file (Uint8Array) from parseMusic result */
  function buildMidi(parsed, opts) {
    opts = opts || {};
    const instrument = Number.isFinite(opts.instrument) ? opts.instrument : 0;
    const volume = Number.isFinite(opts.volume) ? Math.max(1, Math.min(127, opts.volume)) : 100;
    const ticksPerBeat = 480;
    const tempo = parsed.tempo || 100;
    const usPerBeat = Math.round(60000000 / tempo);

    function vlq(value) {
      const buffer = [];
      let v = value >>> 0;
      buffer.push(v & 0x7f);
      v >>= 7;
      while (v > 0) {
        buffer.push((v & 0x7f) | 0x80);
        v >>= 7;
      }
      return buffer.reverse();
    }

    function noteNumber(n) {
      if (Number.isFinite(n.midi)) return Math.max(0, Math.min(127, n.midi));
      if (!n.frequency) return 60;
      return Math.max(0, Math.min(127, Math.round(69 + 12 * Math.log2(n.frequency / 440))));
    }

    const track = [];
    // Tempo meta event
    track.push(0x00, 0xff, 0x51, 0x03, (usPerBeat >> 16) & 0xff, (usPerBeat >> 8) & 0xff, usPerBeat & 0xff);
    // Program change (Instrument)
    track.push(0x00, 0xc0, instrument & 0x7f);

    let lastTick = 0;
    let absTick = 0;
    parsed.notes.forEach((n) => {
      const fullTicks = Math.max(1, Math.round((n.beats || 1) * ticksPerBeat));
      if (n.isRest || !n.frequency) {
        absTick += fullTicks;
        return;
      }
      const nn = noteNumber(n);
      const ratio = n.staccato ? 0.52 : (n.isLegato ? 1.0 : 0.94);
      const activeTicks = Math.max(1, Math.round(fullTicks * ratio));

      vlq(absTick - lastTick).forEach((b) => track.push(b));
      track.push(0x90, nn, volume);
      lastTick = absTick;

      vlq(activeTicks).forEach((b) => track.push(b));
      track.push(0x80, nn, 0x40);
      lastTick = absTick + activeTicks;

      absTick += fullTicks;
    });

    vlq(Math.max(0, absTick - lastTick)).forEach((b) => track.push(b));
    track.push(0xff, 0x2f, 0x00);

    const trackLen = track.length;
    const header = [
      0x4d, 0x54, 0x68, 0x64,
      0x00, 0x00, 0x00, 0x06,
      0x00, 0x00,
      0x00, 0x01,
      (ticksPerBeat >> 8) & 0xff, ticksPerBeat & 0xff
    ];
    const trackHeader = [
      0x4d, 0x54, 0x72, 0x6b,
      (trackLen >> 24) & 0xff, (trackLen >> 16) & 0xff, (trackLen >> 8) & 0xff, trackLen & 0xff
    ];
    const bytes = new Uint8Array(header.length + trackHeader.length + trackLen);
    bytes.set(header, 0);
    bytes.set(trackHeader, header.length);
    bytes.set(track, header.length + trackHeader.length);
    return bytes;
  }

  function downloadBlob(filename, blob) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
  }

  const samples = [
    {
        name: "Twinkle Twinkle",
        code: `TITLE: Twinkle Twinkle Little Star
TEMPO: 100
METER: 4/4
[C]C1 C1 G1 G1 | [F]H1 H1 [C]G2 |
[F]F1 F1 [C]E1 E1 | [G]D1 D1 [C]C2 |
[C]G1 G1 [F]F1 F1 | [C]E1 E1 [G]D2 |
[C]G1 G1 [F]F1 F1 | [C]E1 E1 [G]D2 |
[C]C1 C1 G1 G1 | [F]H1 H1 [C]G2 |
[F]F1 F1 [C]E1 E1 | [G]D1 D1 [C]C2`
    },
    {
        name: "Happy Birthday",
        code: `TITLE: Happy Birthday
TEMPO: 100
METER: 3/4
C1/2 C1/2 D1 C1 F1 E2
C1/2 C1/2 D1 C1 G1 F2
C1/2 C1/2 J1 H1 F1 E1 D2
I1/2 I1/2 H1 F1 G1 F2`
    },
    {
        name: "Ode to Joy",
        code: `TITLE: Ode to Joy (Beethoven)
TEMPO: 100
METER: 4/4
E1 E1 F1 G1 G1 F1 E1 D1
C1 C1 D1 E1 E1.5 D1/2 D2
E1 E1 F1 G1 G1 F1 E1 D1
C1 C1 D1 E1 D1.5 C1/2 C2
D1 D1 E1 C1 D1 E1/2 F1/2 E1 C1
D1 E1/2 F1/2 E1 D1 C1 D1 G-1
E1 E1 F1 G1 G1 F1 E1 D1
C1 C1 D1 E1 D1.5 C1/2 C2`
    },
    {
        name: "Mary Had a Little Lamb",
        code: `TITLE: Mary Had a Little Lamb
TEMPO: 110
METER: 4/4
E1 D1 C1 D1 E1 E1 E2
D1 D1 D2 E1 G1 G2
E1 D1 C1 D1 E1 E1 E1 E1
D1 D1 E1 D1 C2`
    },
    {
        name: "Jingle Bells",
        code: `TITLE: Jingle Bells
TEMPO: 120
METER: 4/4
E1 E1 E2 E1 E1 E2
E1 G1 C1 D1 E2
F1 F1 F1 F1 F1 E1 E1 E1/2 E1/2
E1 D1 D1 E1 D2 G2
E1 E1 E2 E1 E1 E2
E1 G1 C1 D1 E2
F1 F1 F1 F1 F1 E1 E1 E1/2 E1/2
G1 G1 F1 D1 C2`
    },
    {
        name: "Silent Night",
        code: `TITLE: Silent Night
TEMPO: 70
METER: 3/4
G1.5 H1/2 H1   G1.5 E1/2 E1
D1.5 H1/2 H1   G1.5 E1/2 E1
J1.5 I1/2 I1   H1.5 G1/2 G1
F1.5 D1/2 D1   C2`
    },
    {
        name: "Amazing Grace",
        code: `TITLE: Amazing Grace
TEMPO: 72
METER: 3/4
C1   E1.5 G1/2   J1.5 H1/2   G1.5 E1/2
C1   E1.5 G1/2   J2
J1   H1.5 G1/2   E1.5 G1/2   J1.5 H1/2   G1.5 E1/2
C1   E1.5 G1/2   C2`
    },
    {
        name: "Scarborough Fair",
        code: `TITLE: Scarborough Fair
TEMPO: 80
METER: 3/4
A1   C1 D1   E1.5 E1/2   D1 C1   A2
A1   C1 D1   E1 D1   C1 A1   G2
A1   C1 D1   E1.5 E1/2   D1 C1   A1 G1
A1   C1 D1   E1 D1   C1 A1   A2`
    },
    {
        name: "When the Saints",
        code: `TITLE: When the Saints Go Marching In
TEMPO: 110
METER: 4/4
C1 E1 F1 G2   C1 E1 F1 G2
C1 E1 F1 G1 E1 C1 E1 D2
E1 E1 D1 C1 C1 E1 G1 G1 F2
E1 F1 G1 E1 C1 D1 C2`
    },
    {
        name: "London Bridge",
        code: `TITLE: London Bridge Is Falling Down
TEMPO: 100
METER: 4/4
G1 H1 G1 F1 E1 F1 G2
D1 E1 F2 E1 F1 G2
G1 H1 G1 F1 E1 F1 G2
D1 G1 E1 C2`
    },
    {
        name: "Row Row Row Your Boat",
        code: `TITLE: Row Row Row Your Boat
TEMPO: 100
METER: 4/4
C1 C1 C1 D1 E2
E1 D1 E1 F1 G2
J1 J1 J1 G1 G1 G1 E1 E1 E1 C1 C1 C1
G1 F1 E1 D1 C2`
    },
    {
        name: "Frere Jacques",
        code: `TITLE: Frère Jacques
TEMPO: 100
METER: 4/4
C1 D1 E1 C1   C1 D1 E1 C1
E1 F1 G2   E1 F1 G2
G1/2 H1/2 G1/2 F1/2 E1 C1
G1/2 H1/2 G1/2 F1/2 E1 C1
C1 G-1 C2   C1 G-1 C2`
    },
    {
        name: "Yankee Doodle",
        code: `TITLE: Yankee Doodle
TEMPO: 120
METER: 4/4
C1 C1 D1 E1   C1 E1 D1 G-1
C1 C1 D1 E1   C2
C1 C1 D1 E1   F1 E1 D1 C1
B-1 G-1 A-1 B-1   C2`
    },
    {
        name: "Aura Lee",
        code: `TITLE: Aura Lee (Love Me Tender)
TEMPO: 80
METER: 4/4
C1 D1 E1 F1   G1 F1 E1 D1
C1 D1 E1 F1   G2
G1 H1 J1 H1   G1 F1 E1 D1
C1 D1 E1 F1   G2`
    },
    {
        name: "Oh Susanna",
        code: `TITLE: Oh Susanna
TEMPO: 120
METER: 4/4
C1 D1 E1 G1   G1 H1 G1 E1   C1 D1 E1 E1   D1 C1 D2
C1 D1 E1 G1   G1 H1 G1 E1   C1 D1 E1 E1   D1 D1 C2`
    },
    {
        name: "Greensleeves",
        code: `TITLE: Greensleeves
TEMPO: 80
METER: 3/4
E1   G1 H1   J1.5 I1/2   H1 G1   E1.5 D1/2
E1   G1 H1   J1 H1   G1 E1   E2
E1   G1 H1   J1.5 I1/2   H1 G1   E1.5 D1/2
E1   G1 H1   J1 H1   G1 E1   E2`
    },
    {
        name: "Brahms Lullaby",
        code: `TITLE: Brahms Lullaby
TEMPO: 70
METER: 3/4
E1.5 F1/2 E1   D1.5 E1/2 D1   C1.5 D1/2 C1   G-2
E1.5 F1/2 E1   D1.5 E1/2 D1   C1.5 D1/2 C1   G-2
G1.5 H1/2 G1   E1.5 G1/2 E1   C1.5 E1/2 C1   G-2
G1.5 H1/2 G1   E1.5 G1/2 E1   C1.5 E1/2 C1   G-2`
    },
    {
        name: "Minuet in G",
        code: `TITLE: Minuet in G (Bach)
TEMPO: 100
METER: 3/4
D1 G1 H1   A1 G1 g1   G1 D1 D1
D1 G1 H1   A1 G1 g1   G2
H1 A1 G1   g1 E1 D1   E1 g1 G1
A1 D1 D1   D1 G1 g1   G2`
    },
    {
        name: "Canon in D",
        code: `TITLE: Canon in D (Pachelbel) - simplified
TEMPO: 70
METER: 4/4
D1 A1 B1 g1   G1 D1 G1 A1
D1 A1 B1 g1   G1 D1 G1 A1
g1 E1 D1 d1   B-1 A1 B1 d1
D1 A1 B1 g1   G1 D1 G1 A1`
    },
    {
        name: "Fur Elise",
        code: `TITLE: Für Elise (Beethoven) - opening
TEMPO: 100
METER: 3/8
E1 e1 E1 e1 E1 B-1 D1 C1
A1.5   C1 E1 H1
G1.5   E1 G1 I1
H2`
    },
    {
        name: "Hedwig Theme",
        code: `TITLE: Hedwig's Theme (Harry Potter) - simplified
TEMPO: 80
METER: 3/4
I1   E1 G1   J1.5 I1/2   G1 E1   I2
I1   E1 G1   J1.5 I1/2   G1 E1   B2
B1   H1 I1   J1.5 I1/2   G1 E1   I2`
    },
    {
        name: "Super Mario",
        code: `TITLE: Super Mario Bros Theme - simplified
TEMPO: 140
METER: 4/4
E1. E1. (1/2) E1. (1/2) C1. E1   G2   G-2
C1 (1/2) G-1 (1/2) E-1   (1/2) H-1 I-1 J1 H1 G1
E1 C1 D1 I-1   G1`
    },
    {
        name: "Scale Practice",
        code: `TITLE: C Major Scale Practice
TEMPO: 90
METER: 4/4
C1 D1 E1 F1 G1 H1 I1 J2
J1 I1 H1 G1 F1 E1 D1 C2
C1 E1 G1 J1   J1 G1 E1 C2
C-1 E-1 G-1 C1   C1 G-1 E-1 C-2`
    },
    {
        name: "La Paloma",
        code: `TITLE: La Paloma
TEMPO: 104
METER: 4/4
G1 G1 E1/2 F1/2 G1 H1 I1 J2
H1 I1 G1 F1 E2
G1 G1 E1/2 F1/2 G1 H1 I1 J2
H1 I1 G1 F1 E2`
    },
    {
        name: "Legato Demo",
        code: `TITLE: Legato (luyến nhiều nốt & trường độ 3.5) Demo
TEMPO: 75
METER: 4/4
# Luyến nhiều nốt liền mạch
[C]C1~E1~G1~J1 | [F]H1~G1~F1~E1 |
# Luyến qua quãng tám & trường độ 3.5
[G]C-1~C1 C1~C+1 | [C]C3.5@ (1/2)`
    }
  ];

  global.Vietprolang = {
    STORAGE_KEY,
    BASE_FREQ,
    NOTE_STEPS,
    SYMBOL_MIDI,
    NAME_MAP,
    getFrequency,
    getMidiNumber,
    parseBeats,
    parseHeaders,
    parseMusic,
    decomposeToStandardNotes,
    saveScore,
    loadScore,
    beatsPerBarFromMeter,
    buildMidi,
    downloadBlob,
    samples
  };
})(typeof window !== "undefined" ? window : globalThis);