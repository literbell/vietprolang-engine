# 🎹 VietProLang Music Engine (`vietlangpro_core.js`)

**Open-source Text-based Keyboard Music Notation & Web Audio Synthesizer.**  
**Hệ thống ký âm bằng bàn phím máy tính & Bộ phát nhạc Web Audio mã nguồn mở.**

🇬🇧 **English Documentation** | 🇻🇳 **[Tài liệu Tiếng Việt](#-tài-liệu-tiếng-việt)**  
🌐 **Full Online Studio (Accompaniment Styles, Karaoke Video, MP3/PDF Export):** [vietlangpro.com](https://vietlangpro.com)

---

## 🇬🇧 English Documentation

### Overview
**VietProLang** enables musicians, teachers, and creators to compose melodies, chords, and rhythms as fast as typing plain text—no traditional staff-reading or complex mouse clicking required. It is ideal for rapid melody sketching and exporting standard `.mid` (MIDI) files for AI music generators (such as Suno or Udio) and notation software (MuseScore).

### Quick Start
1. Clone or download this repository, or open the live Playground on GitHub Pages (`index.html`).
2. Type your text notation into the editor and click **▶ Play** or **⬇ Download MIDI (.mid)**.

#### Embed into Your Own Web Project
```html
<script src="vietlangpro_core.js"></script>
<script>
  const score = `
    TITLE: NangXuan
    TEMPO: 78
    METER: 4/4
    (3.5) G1/2 L1/2 G1/2 L1.5 G1/2 G1/2 L1/2 M1 K3 (1)
  `;

  // Parse text notation into structured note events (Hz, MIDI, beats)
## License / Bản quyền
This project is licensed under a **Non-Commercial / All Rights Reserved** license — free for personal and educational use only. Commercial use or redistribution requires written permission from **Quach Van Chuong** ([vietlangpro.com](https://vietlangpro.com)). See the [LICENSE](LICENSE) file for full details.

  const parsed = Vietprolang.parseMusic(score);

  // Export directly to a standard Type-0 MIDI file (.mid)
  const midiBytes = Vietprolang.buildMidi(parsed);
  Vietprolang.downloadBlob("NangXuan.mid", new Blob([midiBytes], { type: "audio/midi" }));
</script>
