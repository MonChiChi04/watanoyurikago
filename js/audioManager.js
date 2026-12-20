/* ===== 綿の揺籠 共通BGM管理モジュール ===== */
(function (window, document) {
  'use strict';

  // ▼ BGM設定（音量・フェード時間・曲パスを1か所で管理）
  const AUDIO_CONFIG = {
    defaultVolume: 0.5, // 初期音量（0.0〜1.0）
    fadeDuration: 1000, // フェードイン／アウト／クロスフェード時間（ms）
    tracks: {
      top: 'bgm/top.mp3',
      quiz: 'bgm/quiz.mp3',
      birth: 'bgm/birth.mp3'
    },
    storageKeys: {
      muted: 'wata_bgm_muted',
      unlocked: 'wata_bgm_unlocked',
      state: 'wata_bgm_state'
    },
    // 遷移先のファイル名からトラック名を解決
    pageTrackMap: {
      'index.html': 'top',
      'quiz.html': 'quiz',
      'result.html': 'birth'
    }
  };

  function getTrackFromHref(href) {
    if (!href) return null;
    try {
      const url = new URL(href, location.href);
      const name = url.pathname.split('/').pop() || 'index.html';
      return AUDIO_CONFIG.pageTrackMap[name] || null;
    } catch (e) {
      const clean = String(href).split('?')[0].split('#')[0];
      const name = clean.split('/').pop() || 'index.html';
      return AUDIO_CONFIG.pageTrackMap[name] || null;
    }
  }

  function safeGetStorage(storage, key) {
    try {
      return storage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function safeSetStorage(storage, key, value) {
    try {
      storage.setItem(key, value);
    } catch (e) {
      // storage制限環境では無視
    }
  }

  // SVGアイコン（スピーカーON / OFF）
  const ICON_ON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
  const ICON_OFF = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';

  const AudioManager = {
    config: AUDIO_CONFIG,
    _initialized: false,
    _useWebAudio: false,
    _ctx: null,
    _audios: {},     // trackName -> HTMLAudioElement
    _gains: {},      // trackName -> GainNode（Web Audio使用時）
    _volumes: {},    // trackName -> 現在の論理音量(0..1)
    _fadeRafs: {},   // trackName -> requestAnimationFrame ID
    _currentTrack: null,
    _intendedTrack: null,
    _muted: false,
    _unlocked: false,
    _pausedByVisibility: false,
    _toggleBtn: null,
    _boundFirstGesture: null,

    /**
     * 初期化（各ページ読み込み時に1回呼ぶ）
     * @param {string} initialTrack 'top' | 'quiz' | 'birth'
     */
    init: function (initialTrack) {
      if (this._initialized) return;
      this._initialized = true;
      this._intendedTrack = initialTrack || null;

      // ミュート状態の復元（localStorage優先、なければsessionStorage）
      const savedMuted = safeGetStorage(localStorage, AUDIO_CONFIG.storageKeys.muted)
        ?? safeGetStorage(sessionStorage, AUDIO_CONFIG.storageKeys.muted);
      this._muted = savedMuted === '1';

      // 一度でもユーザー操作で解放済みか
      this._unlocked = safeGetStorage(sessionStorage, AUDIO_CONFIG.storageKeys.unlocked) === '1';

      // 全トラックをプリロードして切り替え遅延を減らす
      this.preload();

      // ミュートボタン生成
      this._mountToggleButton();

      // タブ非アクティブ時の一時停止・復帰
      document.addEventListener('visibilitychange', () => this._handleVisibilityChange());

      // ページ離脱時・bfcache復帰時の処理
      window.addEventListener('pagehide', () => this.saveState());
      window.addEventListener('beforeunload', () => this.saveState());
      window.addEventListener('pageshow', (e) => {
        if (e.persisted) {
          this._handlePageRestore();
        }
      });

      // 前ページから引き継いだ再生状態を確認
      const restored = this._restoreState(initialTrack);

      // 初回ページ読み込み時に自動再生を試行（ブロック時はエラーを出さず初回操作で再開）
      if (initialTrack && AUDIO_CONFIG.tracks[initialTrack]) {
        const startTime = restored ? restored.currentTime : 0;
        const fadeIn = restored ? 300 : AUDIO_CONFIG.fadeDuration;
        if (!this._muted) {
          this.play(initialTrack, {
            startTime: startTime,
            fadeIn: fadeIn,
            silentIfBlocked: true
          });
        } else {
          this._currentTrack = initialTrack;
          this._applyTrackTime(initialTrack, startTime);
        }
      }

      // ユーザー操作がまだなら、最初のクリック／タップで自動再生制限を解除
      this._bindFirstGesture();
    },

    /**
     * 音声ファイルをプリロード
     * @param {string} [trackName] 省略時は全トラック
     */
    preload: function (trackName) {
      const names = trackName ? [trackName] : Object.keys(AUDIO_CONFIG.tracks);
      names.forEach((name) => {
        if (!AUDIO_CONFIG.tracks[name] || this._audios[name]) return;
        const audio = new Audio();
        audio.src = AUDIO_CONFIG.tracks[name];
        audio.loop = true;
        audio.preload = 'auto';
        audio.playsInline = true;
        audio.volume = 0;
        this._audios[name] = audio;
        this._volumes[name] = 0;
        try {
          audio.load();
        } catch (e) {
          // ロード例外は無視
        }
      });
    },

    /**
     * AudioContextの初期化・接続（Web Audio APIが利用可能な場合）
     */
    _ensureWebAudio: function () {
      if (this._ctx) return true;
      // file:// ではWeb Audio APIのMediaElementSourceがCORSで無音になることがあるためフォールバック
      if (location.protocol === 'file:') return false;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      try {
        this._ctx = new AudioCtx();
        this._useWebAudio = true;
        return true;
      } catch (e) {
        this._useWebAudio = false;
        return false;
      }
    },

    _ensureGainNode: function (trackName) {
      if (!this._useWebAudio || !this._ctx) return null;
      if (this._gains[trackName]) return this._gains[trackName];
      const audio = this._audios[trackName];
      if (!audio) return null;
      try {
        const source = this._ctx.createMediaElementSource(audio);
        const gain = this._ctx.createGain();
        gain.gain.value = 0;
        source.connect(gain);
        gain.connect(this._ctx.destination);
        audio.volume = 1; // 実際の音量制御はGainNodeで行う
        this._gains[trackName] = gain;
        return gain;
      } catch (e) {
        // 既に接続済みや非対応環境ではvolume制御へフォールバック
        return null;
      }
    },

    /**
     * ユーザー操作をきっかけにAudioContext / 再生を解放
     */
    unlock: function () {
      this._unlocked = true;
      safeSetStorage(sessionStorage, AUDIO_CONFIG.storageKeys.unlocked, '1');

      if (this._ensureWebAudio() && this._ctx && this._ctx.state === 'suspended') {
        this._ctx.resume().catch(() => {});
      }

      if (this._boundFirstGesture) {
        document.removeEventListener('pointerdown', this._boundFirstGesture);
        document.removeEventListener('keydown', this._boundFirstGesture);
        this._boundFirstGesture = null;
      }

      // ミュートでなく、意図したトラックがまだ鳴っていなければ再生開始
      const target = this._currentTrack || this._intendedTrack;
      if (!this._muted && target && AUDIO_CONFIG.tracks[target]) {
        const audio = this._audios[target];
        if (audio && audio.paused && !document.hidden) {
          this.play(target, { fadeIn: 600, silentIfBlocked: true });
        }
      }
    },

    _bindFirstGesture: function () {
      if (this._boundFirstGesture) return;
      this._boundFirstGesture = (e) => {
        // ミュートボタン自身のクリックはtoggleMute側で処理する
        if (this._toggleBtn && e.target && this._toggleBtn.contains(e.target)) return;
        this.unlock();
      };
      document.addEventListener('pointerdown', this._boundFirstGesture, { passive: true });
      document.addEventListener('keydown', this._boundFirstGesture, { passive: true });
    },

    /**
     * 指定トラックをループ再生
     * @param {string} trackName
     * @param {object} [options] { fadeIn?: number, startTime?: number, silentIfBlocked?: boolean }
     */
    play: function (trackName, options) {
      if (!trackName || !AUDIO_CONFIG.tracks[trackName]) return;
      const opts = options || {};
      const fadeIn = typeof opts.fadeIn === 'number' ? opts.fadeIn : AUDIO_CONFIG.fadeDuration;
      const hasStartTime = typeof opts.startTime === 'number' && opts.startTime > 0;

      this.preload(trackName);
      const audio = this._audios[trackName];
      if (!audio) return;

      this._intendedTrack = trackName;

      // 他に再生中のトラックがあれば止めて二重再生を防ぐ
      Object.keys(this._audios).forEach((name) => {
        if (name !== trackName) {
          const other = this._audios[name];
          if (other && !other.paused) {
            this._cancelFade(name);
            this._setVolume(name, 0);
            other.pause();
          }
        }
      });

      // 既に同じトラックが再生中なら二重再生せず音量だけ整える
      if (this._currentTrack === trackName && !audio.paused) {
        if (!this._muted) {
          this._fadeTo(trackName, AUDIO_CONFIG.defaultVolume, fadeIn);
        }
        return;
      }

      this._currentTrack = trackName;

      if (hasStartTime) {
        this._applyTrackTime(trackName, opts.startTime);
      }

      this._ensureWebAudio();
      if (this._ctx && this._ctx.state === 'suspended' && this._unlocked) {
        this._ctx.resume().catch(() => {});
      }
      this._ensureGainNode(trackName);

      const targetVol = this._muted ? 0 : AUDIO_CONFIG.defaultVolume;
      this._setVolume(trackName, 0);

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(() => {
          this._unlocked = true;
          safeSetStorage(sessionStorage, AUDIO_CONFIG.storageKeys.unlocked, '1');
          if (!this._muted) {
            this._fadeTo(trackName, targetVol, fadeIn);
          }
        }).catch(() => {
          // 自動再生制限による拒否はエラーを出さず次のユーザー操作を待つ
          if (!opts.silentIfBlocked) {
            this._bindFirstGesture();
          }
        });
      } else {
        if (!this._muted) {
          this._fadeTo(trackName, targetVol, fadeIn);
        }
      }
    },

    /**
     * 現在のトラックをフェードアウトしつつ、次のトラックへフェードイン切り替え
     * @param {string} trackName 切り替え先トラック名
     * @param {number} [duration] フェード時間（ms）
     */
    crossfadeTo: function (trackName, duration) {
      if (!trackName || !AUDIO_CONFIG.tracks[trackName]) return;
      const ms = typeof duration === 'number' ? duration : AUDIO_CONFIG.fadeDuration;
      const prevTrack = this._currentTrack;

      this.preload(trackName);
      this._intendedTrack = trackName;

      // 同じトラックなら音量を整えるだけ
      if (prevTrack === trackName) {
        const cur = this._audios[trackName];
        if (cur && cur.paused && !this._muted) {
          this.play(trackName, { fadeIn: ms, silentIfBlocked: true });
        }
        return;
      }

      // 旧トラックをフェードアウト
      if (prevTrack && this._audios[prevTrack]) {
        const prevAudio = this._audios[prevTrack];
        if (!prevAudio.paused) {
          this._fadeTo(prevTrack, 0, ms, () => {
            if (this._currentTrack !== prevTrack) {
              prevAudio.pause();
            }
          });
        }
      }

      // 新トラックをフェードイン開始
      this._currentTrack = trackName;
      const nextAudio = this._audios[trackName];
      if (!nextAudio) return;

      this._ensureWebAudio();
      if (this._ctx && this._ctx.state === 'suspended' && this._unlocked) {
        this._ctx.resume().catch(() => {});
      }
      this._ensureGainNode(trackName);
      this._setVolume(trackName, 0);

      if (this._muted) {
        this.saveState();
        return;
      }

      const playPromise = nextAudio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise.then(() => {
          this._unlocked = true;
          safeSetStorage(sessionStorage, AUDIO_CONFIG.storageKeys.unlocked, '1');
          this._fadeTo(trackName, AUDIO_CONFIG.defaultVolume, ms);
          this.saveState();
        }).catch(() => {
          this.saveState();
        });
      } else {
        this._fadeTo(trackName, AUDIO_CONFIG.defaultVolume, ms);
        this.saveState();
      }
    },

    /**
     * 再生中トラックをフェードアウト
     */
    fadeOut: function (duration) {
      const ms = typeof duration === 'number' ? duration : AUDIO_CONFIG.fadeDuration;
      if (!this._currentTrack || !this._audios[this._currentTrack]) return;
      const name = this._currentTrack;
      const audio = this._audios[name];
      this._fadeTo(name, 0, ms, () => {
        audio.pause();
      });
    },

    /**
     * ミュート
     */
    mute: function () {
      this._muted = true;
      safeSetStorage(localStorage, AUDIO_CONFIG.storageKeys.muted, '1');
      safeSetStorage(sessionStorage, AUDIO_CONFIG.storageKeys.muted, '1');
      Object.keys(this._audios).forEach((name) => {
        this._fadeTo(name, 0, 250);
      });
      this._updateToggleButton();
    },

    /**
     * ミュート解除
     */
    unmute: function () {
      this._muted = false;
      this._unlocked = true;
      safeSetStorage(localStorage, AUDIO_CONFIG.storageKeys.muted, '0');
      safeSetStorage(sessionStorage, AUDIO_CONFIG.storageKeys.muted, '0');
      safeSetStorage(sessionStorage, AUDIO_CONFIG.storageKeys.unlocked, '1');

      if (this._ensureWebAudio() && this._ctx && this._ctx.state === 'suspended') {
        this._ctx.resume().catch(() => {});
      }

      const target = this._currentTrack || this._intendedTrack;
      if (target && AUDIO_CONFIG.tracks[target]) {
        const audio = this._audios[target];
        if (audio && audio.paused) {
          this.play(target, { fadeIn: 400, silentIfBlocked: true });
        } else {
          this._fadeTo(target, AUDIO_CONFIG.defaultVolume, 400);
        }
      }
      this._updateToggleButton();
    },

    toggleMute: function () {
      if (this._muted) {
        this.unmute();
      } else {
        this.mute();
      }
    },

    isMuted: function () {
      return this._muted;
    },

    getTrackFromHref: getTrackFromHref,

    /**
     * 現在のトラックと再生位置を sessionStorage に保存
     */
    saveState: function () {
      const track = this._currentTrack || this._intendedTrack;
      if (!track) return;
      const audio = this._audios[track];
      const currentTime = audio && !isNaN(audio.currentTime) ? audio.currentTime : 0;
      safeSetStorage(sessionStorage, AUDIO_CONFIG.storageKeys.state, JSON.stringify({
        track: track,
        currentTime: currentTime,
        timestamp: Date.now()
      }));
    },

    _restoreState: function (expectedTrack) {
      const raw = safeGetStorage(sessionStorage, AUDIO_CONFIG.storageKeys.state);
      if (!raw) return null;
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.track !== expectedTrack) return null;
        // 直近の遷移（30秒以内）であれば経過時間分を補正して途切れ感を減らす
        const elapsed = Math.max(0, (Date.now() - (parsed.timestamp || 0)) / 1000);
        if (elapsed > 30) {
          return { currentTime: parsed.currentTime || 0 };
        }
        return { currentTime: (parsed.currentTime || 0) + Math.min(elapsed, 1.5) };
      } catch (e) {
        return null;
      }
    },

    _applyTrackTime: function (trackName, seconds) {
      const audio = this._audios[trackName];
      if (!audio || typeof seconds !== 'number' || seconds <= 0) return;
      const apply = () => {
        try {
          if (audio.duration && isFinite(audio.duration)) {
            audio.currentTime = seconds % audio.duration;
          } else {
            audio.currentTime = seconds;
          }
        } catch (e) {
          // メタデータ未準備時は無視
        }
      };
      if (audio.readyState >= 1) {
        apply();
      } else {
        audio.addEventListener('loadedmetadata', apply, { once: true });
      }
    },

    _setVolume: function (trackName, value) {
      const v = Math.max(0, Math.min(1, value));
      this._volumes[trackName] = v;
      const gain = this._gains[trackName];
      if (gain && this._ctx) {
        try {
          gain.gain.cancelScheduledValues(this._ctx.currentTime);
          gain.gain.setValueAtTime(v, this._ctx.currentTime);
          return;
        } catch (e) {
          // フォールバックへ
        }
      }
      const audio = this._audios[trackName];
      if (audio) {
        audio.volume = v;
      }
    },

    _cancelFade: function (trackName) {
      if (this._fadeRafs[trackName]) {
        cancelAnimationFrame(this._fadeRafs[trackName]);
        delete this._fadeRafs[trackName];
      }
    },

    _fadeTo: function (trackName, targetVol, durationMs, onDone) {
      const target = Math.max(0, Math.min(1, targetVol));
      const ms = Math.max(0, durationMs || 0);
      this._cancelFade(trackName);

      if (ms === 0) {
        this._setVolume(trackName, target);
        if (onDone) onDone();
        return;
      }

      const startVol = typeof this._volumes[trackName] === 'number' ? this._volumes[trackName] : 0;
      const gain = this._gains[trackName];

      // Web Audio GainNode での滑らかなフェード
      if (gain && this._ctx && this._ctx.state === 'running') {
        try {
          const now = this._ctx.currentTime;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(startVol, now);
          gain.gain.linearRampToValueAtTime(target, now + ms / 1000);
          this._volumes[trackName] = target;
          if (onDone) {
            setTimeout(onDone, ms + 20);
          }
          return;
        } catch (e) {
          // フォールバックへ
        }
      }

      // HTMLAudioElement.volume での段階的フェード（フォールバック）
      const startTime = performance.now();
      const step = (now) => {
        const progress = Math.min(1, (now - startTime) / ms);
        const current = startVol + (target - startVol) * progress;
        this._setVolume(trackName, current);
        if (progress < 1) {
          this._fadeRafs[trackName] = requestAnimationFrame(step);
        } else {
          delete this._fadeRafs[trackName];
          if (onDone) onDone();
        }
      };
      this._fadeRafs[trackName] = requestAnimationFrame(step);
    },

    _handleVisibilityChange: function () {
      const track = this._currentTrack;
      if (!track || !this._audios[track]) return;
      const audio = this._audios[track];

      if (document.hidden) {
        if (!audio.paused) {
          this._pausedByVisibility = true;
          this.saveState();
          audio.pause();
        }
      } else {
        if (this._pausedByVisibility && !this._muted) {
          this._pausedByVisibility = false;
          if (this._ctx && this._ctx.state === 'suspended') {
            this._ctx.resume().catch(() => {});
          }
          audio.play().then(() => {
            this._fadeTo(track, AUDIO_CONFIG.defaultVolume, 350);
          }).catch(() => {});
        } else {
          this._pausedByVisibility = false;
        }
      }
    },

    _handlePageRestore: function () {
      // ブラウザの戻る/進む（bfcache復元）時にミュート状態と再生を同期
      const savedMuted = safeGetStorage(localStorage, AUDIO_CONFIG.storageKeys.muted)
        ?? safeGetStorage(sessionStorage, AUDIO_CONFIG.storageKeys.muted);
      this._muted = savedMuted === '1';
      this._updateToggleButton();

      const target = this._intendedTrack;
      if (!target || !AUDIO_CONFIG.tracks[target]) return;

      if (this._muted) {
        Object.keys(this._audios).forEach((name) => {
          this._setVolume(name, 0);
          if (this._audios[name] && !this._audios[name].paused) {
            this._audios[name].pause();
          }
        });
      } else {
        this.play(target, { fadeIn: 500, silentIfBlocked: true });
      }
    },

    _mountToggleButton: function () {
      if (document.getElementById('bgmToggle')) {
        this._toggleBtn = document.getElementById('bgmToggle');
        this._updateToggleButton();
        return;
      }
      const mount = () => {
        if (document.getElementById('bgmToggle')) return;
        const btn = document.createElement('button');
        btn.id = 'bgmToggle';
        btn.type = 'button';
        btn.className = 'bgm-toggle';
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.toggleMute();
        });
        document.body.appendChild(btn);
        this._toggleBtn = btn;
        this._updateToggleButton();
      };
      if (document.body) {
        mount();
      } else {
        document.addEventListener('DOMContentLoaded', mount, { once: true });
      }
    },

    _updateToggleButton: function () {
      if (!this._toggleBtn) return;
      this._toggleBtn.innerHTML = this._muted ? ICON_OFF : ICON_ON;
      this._toggleBtn.classList.toggle('is-muted', this._muted);
      this._toggleBtn.setAttribute('aria-pressed', this._muted ? 'true' : 'false');
      this._toggleBtn.setAttribute('aria-label', this._muted ? 'BGMをオンにする' : 'BGMをミュートにする');
      this._toggleBtn.setAttribute('title', this._muted ? 'BGM ON' : 'BGM OFF');
    }
  };

  window.AudioManager = AudioManager;
})(window, document);
