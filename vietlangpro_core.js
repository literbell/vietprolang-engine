/**
 * VietProLang Core Engine (Community / Lite Edition)
 * Copyright (c) 2026 Quach Van Chuong (https://vietlangpro.com)
 * License: Non-Commercial / All Rights Reserved (see LICENSE file)
 *
 * Full Studio (Bolero, Ballad, Bossa Nova arranger, Mixing, MP3/WAV export):
 * https://vietlangpro.com
 */

(function (global) {
  'use strict';

  // Bảng ánh xạ ký tự A–U sang nốt nhạc chuẩn (quãng 3 đến quãng 5)
  const KEY_TO_MIDI = {
    // Quãng thấp (C3 - B3)
    'A': 48, 'B': 50, 'C': 52, 'D': 53, 'E': 55, 'F': 57, 'G': 59,
    // Quãng giữa (C4 - B4) — mặc định dễ hát/dễ nghe
    'H': 60, 'I': 62, 'J': 64, 'K': 65, 'L': 67, 'M': 69, 'N': 71,
    // Quãng cao (C5 - B5)
    'O': 72, 'P': 74, 'Q': 76, 'R': 77, 'S': 79, 'T': 81, 'U': 83
  };

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  /**
   * Chuyển số MIDI sang tần số (Hz)
   */
  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  /**
   * Chuyển số MIDI sang tên nốt (ví dụ: 60 -> "C4")
   */
  function midiToName(midi) {
    const note = NOTE_NAMES[midi % 12];
    const octave = Math.floor(midi / 12) - 1;
    return `${note}${octave}`;
  }

  /**
   * Phân tích chuỗi ký âm VietProLang đơn giản thành danh sách sự kiện nốt
   * Ví dụ cú pháp: "H I J K | L- L-" hoặc "H# Jb O2 ."
   * - A–U: cao độ nốt
   * - # / b: thăng / giáng nửa cung
   * - - hoặc số (2, 3, 4): kéo dài trường độ
   * - . hoặc R: dấu lặng (nghỉ 1 phách)
   */
  function parse(input, options = {}) {
    const bpm = Number(options.bpm) || 100;
    const beatSec = 60 / bpm;
    const tokens = String(input || '')
      .replace(/\|/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);

    const events = [];
    let currentTime = 0;

    for (const raw of tokens) {
      // Dấu lặng
      if (raw === '.' || raw.toUpperCase() === 'R') {
        events.push({
          type: 'rest',
          token: raw,
          time: currentTime,
          duration: beatSec
        });
        currentTime += beatSec;
        continue;
      }

      // Khớp nốt nhạc A–U, tùy chọn #/b, và ký hiệu kéo dài (- hoặc số)
      const match = raw.match(/^([A-Ua-u])([#b]?)(-|\d*)$/);
      if (!match) continue;

      const letter = match[1].toUpperCase();
      const accidental = match[2];
      const lenSpec = match[3];

      let midi = KEY_TO_MIDI[letter];
      if (midi === undefined) continue;

      if (accidental === '#') midi += 1;
      if (accidental === 'b') midi -= 1;

      let beats = 1;
      if (lenSpec === '-') beats = 2;
      else if (/^\d+$/.test(lenSpec) && Number(lenSpec) > 0) {
        beats = Number(lenSpec);
      }

      const duration = beats * beatSec;
      events.push({
        type: 'note',
        token: raw,
        midi,
        name: midiToName(midi),
        freq: midiToFreq(midi),
        time: currentTime,
        duration
      });

      currentTime += duration;
    }

    return {
      bpm,
      totalDuration: currentTime,
      events
    };
  }

  /**
   * Trình phát âm thanh cơ bản qua Web Audio API (chỉ melody đơn âm)
   */
  class BasicPlayer {
    constructor() {
      this.ctx = null;
      this.timers = [];
      this.activeNodes = [];
    }

    _ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    stop() {
      this.timers.forEach(id => clearTimeout(id));
      this.timers = [];

      this.activeNodes.forEach(node => {
        try { node.stop(); } catch (_) {}
      });
      this.activeNodes = [];
    }

    play(input, options = {}) {
      this.stop();
      this._ensureContext();

      const parsed = parse(input, options);
      const onNote = typeof options.onNote === 'function' ? options.onNote : null;
      const onEnd = typeof options.onEnd === 'function' ? options.onEnd : null;
      const now = this.ctx.currentTime + 0.05;

      for (const ev of parsed.events) {
        if (ev.type === 'note') {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();

          // Âm sắc tam giác dịu nhẹ (phiên bản cơ bản trên GitHub)
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(ev.freq, now + ev.time);

          const start = now + ev.time;
          const end = start + ev.duration * 0.92;

          gain.gain.setValueAtTime(0.001, start);
          gain.gain.linearRampToValueAtTime(0.28, start + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, end);

          osc.connect(gain);
          gain.connect(this.ctx.destination);

          osc.start(start);
          osc.stop(end + 0.02);
          this.activeNodes.push(osc);
        }

        if (onNote) {
          const tId = setTimeout(() => onNote(ev), ev.time * 1000);
          this.timers.push(tId);
        }
      }

      if (onEnd) {
        const endId = setTimeout(() => onEnd(), parsed.totalDuration * 1000 + 80);
        this.timers.push(endId);
      }

      return parsed;
    }
  }

  /**
   * Trả về danh sách nốt đơn giản để dễ dàng xuất sang thư viện MIDI bên ngoài
   */
  function toNoteList(input, options = {}) {
    return parse(input, options).events.filter(e => e.type === 'note');
  }

  // Xuất API công khai
  const VietProLang = {
    version: '1.0.0-lite',
    homepage: 'https://vietlangpro.com',
    KEY_TO_MIDI,
    midiToFreq,
    midiToName,
    parse,
    toNoteList,
    Player: BasicPlayer
  };

  global.VietProLang = VietProLang;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = VietProLang;
  }
})(typeof window !== 'undefined' ? window : this);
