// Web Audio engine matching f.java:6892-7066 / GameAudio.cpp (17 tracks from /5).
// Uses fetch() + AudioContext.decodeAudioData() to avoid <audio> Range/403 issues.

export const AUDIO_TRACK_COUNT = 17;

// Exact priority table E[0..16][1] from f.java:169-171 (lower number = higher priority).
export const TRACK_PRIORITY = new Int8Array([
  1, 0, 1, 1, 1, 1, 1, 1, 0, // 0..8: BGM (MIDI -> WAV)
  4, 7, 4, 4, 4,             // 9..13: SFX (original 8 kHz WAV)
  4, 0, 2,                   // 14..16: jingles (MIDI -> WAV)
]);

const BGM_COOLDOWN_MS = 3000;

export class GameAudio {
  constructor(basePath = "assets/audio") {
    this.basePath = basePath;
    this.ctx = null;
    this.masterGain = null;
    this.buffers = new Array(AUDIO_TRACK_COUNT).fill(null);
    this.pending = new Array(AUDIO_TRACK_COUNT).fill(null);
    this.bgmSource = null;
    this.bgmTrack = -1;
    this.bgmPriority = 99;
    this.bgmLoop = false;
    this.lastPlayMs = 0;
    this.everPlayed = false;
    this.enabled = true;
    this.volume = 0.7;
    this.activeSfx = new Set();
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.enabled ? this.volume : 0;
      this.masterGain.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  unlock() {
    const ctx = this._ensureCtx();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return true;
  }

  async _loadBuffer(trackId) {
    if (trackId < 0 || trackId >= AUDIO_TRACK_COUNT) return null;
    if (this.buffers[trackId]) return this.buffers[trackId];
    if (this.pending[trackId]) return this.pending[trackId];
    const ctx = this._ensureCtx();
    if (!ctx) return null;

    const url = `${this.basePath}/track_${String(trackId).padStart(2, "0")}.wav`;
    const task = (async () => {
      try {
        const resp = await fetch(url);
        if (!resp.ok) return null;
        const arr = await resp.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        this.buffers[trackId] = decoded;
        return decoded;
      } catch {
        return null;
      } finally {
        this.pending[trackId] = null;
      }
    })();
    this.pending[trackId] = task;
    return task;
  }

  isEnabled() {
    return this.enabled;
  }

  setEnabled(on) {
    this.enabled = !!on;
    if (this.masterGain) {
      this.masterGain.gain.value = this.enabled ? this.volume : 0;
    }
    if (!this.enabled) {
      this.stopAll();
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.enabled) {
      this.masterGain.gain.value = this.volume;
    }
  }

  stopBgm() {
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch {}
      this.bgmSource = null;
    }
    this.bgmTrack = -1;
    this.bgmPriority = 99;
    this.bgmLoop = false;
  }

  stopAll() {
    this.stopBgm();
    for (const s of this.activeSfx) {
      try {
        s.stop();
        s.disconnect();
      } catch {}
    }
    this.activeSfx.clear();
  }

  // Matches f.java:6892-7066: loop=true -> looping BGM, loop=false -> one-shot SFX/jingle.
  play(trackId, loop = false) {
    const id = trackId | 0;
    if (!this.enabled || id < 0 || id >= AUDIO_TRACK_COUNT) return false;
    const ctx = this._ensureCtx();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const pri = TRACK_PRIORITY[id];
    const now = performance.now();
    const isBgmSlot = id <= 8 || loop;

    if (isBgmSlot) {
      if (this.bgmTrack === id && this.bgmSource) {
        return true;
      }
      if (this.bgmSource && pri > this.bgmPriority) {
        return false;
      }
      if (this.everPlayed && id <= 8 && this.bgmTrack === id && now - this.lastPlayMs < BGM_COOLDOWN_MS) {
        return false;
      }
      this.stopBgm();
      this.bgmTrack = id;
      this.bgmPriority = pri;
      this.bgmLoop = !!loop;
      this.lastPlayMs = now;
      this.everPlayed = true;

      this._loadBuffer(id).then((buf) => {
        if (!buf || !this.enabled || this.bgmTrack !== id) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = !!loop;
        src.connect(this.masterGain);
        src.onended = () => {
          if (this.bgmSource === src) {
            this.bgmSource = null;
            if (!loop) {
              this.bgmTrack = -1;
              this.bgmPriority = 99;
            }
          }
        };
        this.bgmSource = src;
        try {
          src.start(0);
        } catch {}
      });
      return true;
    }

    // One-shot SFX / jingle (9..16)
    this._loadBuffer(id).then((buf) => {
      if (!buf || !this.enabled) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = false;
      src.connect(this.masterGain);
      this.activeSfx.add(src);
      src.onended = () => {
        this.activeSfx.delete(src);
        try { src.disconnect(); } catch {}
      };
      try {
        src.start(0);
      } catch {}
    });
    return true;
  }
}

export default GameAudio;
