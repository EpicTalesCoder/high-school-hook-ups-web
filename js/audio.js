// Web Audio engine matching f.java:6892-7066 / GameAudio.cpp (17 tracks from /5)
// plus optional custom tracks outside the original 0..16 range.
// Uses fetch() + AudioContext.decodeAudioData() to avoid <audio> Range/403 issues.

import { versionedAssetUrl } from "./asset_url.js?v=__BUILD_VERSION__";

export const AUDIO_TRACK_COUNT = 17;

export const TRACK_FORMATS = Object.freeze({
  0: ["mp3", "wav"],
  2: ["mp3", "wav"],
  3: ["mp3", "wav"],
  4: ["mp3", "wav"],
  8: ["mp3", "wav"],
  1: ["mp3", "wav"],
  14: ["mp3", "wav"],
  15: ["mp3", "wav"],
  16: ["mp3", "wav"],
});
export const UPGRADED_MP3_GAIN = 0.42;

// Exact priority table E[0..16][1] from f.java:169-171 (lower number = higher priority).
export const TRACK_PRIORITY = new Int8Array([
  1, 0, 1, 1, 1, 1, 1, 1, 0, // 0..8: BGM (MIDI -> WAV)
  4, 7, 4, 4, 4,             // 9..13: SFX (original 8 kHz WAV)
  4, 0, 2,                   // 14..16: jingles (MIDI -> WAV)
]);

export const CUSTOM_BGM_CHINESE_CLASSROOM = 17;

// Custom tracks live under assets/custom/ so the 17 original /5 tracks stay intact.
// Gain 0.4 (-8 dB) aligns the MP3 (-16.2 dBFS RMS) with original indoor BGM (track_02: -23.3 dBFS).
export const CUSTOM_TRACKS = Object.freeze({
  [CUSTOM_BGM_CHINESE_CLASSROOM]: Object.freeze({
    url: "assets/custom/chinese-classroom-bgm.mp3",
    priority: 1,
    bgm: true,
    gain: 0.4,
  }),
});

const BGM_COOLDOWN_MS = 3000;

export class GameAudio {
  constructor(basePath = "assets/audio") {
    this.basePath = basePath;
    this.ctx = null;
    this.masterGain = null;
    this.buffers = new Array(AUDIO_TRACK_COUNT).fill(null);
    this.pending = new Array(AUDIO_TRACK_COUNT).fill(null);
    this.loadedUrls = new Array(AUDIO_TRACK_COUNT).fill(null);
    this.loadedGains = new Float32Array(AUDIO_TRACK_COUNT).fill(1);
    this.customBuffers = new Map();
    this.customPending = new Map();
    this.bgmSource = null;
    this.bgmGainNode = null;
    this.bgmTrack = -1;
    this.bgmPriority = 99;
    this.bgmLoop = false;
    this._bgmReqSeq = 0;
    this._bgmPendingTrack = -1;
    this.lastPlayMs = 0;
    this.everPlayed = false;
    this.enabled = true;
    this.volume = 0.7;
    this.activeSfx = new Set();
  }

  getTrackCandidates(trackId) {
    const id = trackId | 0;
    if (id < 0 || id >= AUDIO_TRACK_COUNT) return [];
    const formats = TRACK_FORMATS[id] || ["wav"];
    return formats.map((format) => `${this.basePath}/track_${String(id).padStart(2, "0")}.${format}`);
  }

  getLoadedUrl(trackId) {
    const id = trackId | 0;
    return id >= 0 && id < AUDIO_TRACK_COUNT ? this.loadedUrls[id] : null;
  }

  _getTrackSpec(trackId) {
    const id = trackId | 0;
    if (id >= 0 && id < AUDIO_TRACK_COUNT) {
      return {
        id,
        custom: false,
        url: `${this.basePath}/track_${String(id).padStart(2, "0")}.wav`,
        priority: TRACK_PRIORITY[id],
        bgm: id <= 8,
        gain: 1,
      };
    }
    const c = CUSTOM_TRACKS[id];
    if (c) {
      return {
        id,
        custom: true,
        url: c.url,
        priority: c.priority ?? 1,
        bgm: c.bgm !== false,
        gain: typeof c.gain === "number" ? c.gain : 1,
      };
    }
    return null;
  }

  getTrackBuffer(trackId) {
    const id = trackId | 0;
    if (id >= 0 && id < AUDIO_TRACK_COUNT) return this.buffers[id];
    return this.customBuffers.get(id) || null;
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
    const spec = this._getTrackSpec(trackId);
    if (!spec) return null;
    const cached = spec.custom ? this.customBuffers.get(spec.id) : this.buffers[spec.id];
    if (cached) return cached;
    const inflight = spec.custom ? this.customPending.get(spec.id) : this.pending[spec.id];
    if (inflight) return inflight;
    const ctx = this._ensureCtx();
    if (!ctx) return null;

    const task = (async () => {
      try {
        const candidates = spec.custom ? [spec.url] : this.getTrackCandidates(spec.id);
        for (const url of candidates) {
          try {
            const resp = await fetch(versionedAssetUrl(url));
            if (!resp.ok) continue;
            const decoded = await ctx.decodeAudioData(await resp.arrayBuffer());
            if (spec.custom) {
              this.customBuffers.set(spec.id, decoded);
            } else {
              this.buffers[spec.id] = decoded;
              this.loadedUrls[spec.id] = url;
              this.loadedGains[spec.id] = url.endsWith(".mp3") ? UPGRADED_MP3_GAIN : 1;
            }
            return decoded;
          } catch {
            // A missing, corrupt, or unsupported format falls through to the next candidate.
          }
        }
        return null;
      } finally {
        if (spec.custom) this.customPending.delete(spec.id);
        else this.pending[spec.id] = null;
      }
    })();
    if (spec.custom) this.customPending.set(spec.id, task);
    else this.pending[spec.id] = task;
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
    this._bgmReqSeq++;
    this._bgmPendingTrack = -1;
    if (this.bgmSource) {
      try { this.bgmSource.stop(); } catch {}
      try { this.bgmSource.disconnect(); } catch {}
      this.bgmSource = null;
    }
    if (this.bgmGainNode) {
      try {
        this.bgmGainNode.disconnect();
      } catch {}
      this.bgmGainNode = null;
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
    const spec = this._getTrackSpec(trackId);
    if (!this.enabled || !spec) return false;
    const id = spec.id;
    const ctx = this._ensureCtx();
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const pri = spec.priority;
    const now = performance.now();
    const isBgmSlot = spec.bgm || loop;

    if (isBgmSlot) {
      if (this.bgmTrack === id && (this.bgmSource || this._bgmPendingTrack === id)) {
        return true;
      }
      if (this.bgmSource && pri > this.bgmPriority) {
        return false;
      }
      if (this.everPlayed && spec.bgm && this.bgmTrack === id && now - this.lastPlayMs < BGM_COOLDOWN_MS) {
        return false;
      }
      this.stopBgm();
      const reqSeq = ++this._bgmReqSeq;
      this.bgmTrack = id;
      this.bgmPriority = pri;
      this.bgmLoop = !!loop;
      this._bgmPendingTrack = id;
      this.lastPlayMs = now;
      this.everPlayed = true;

      this._loadBuffer(id).then((buf) => {
        if (reqSeq !== this._bgmReqSeq || !buf || !this.enabled || this.bgmTrack !== id) {
          if (reqSeq === this._bgmReqSeq) {
            this._bgmPendingTrack = -1;
            if (this.bgmTrack === id && !this.bgmSource) {
              this.bgmTrack = -1;
              this.bgmPriority = 99;
              this.bgmLoop = false;
            }
          }
          return;
        }
        this._bgmPendingTrack = -1;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = !!loop;
        let gainNode = null;
        const gain = spec.custom ? spec.gain : this.loadedGains[id];
        if (gain !== 1) {
          gainNode = ctx.createGain();
          gainNode.gain.value = gain;
          src.connect(gainNode);
          gainNode.connect(this.masterGain);
        } else {
          src.connect(this.masterGain);
        }
        src.onended = () => {
          try { src.disconnect(); } catch {}
          if (gainNode) {
            try { gainNode.disconnect(); } catch {}
          }
          if (this.bgmSource === src) {
            this.bgmSource = null;
            if (this.bgmGainNode === gainNode) this.bgmGainNode = null;
            if (!loop) {
              this.bgmTrack = -1;
              this.bgmPriority = 99;
              this.bgmLoop = false;
            }
          }
        };
        this.bgmSource = src;
        this.bgmGainNode = gainNode;
        try {
          src.start(0);
        } catch {}
      });
      return true;
    }

    // One-shot SFX / jingle (9..16 or custom non-BGM)
    this._loadBuffer(id).then((buf) => {
      if (!buf || !this.enabled) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = false;
      let gainNode = null;
      if (spec.gain !== 1) {
        gainNode = ctx.createGain();
        gainNode.gain.value = spec.gain;
        src.connect(gainNode);
        gainNode.connect(this.masterGain);
      } else {
        src.connect(this.masterGain);
      }
      this.activeSfx.add(src);
      src.onended = () => {
        this.activeSfx.delete(src);
        try { src.disconnect(); } catch {}
        if (gainNode) {
          try { gainNode.disconnect(); } catch {}
        }
      };
      try {
        src.start(0);
      } catch {}
    });
    return true;
  }
}

export default GameAudio;
