export const STANDALONE_RUNNER_JS = `
(function(global) {
  function createAudioController(audioConfig, customAudioData, onSfx) {
    var ctx = null;
    var bgmTimer = null;
    var bgmStep = 0;
    var bgmMaxSteps = null;
    var activeMusicId = null;
    var customEl = null;
    var customSrcUrl = null;
    var customPlayBlocked = false;
    var customPlayPending = false;
    var musicDucked = false;
    var atmoTimer = null;
    var atmoStep = 0;
    var activeAtmoId = null;
    var atmoCustomEl = null;
    var audioBufferCache = {};
    var audioBufferLoading = {};

    var MUSIC_MAP = {
      adventure: { bpm: 124, notes: [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 783.99] },
      mystery: { bpm: 102, notes: [440, 523.25, 659.25, 523.25, 493.88, 587.33, 783.99, 659.25] },
      space: { bpm: 132, notes: [392, 587.33, 659.25, 783.99, 440, 659.25, 783.99, 987.77] },
      calm: { bpm: 92, notes: [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 392] }
    };

    var ATMOSPHERE_MAP = {
      forest: { baseFreq: 220, shimmerFreq: 660, intervalMs: 1400 },
      cave: { baseFreq: 130, shimmerFreq: 520, intervalMs: 1800 },
      underwater: { baseFreq: 165, shimmerFreq: 440, intervalMs: 1600 },
      space: { baseFreq: 110, shimmerFreq: 740, intervalMs: 1500 },
      castle: { baseFreq: 148, shimmerFreq: 494, intervalMs: 1700 },
      ice: { baseFreq: 247, shimmerFreq: 1046, intervalMs: 1500 },
      clouds: { baseFreq: 262, shimmerFreq: 880, intervalMs: 1450 }
    };

    function getScaledMusicVol() {
      var mv = audioConfig && typeof audioConfig.musicVolume === 'number' ? audioConfig.musicVolume : 0.45;
      var duckMult = musicDucked ? 0.3 : 1;
      return Math.max(0, Math.min(1, mv * 0.78 * duckMult));
    }

    function getAtmosphereVol() {
      var av = audioConfig && typeof audioConfig.atmosphereVolume === 'number' ? audioConfig.atmosphereVolume : 0.35;
      return Math.max(0, Math.min(1, av * 0.65));
    }

    function ensureCtx() {
      if (!audioConfig || !audioConfig.enabled) return null;
      try {
        if (!ctx) {
          var Ctor = global.AudioContext || global.webkitAudioContext;
          if (!Ctor) return null;
          ctx = new Ctor();
        }
        if (ctx && ctx.state === 'suspended' && ctx.resume) {
          ctx.resume().catch(function(){});
        }
        return ctx;
      } catch (e) {
        return null;
      }
    }

    function playCustomUrl(url, sv) {
      if (!url) return false;
      var c = ensureCtx();
      if (c && audioBufferCache[url]) {
        try {
          var src = c.createBufferSource();
          var gain = c.createGain();
          src.buffer = audioBufferCache[url];
          gain.gain.value = Math.max(0.001, Math.min(1, sv));
          src.connect(gain);
          gain.connect(c.destination);
          src.start(0);
          return true;
        } catch (e) {}
      }
      if (c && !audioBufferLoading[url] && typeof fetch === 'function') {
        audioBufferLoading[url] = true;
        fetch(url)
          .then(function(r) { return r && r.ok ? r.arrayBuffer() : null; })
          .then(function(buf) { return buf ? c.decodeAudioData(buf) : null; })
          .then(function(decoded) { if (decoded) audioBufferCache[url] = decoded; })
          .catch(function() {})
          .finally(function() { delete audioBufferLoading[url]; });
      }
      try {
        var a = new Audio(url);
        a.volume = Math.max(0, Math.min(1, sv));
        a.play().catch(function(){});
        return true;
      } catch(e) {
        return false;
      }
    }

    function playTone(freq, dur, delay, vol, type, endFreq) {
      var c = ensureCtx();
      if (!c) return;
      try {
        var now = c.currentTime + (delay || 0);
        var osc = c.createOscillator();
        var gain = c.createGain();
        osc.type = type || 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(now + dur + 0.02);
      } catch (e) {}
    }

    function playNoise(dur, delay, vol, fStart, fEnd, fType) {
      var c = ensureCtx();
      if (!c) return;
      try {
        var sr = c.sampleRate || 44100;
        var len = Math.max(128, Math.floor(sr * dur));
        var buf = c.createBuffer(1, len, sr);
        var ch = buf.getChannelData(0);
        for (var i = 0; i < len; i++) {
          ch[i] = Math.random() * 2 - 1;
        }
        var now = c.currentTime + (delay || 0);
        var src = c.createBufferSource();
        src.buffer = buf;
        var flt = c.createBiquadFilter();
        flt.type = fType || 'bandpass';
        flt.Q.setValueAtTime(1.4, now);
        flt.frequency.setValueAtTime(Math.max(60, fStart || 2400), now);
        flt.frequency.exponentialRampToValueAtTime(Math.max(60, fEnd || 600), now + dur);
        var gain = c.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), now + Math.min(0.014, dur * 0.25));
        gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        src.connect(flt);
        flt.connect(gain);
        gain.connect(c.destination);
        src.start(now);
        src.stop(now + dur + 0.02);
      } catch (e) {}
    }

    var audioMuted = false;
    var audioDisposed = false;

    function playSfx(eventName, overridePresetId) {
      if (audioDisposed || audioMuted || !audioConfig || !audioConfig.enabled) return;
      var sv = typeof audioConfig.sfxVolume === 'number' ? audioConfig.sfxVolume : 0.7;
      if (sv <= 0.01) return;
      if (onSfx) {
        try { onSfx(eventName); } catch (e) {}
      }
      var configuredPreset = (audioConfig.sfxPresets && audioConfig.sfxPresets[eventName]) || '';
      var preset = (configuredPreset && configuredPreset !== 'default')
        ? configuredPreset
        : (overridePresetId || configuredPreset);
      if (preset === 'none') return;
      if (preset && customAudioData && customAudioData[preset]) {
        if (playCustomUrl(customAudioData[preset], sv)) return;
      }
      var v = 0.16 * sv;
      if (eventName === 'ui_click') {
        if (preset === 'click-wood') playTone(340, 0.06, 0, v * 0.8, 'triangle', 220);
        else if (preset === 'click-confirm') { playTone(523.25, 0.055, 0, v * 0.75, 'sine', 659.25); playTone(783.99, 0.09, 0.045, v * 0.7, 'sine', 1046.5); }
        else if (preset === 'click-menu') playTone(440, 0.09, 0, v * 0.7, 'triangle', 660);
        else playTone(580, 0.06, 0, v * 0.8, 'triangle', 740);
      }
      else if (eventName === 'game_start') { playTone(440, 0.1, 0, v); playTone(554, 0.1, 0.07, v); playTone(659, 0.18, 0.14, v); }
      else if (eventName === 'jump') {
        if (preset === 'jump-spring') { playTone(260, 0.18, 0, v * 1.05, 'sine', 920); playTone(520, 0.14, 0.04, v * 0.7, 'triangle', 1040); }
        else playTone(preset === 'jump-retro' ? 260 : preset === 'jump-air' ? 380 : 300, 0.16, 0, v, preset === 'jump-retro' ? 'square' : 'triangle', preset === 'jump-air' ? 820 : 660);
      }
      else if (eventName === 'shoot') {
        if (preset === 'none') {
          return;
        } else if (preset === 'shoot-magic') {
          playTone(720, 0.11, 0, v * 0.9, 'sine', 1360);
          playTone(1080, 0.14, 0.04, v * 0.65, 'triangle', 1620);
        } else if (preset === 'shoot-fire') {
          playTone(320, 0.18, 0, v * 1.15, 'sawtooth', 90);
          playTone(220, 0.15, 0.02, v * 0.85, 'triangle', 75);
        } else if (preset === 'shoot-plasma') {
          playTone(540, 0.14, 0, v * 0.95, 'square', 210);
          playTone(860, 0.09, 0.02, v * 0.6, 'sine', 420);
        } else if (preset === 'shoot-whoosh') {
          playTone(620, 0.12, 0, v * 0.85, 'triangle', 260);
        } else {
          playTone(920, 0.14, 0, v * 0.95, 'triangle', 240);
          playTone(680, 0.1, 0.02, v * 0.55, 'sawtooth', 200);
        }
      }
      else if (eventName === 'melee_attack') {
        if (preset === 'none') {
          return;
        } else if (preset === 'melee-whoosh') {
          playNoise(0.16, 0, v * 1.1, 2100, 420, 'bandpass');
          playTone(540, 0.12, 0, v * 0.65, 'triangle', 190);
        } else if (preset === 'melee-punch') {
          playTone(195, 0.13, 0, v * 1.25, 'triangle', 58);
          playNoise(0.06, 0, v * 0.9, 1300, 320, 'lowpass');
        } else if (preset === 'melee-sparks') {
          playNoise(0.09, 0, v * 0.95, 5200, 1800, 'highpass');
          playNoise(0.08, 0.05, v * 0.75, 4200, 1400, 'bandpass');
          playTone(1760, 0.05, 0.01, v * 0.65, 'sine', 2480);
          playTone(2340, 0.06, 0.04, v * 0.55, 'triangle', 1420);
        } else if (preset === 'melee-claw') {
          playNoise(0.07, 0, v * 0.95, 3600, 1100, 'bandpass');
          playTone(980, 0.06, 0, v * 0.7, 'sawtooth', 360);
          playNoise(0.07, 0.06, v * 0.85, 4000, 1300, 'bandpass');
          playTone(1160, 0.06, 0.06, v * 0.6, 'sawtooth', 420);
        } else if (preset === 'melee-magic') {
          playNoise(0.12, 0, v * 0.6, 3400, 1600, 'bandpass');
          playTone(660, 0.11, 0, v * 0.85, 'sine', 1320);
          playTone(990, 0.13, 0.03, v * 0.65, 'triangle', 1760);
        } else if (preset === 'melee-heavy') {
          playTone(145, 0.2, 0, v * 1.35, 'sawtooth', 46);
          playTone(96, 0.22, 0.02, v * 1.1, 'sine', 38);
          playNoise(0.14, 0, v * 0.95, 850, 170, 'lowpass');
        } else {
          playNoise(0.13, 0, v * 1.05, 4200, 950, 'highpass');
          playTone(1380, 0.09, 0, v * 0.75, 'triangle', 540);
        }
      }
      else if (eventName === 'collect') {
        if (preset === 'collect-crystal') { playTone(880, 0.09, 0, v, 'sine'); playTone(1318, 0.14, 0.06, v, 'sine'); }
        else if (preset === 'collect-berry') { playTone(520, 0.08, 0, v, 'triangle', 780); }
        else if (preset === 'collect-heart') { playTone(523.25, 0.1, 0, v, 'sine', 659.25); playTone(783.99, 0.14, 0.06, v * 0.9, 'sine', 1046.5); }
        else if (preset === 'collect-key') { playTone(1174.66, 0.07, 0, v * 0.9, 'sine'); playTone(1567.98, 0.15, 0.05, v * 0.85, 'triangle'); }
        else if (preset === 'collect-chest') { playTone(523.25, 0.08, 0, v); playTone(659.25, 0.08, 0.06, v); playTone(987.77, 0.18, 0.12, v * 1.05, 'sine'); }
        else if (preset === 'collect-energy') { playTone(440, 0.14, 0, v, 'sawtooth', 1100); playTone(880, 0.12, 0.05, v * 0.8, 'sine', 1320); }
        else { playTone(740, 0.07, 0, v, 'triangle'); playTone(1046, 0.14, 0.06, v, 'triangle'); }
      }
      else if (eventName === 'coin_collect') {
        if (preset === 'coin-chime') { playTone(987.77, 0.06, 0, v, 'triangle'); playTone(1318.5, 0.14, 0.05, v, 'sine'); }
        else { playTone(1046.5, 0.06, 0, v, 'sine'); playTone(1567.98, 0.14, 0.05, v * 0.9, 'triangle'); }
      }
      else if (eventName === 'obstacle_hit' || eventName === 'player_damage' || eventName === 'life_lost') {
        if (preset === 'hit-break') { playNoise(0.14, 0, v * 1.05, 1600, 260, 'bandpass'); playTone(210, 0.14, 0, v * 0.9, 'square', 85); }
        else if (preset === 'damage-zap') { playTone(340, 0.16, 0, v * 1.0, 'square', 110); playTone(520, 0.12, 0.02, v * 0.65, 'triangle', 180); }
        else if (preset === 'damage-soft') { playTone(392, 0.13, 0, v * 0.85, 'sine', 294); playTone(294, 0.18, 0.09, v * 0.75, 'triangle', 220); }
        else { playTone(185, 0.17, 0, v * 1.15, 'sawtooth', 75); playNoise(0.08, 0, v * 0.65, 1100, 260, 'lowpass'); }
      }
      else if (eventName === 'bomb_warning') {
        playTone(880, 0.08, 0, v * 0.85, 'square', 660);
      }
      else if (eventName === 'bomb_explosion') {
        playTone(140, 0.32, 0, v * 1.35, 'sawtooth', 42);
        playTone(95, 0.36, 0.04, v * 1.1, 'triangle', 38);
      }
      else if (eventName === 'enemy_hit') {
        if (preset === 'enemy-hit-heavy') { playTone(220, 0.14, 0, v * 1.15, 'sawtooth', 95); playNoise(0.08, 0, v * 0.7, 900, 220, 'lowpass'); }
        else playTone(320, 0.09, 0, v, 'square', 180);
      }
      else if (eventName === 'enemy_defeat') {
        if (preset === 'enemy-fanfare') { playTone(523.25, 0.08, 0, v); playTone(659.25, 0.08, 0.07, v); playTone(1046.5, 0.18, 0.14, v, 'sine'); }
        else { playTone(440, 0.08, 0, v, 'triangle', 660); playTone(880, 0.16, 0.07, v, 'sine'); }
      }
      else if (eventName === 'portal_open') {
        if (preset === 'portal-checkpoint') { playTone(587.33, 0.1, 0, v * 0.9, 'sine', 880); playTone(880, 0.16, 0.07, v, 'sine', 1174.66); }
        else { playTone(440, 0.14, 0, v * 0.9, 'sine', 659); playTone(659, 0.18, 0.09, v, 'sine', 987); }
      }
      else if (eventName === 'level_complete') { playTone(523, 0.11, 0, v); playTone(659, 0.11, 0.09, v); playTone(784, 0.22, 0.18, v); }
      else if (eventName === 'victory') { playTone(523, 0.11, 0, v); playTone(659, 0.11, 0.09, v); playTone(784, 0.11, 0.18, v); playTone(1046, 0.3, 0.27, v * 1.1, 'sine'); }
      else if (eventName === 'game_over') { playTone(392, 0.16, 0, v, 'sine'); playTone(330, 0.16, 0.14, v, 'sine'); playTone(261, 0.28, 0.28, v, 'sine'); }
    }

    function stopMusic() {
      if (bgmTimer !== null) { clearInterval(bgmTimer); bgmTimer = null; }
      if (customEl) { customEl.pause(); customEl.currentTime = 0; customEl = null; }
      customSrcUrl = null;
      customPlayBlocked = false;
      customPlayPending = false;
      bgmMaxSteps = null;
      activeMusicId = null;
    }

    function playCustomMusicEl(el) {
      if (!el || audioDisposed) return;
      try {
        customPlayPending = true;
        var p = el.play();
        if (p && typeof p.then === 'function') {
          p.then(function() {
            if (audioDisposed) {
              try { el.pause(); } catch (e) {}
              if (customEl === el) {
                customPlayPending = false;
                customPlayBlocked = false;
              }
              return;
            }
            if (customEl === el) {
              customPlayPending = false;
              customPlayBlocked = false;
            }
          }, function() {
            if (customEl === el) {
              customPlayPending = false;
              customPlayBlocked = true;
            }
          });
        } else {
          customPlayPending = false;
        }
      } catch (e) {
        if (customEl === el) {
          customPlayPending = false;
          customPlayBlocked = true;
        }
      }
    }

    function startMusic(musicId) {
      if (audioDisposed || audioMuted || !audioConfig || !audioConfig.enabled || !musicId || musicId === 'none') {
        stopMusic();
        return;
      }
      var shouldLoop = audioConfig.musicLoop !== false;
      var customSrc = (musicId && customAudioData && customAudioData[musicId]) || '';
      if (activeMusicId === musicId) {
        if (customSrc && customEl && customSrcUrl === customSrc) {
          customEl.loop = shouldLoop;
          customEl.volume = getScaledMusicVol();
          if (!customPlayPending && (customEl.paused || customPlayBlocked)) {
            customPlayBlocked = false;
            playCustomMusicEl(customEl);
          }
          return;
        }
        if (!customSrc && bgmTimer !== null) {
          ensureCtx();
          return;
        }
      }
      stopMusic();
      activeMusicId = musicId;
      if (customSrc) {
        var el = new Audio(customSrc);
        el.loop = shouldLoop;
        el.volume = getScaledMusicVol();
        el.onended = function() {
          if (audioDisposed || customEl !== el) return;
          if (audioConfig && audioConfig.musicLoop !== false) {
            try {
              el.currentTime = 0;
              playCustomMusicEl(el);
            } catch (e) {}
          } else {
            stopMusic();
          }
        };
        customEl = el;
        customSrcUrl = customSrc;
        customPlayBlocked = false;
        playCustomMusicEl(el);
        return;
      }
      var preset = MUSIC_MAP[musicId] || MUSIC_MAP.adventure;
      var stepMs = Math.round((60 / preset.bpm) * 500);
      bgmStep = 0;
      bgmMaxSteps = shouldLoop ? null : preset.notes.length * 2;
      function tick() {
        if (audioDisposed || !audioConfig.enabled || activeMusicId !== musicId) {
          stopMusic();
          return;
        }
        if (bgmMaxSteps !== null && bgmStep >= bgmMaxSteps) {
          stopMusic();
          return;
        }
        var mv = getScaledMusicVol();
        if (mv > 0.01) {
          var n = preset.notes[bgmStep % preset.notes.length];
          playTone(n, (stepMs / 1000) * 0.85, 0, 0.052 * mv, 'sine');
          if (bgmStep % 2 === 0) playTone(n * 0.5, (stepMs / 1000) * 1.4, 0, 0.035 * mv, 'triangle');
        }
        bgmStep += 1;
      }
      tick();
      bgmTimer = setInterval(tick, stepMs);
    }

    function stopAtmosphere() {
      if (atmoTimer !== null) { clearInterval(atmoTimer); atmoTimer = null; }
      if (atmoCustomEl) { atmoCustomEl.pause(); atmoCustomEl.currentTime = 0; atmoCustomEl = null; }
      activeAtmoId = null;
    }

    function startAtmosphere(atmoId) {
      var id = atmoId || 'none';
      if (audioDisposed || audioMuted || !audioConfig || !audioConfig.enabled || id === 'none') {
        stopAtmosphere();
        return;
      }
      if (activeAtmoId === id && (atmoTimer !== null || atmoCustomEl)) {
        if (atmoCustomEl) atmoCustomEl.volume = getAtmosphereVol();
        return;
      }
      stopAtmosphere();
      activeAtmoId = id;
      if (customAudioData && customAudioData[id]) {
        atmoCustomEl = new Audio(customAudioData[id]);
        atmoCustomEl.loop = true;
        atmoCustomEl.volume = getAtmosphereVol();
        atmoCustomEl.play().catch(function(){});
        return;
      }
      var preset = ATMOSPHERE_MAP[id];
      if (!preset) return;
      atmoStep = 0;
      function pulse() {
        if (audioDisposed || !audioConfig.enabled || activeAtmoId !== id) {
          stopAtmosphere();
          return;
        }
        var av = getAtmosphereVol();
        if (av > 0.01) {
          playTone(preset.baseFreq, preset.intervalMs / 1000, 0, 0.028 * av, 'sine', preset.baseFreq * 1.03);
          if (atmoStep % 2 === 0) {
            playTone(preset.shimmerFreq, 0.45, 0.18, 0.015 * av, 'triangle', preset.shimmerFreq * 0.94);
          }
        }
        atmoStep += 1;
      }
      pulse();
      atmoTimer = setInterval(pulse, preset.intervalMs);
    }

    return {
      playSfx: playSfx,
      startMusic: startMusic,
      stopMusic: stopMusic,
      startAtmosphere: startAtmosphere,
      stopAtmosphere: stopAtmosphere,
      dispose: function() {
        audioDisposed = true;
        stopMusic();
        stopAtmosphere();
      },
      getActiveMusicId: function() { return activeMusicId; },
      unlockAudio: function() {
        if (audioDisposed) return;
        ensureCtx();
        if (audioMuted || !audioConfig || !audioConfig.enabled) return;
        if (customEl) {
          customEl.loop = audioConfig.musicLoop !== false;
          customEl.volume = getScaledMusicVol();
          if (!customPlayPending && (customEl.paused || customPlayBlocked)) {
            customPlayBlocked = false;
            playCustomMusicEl(customEl);
          }
        } else if (activeMusicId && bgmTimer === null) {
          startMusic(activeMusicId);
        }
      },
      setMusicDucked: function(val) {
        if (audioDisposed) return;
        musicDucked = Boolean(val);
        if (customEl) {
          customEl.volume = getScaledMusicVol();
        }
      },
      setMuted: function(val) {
        if (audioDisposed) return;
        audioMuted = Boolean(val);
        if (audioMuted) {
          stopMusic();
          stopAtmosphere();
        } else {
          ensureCtx();
        }
      },
      setConfig: function(nextCfg, nextCustom) {
        if (audioDisposed) {
          stopMusic();
          stopAtmosphere();
          return;
        }
        audioConfig = nextCfg;
        if (nextCustom) {
          if (!customAudioData) customAudioData = {};
          for (var ck in nextCustom) {
            if (Object.prototype.hasOwnProperty.call(nextCustom, ck)) {
              customAudioData[ck] = nextCustom[ck];
            }
          }
        }
        if (audioMuted || !audioConfig || !audioConfig.enabled) {
          stopMusic();
          stopAtmosphere();
          return;
        }
        if (activeMusicId) {
          var nextCustomSrc = (customAudioData && customAudioData[activeMusicId]) || '';
          if (nextCustomSrc && (!customEl || customSrcUrl !== nextCustomSrc)) {
            startMusic(activeMusicId);
          } else if (!nextCustomSrc && customEl) {
            startMusic(activeMusicId);
          }
        }
        if (customEl) {
          customEl.loop = audioConfig.musicLoop !== false;
          customEl.volume = getScaledMusicVol();
        }
        if (atmoCustomEl) {
          atmoCustomEl.volume = getAtmosphereVol();
        }
      }
    };
  }

  function createRunnerEngine(options) {
    var canvas = options.canvas;
    var ctx = canvas.getContext('2d');
    var bgCanvas = options.bgCanvas || null;
    var bgCtx = bgCanvas && typeof bgCanvas.getContext === 'function' ? bgCanvas.getContext('2d') : null;
    var bgDisplayConfig = options.bgDisplayConfig || {
      bgFit: 'cover-bleed',
      menuBgScale: 1,
      levelBgScale: 1,
      edgeMarginPct: 2
    };
    var projectConfig = options.config;
    var assetUrls = options.assetUrls || {};
    var onStateChange = options.onStateChange || function(){};
    var onAssetStatusChange = options.onAssetStatusChange || function(){};
    var showHitboxes = Boolean(options.showHitboxes);
    var prototypeMode = Boolean(options.prototypeMode);
    var allowPhysicsDiagnostics = options.allowPhysicsDiagnostics !== false;
    var requireFocusForKeyboard = Boolean(options.requireFocusForKeyboard);
    var autoStartMenuAudio = Boolean(options.autoStartMenuAudio);
    var audioSessionUnlocked = autoStartMenuAudio;
    var startMode = options.initialState || 'menu';
    var initialLevelIndex = options.initialLevelIndex || 0;

    var W = 960;
    var H = 540;
    var GROUND_Y = 442;
    var PLAYER_X = 190;
    var SAFE_X = 40;
    var SAFE_Y = 32;
    var SAFE_W = W - 80;
    var SAFE_H = H - 64;

    var renderBackingScale = 1;
    function computeDesiredBackingScale() {
      if (!canvas || !ctx || typeof ctx.setTransform !== 'function') return 1;
      var cw = typeof canvas.clientWidth === 'number' && canvas.clientWidth > 0 ? canvas.clientWidth : 0;
      if (cw <= 0) return 1;
      var dpr = typeof global.devicePixelRatio === 'number' && global.devicePixelRatio > 0 ? global.devicePixelRatio : 1;
      return clampNum(Math.max(W, cw * dpr) / W, 1, 2);
    }
    function syncCanvasBackingResolution() {
      var nextScale = computeDesiredBackingScale();
      if (typeof canvas.clientWidth === 'number' && canvas.clientWidth > 0 && typeof ctx.setTransform === 'function') {
        var targetW = Math.round(W * nextScale);
        var targetH = Math.round(H * nextScale);
        if (canvas.width !== targetW) canvas.width = targetW;
        if (canvas.height !== targetH) canvas.height = targetH;
        renderBackingScale = nextScale;
      } else {
        renderBackingScale = 1;
      }
      if (typeof ctx.setTransform === 'function') {
        ctx.setTransform(renderBackingScale, 0, 0, renderBackingScale, 0, 0);
      }
    }

    var imageCache = {};
    var lastAssetStatusJson = '';

    function isLoadableUrl(src) {
      if (!src || typeof src !== 'string') return false;
      if (src.startsWith('data:') || src.startsWith('/') || src.startsWith('http://') || src.startsWith('https://')) {
        return true;
      }
      // Browser object URLs look like "blob:http://..." or "blob:https://..." or "blob:null/..."
      // Unresolved IndexedDB ref IDs like "blob:asset-splash-123" must NEVER be treated as direct src!
      if (src.startsWith('blob:http') || src.startsWith('blob:null')) {
        return true;
      }
      return false;
    }

    function resolveImgSrc(ref) {
      if (!ref) return '';
      if (assetUrls && assetUrls[ref]) return assetUrls[ref];
      return isLoadableUrl(ref) ? ref : '';
    }

    function computeAssetStatus() {
      var artRef = (projectConfig && projectConfig.startScreen && projectConfig.startScreen.startScreenArtworkRef) || '';
      if (!artRef) {
        return { startArtworkRef: '', startArtworkStatus: 'none', errorRef: '' };
      }
      var src = resolveImgSrc(artRef);
      if (!src) {
        return { startArtworkRef: artRef, startArtworkStatus: 'unresolved', errorRef: '' };
      }
      var entry = imageCache[artRef];
      if (!entry) {
        return { startArtworkRef: artRef, startArtworkStatus: 'loading', errorRef: '' };
      }
      if (entry.status === 'error') {
        return { startArtworkRef: artRef, startArtworkStatus: 'error', errorRef: artRef };
      }
      if (entry.img && entry.img.complete && entry.img.naturalWidth > 0) {
        return { startArtworkRef: artRef, startArtworkStatus: 'loaded', errorRef: '' };
      }
      return { startArtworkRef: artRef, startArtworkStatus: 'loading', errorRef: '' };
    }

    function notifyAssetStatus() {
      var st = computeAssetStatus();
      var serialized = JSON.stringify(st);
      if (serialized !== lastAssetStatusJson) {
        lastAssetStatusJson = serialized;
        onAssetStatusChange(st);
      }
    }

    function getImgEntry(ref) {
      if (!ref) return null;
      var src = resolveImgSrc(ref);
      if (!src) {
        // Do NOT cache unresolved refs ("blob:asset-...") so late async blob loading works seamlessly
        return null;
      }
      var cached = imageCache[ref];
      if (cached && cached.src === src) {
        if (cached.status === 'loading' && cached.img && cached.img.complete && cached.img.naturalWidth > 0) {
          cached.status = 'loaded';
          notifyAssetStatus();
        }
        return cached;
      }
      var img = new Image();
      var entry = { src: src, img: img, status: 'loading' };
      imageCache[ref] = entry;
      img.onload = function() {
        if (imageCache[ref] === entry) {
          entry.status = img.naturalWidth > 0 ? 'loaded' : 'error';
          if (entry.status === 'loaded' && typeof img.decode === 'function') {
            try { img.decode().catch(function(){}); } catch (e) {}
          }
          notifyAssetStatus();
        }
      };
      img.onerror = function() {
        if (imageCache[ref] === entry) {
          entry.status = 'error';
          notifyAssetStatus();
        }
      };
      img.src = src;
      if (img.complete && img.naturalWidth > 0) {
        entry.status = 'loaded';
        if (typeof img.decode === 'function') {
          try { img.decode().catch(function(){}); } catch (e) {}
        }
      }
      notifyAssetStatus();
      return entry;
    }

    function getImg(ref) {
      var entry = getImgEntry(ref);
      return entry && entry.status !== 'error' ? entry.img : null;
    }

    function isImgReady(img) {
      return Boolean(img && img.complete && img.naturalWidth > 0);
    }

    var lastValidHeroSprite = null;

    function collectHeroAssetRefs() {
      var charCfg = (projectConfig && projectConfig.character) || {};
      var charPoses = charCfg.poses || {};
      var singles = [
        charPoses.idle,
        charPoses.runA,
        charPoses.runB,
        charPoses.jump,
        charPoses.fall,
        charPoses.attack,
        charPoses.hit,
        charPoses.hurt,
        charPoses.death,
        charCfg.gameplay && charCfg.gameplay.projectileSpriteRef
      ];
      var seqs = [
        charCfg.idleFrames,
        charCfg.runFrames,
        charCfg.jumpFrames,
        charCfg.fallFrames,
        charCfg.attackFrames,
        charCfg.hitFrames,
        charCfg.hurtFrames,
        charCfg.deathFrames
      ];
      var seen = {};
      var out = [];
      function pushRef(r) {
        if (r && typeof r === 'string' && !seen[r]) {
          seen[r] = true;
          out.push(r);
        }
      }
      for (var i = 0; i < singles.length; i++) pushRef(singles[i]);
      for (var s = 0; s < seqs.length; s++) {
        var arr = seqs[s];
        if (Array.isArray(arr)) {
          for (var j = 0; j < arr.length; j++) pushRef(arr[j]);
        }
      }
      return out;
    }

    function prewarmHeroAssets() {
      var refs = collectHeroAssetRefs();
      var scCfg = projectConfig && projectConfig.startScreen;
      var activeLvl = projectConfig && projectConfig.levels && projectConfig.levels[state ? state.levelIndex : 0];
      var extraRefs = [
        scCfg && scCfg.startScreenArtworkRef,
        scCfg && scCfg.backgroundRef,
        activeLvl && activeLvl.backgroundRef,
        activeLvl && activeLvl.groundRef,
        activeLvl && activeLvl.portalRef
      ];
      for (var ei = 0; ei < extraRefs.length; ei++) {
        if (extraRefs[ei] && refs.indexOf(extraRefs[ei]) === -1) {
          refs.push(extraRefs[ei]);
        }
      }
      for (var i = 0; i < refs.length; i++) {
        var img = getImg(refs[i]);
        if (img && typeof img.decode === 'function') {
          try { img.decode().catch(function(){}); } catch (e) {}
        }
      }
    }

    function hasPendingHeroAsset() {
      var refs = collectHeroAssetRefs();
      if (!refs.length) return false;
      for (var i = 0; i < refs.length; i++) {
        var r = refs[i];
        if (!resolveImgSrc(r)) return true;
        var ent = getImgEntry(r);
        if (ent && ent.status === 'loading') return true;
      }
      return false;
    }

    function clampNum(v, min, max) {
      return Math.max(min, Math.min(max, v));
    }

    function isVeryLightHex(hex) {
      var clean = String(hex || '').replace('#', '').trim();
      if (!/^[0-9a-fA-F]{6}$/.test(clean)) return false;
      var r = parseInt(clean.slice(0, 2), 16) / 255;
      var g = parseInt(clean.slice(2, 4), 16) / 255;
      var b = parseInt(clean.slice(4, 6), 16) / 255;
      return (0.2126 * r + 0.7152 * g + 0.0722 * b) > 0.62;
    }

    var audio = createAudioController(projectConfig.audio, options.customAudioData || {}, options.onSfx);
    if (prototypeMode && audio.setMuted) {
      audio.setMuted(true);
    }

    var initMaxLives = (projectConfig.character && projectConfig.character.gameplay && projectConfig.character.gameplay.maxHp) || projectConfig.lives || 3;
    var initStartLives = (typeof projectConfig.startLives === 'number' && projectConfig.startLives > 0)
      ? Math.min(initMaxLives, Math.floor(projectConfig.startLives))
      : initMaxLives;

    var state = {
      mode: startMode,
      gameplayMode: 'auto-runner',
      levelIndex: Math.min(initialLevelIndex, Math.max(0, projectConfig.levels.length - 1)),
      score: 0,
      levelStartScore: 0,
      lives: initStartLives,
      maxLives: initMaxLives,
      scrollX: 0,
      bgOffset: 0,
      playerX: PLAYER_X,
      playerY: GROUND_Y,
      playerVx: 0,
      playerVy: 0,
      facing: 1,
      isGrounded: true,
      wasGrounded: true,
      landTimer: 0,
      animState: 'idle',
      airAnimTimer: 0,
      attackAnimTimer: 0,
      attackAnimClock: 0,
      hitAnimTimer: 0,
      hitAnimClock: 0,
      deathAnimTimer: 0,
      deathAnimClock: 0,
      isDead: false,
      runTimer: 0,
      moveAnimTimer: 0,
      menuAnimTimer: 0,
      invulnTimer: 0,
      collectFlash: 0,
      portalHintTimer: 0,
      items: [],
      obstacles: [],
      enemies: [],
      projectiles: [],
      heroProjectiles: [],
      popups: [],
      particles: [],
      solidTiles: [],
      movingPlatforms: [],
      ridingPlatformId: null,
      ridingPlatformVx: 0,
      jumpCarryVx: 0,
      decorTiles: [],
      springs: [],
      checkpoints: [],
      solidMap: {},
      standingPlatformType: 'normal',
      standingPlatformCfg: null,
      stickyHoldTimer: 0,
      tileSize: 45,
      tileCols: 48,
      tileRows: 12,
      spawnX: 112,
      spawnY: 450,
      checkpointX: 112,
      checkpointY: 450,
      activeCheckpointId: null,
      checkpointToastTimer: 0,
      checkpointToastText: '',
      checkpointSnapshot: null,
      portalBox: null,
      portalOpenedSfxPlayed: false,
      portalHintText: '',
      portalTransition: null,
      levelLength: 3600,
      jumpHeld: false,
      jumpBufferTimer: 0,
      coyoteTimer: 0,
      coyoteCarryVx: 0,
      coyoteSticky: false,
      coyoteStickyCfg: null,
      heldLeft: false,
      heldRight: false,
      touchLeft: false,
      touchRight: false,
      heroAttackCooldown: 0,
      heroSlashTimer: 0,
      heroSlashBox: null,
      attackCount: 0,
      enemyHitCount: 0,
      energyBoostTimer: 0,
      keysRequiredCount: 0,
      keysCollectedCount: 0,
      collectedCount: 0,
      coinsCount: 0,
      totalCoinsCount: 0,
      levelStartCoins: 0,
      rareCollectedCount: 0,
      collectedByRef: {},
      defeatedEnemyIds: {},
      defeatedEnemyCount: 0,
      defeatableEnemyTotal: 0,
      bossDefeated: false,
      checkpointsTotal: 0,
      missionToastText: '',
      missionToastTimer: 0,
      missionCompletedIds: {},
      missionAllReadyAnnounced: false,
      damageTaken: 0,
      bonusPoints: 0,
      earnedStar: false,
      bonusGoalsResults: [],
      timeRemaining: null,
      timeElapsed: 0,
      timeUp: false,
      levelCompleteReason: '',
      hasMoved: false,
      hasJumped: false,
      heroAssetWaitSec: 0,
      standingPlatformId: '',
      lastHeroSpriteRect: null,
      physicsDebugLog: [],
      lastSupportLossEvent: null,
      lastFallFramesSnapshot: null
    };

    function spawnParticles(px, py, color, count, speed, grav) {
      if (prototypeMode) return;
      var n = Math.min(24, Math.max(1, count || 8));
      var spd = speed || 130;
      var gVal = typeof grav === 'number' ? grav : 260;
      for (var pi = 0; pi < n; pi++) {
        var ang = (Math.PI * 2 * pi) / n + (pi % 2 === 0 ? 0.18 : -0.14);
        var mag = spd * (0.55 + ((pi * 37) % 10) * 0.06);
        state.particles.push({
          x: px,
          y: py,
          vx: Math.cos(ang) * mag,
          vy: Math.sin(ang) * mag - spd * 0.32,
          r: 2.5 + (pi % 3) * 1.1,
          color: color || '#FACC15',
          life: 0.42,
          maxLife: 0.42,
          gravity: gVal
        });
      }
      if (state.particles.length > 150) {
        state.particles.splice(0, state.particles.length - 150);
      }
    }

    function spawnMeleeEffectParticles(px, py, facing, effectType, color, isHitImpact) {
      if (prototypeMode || !effectType || effectType === 'none') return;
      var dir = facing === -1 ? -1 : 1;
      var col = color || '#FACC15';
      var count = effectType === 'sparks' ? (isHitImpact ? 12 : 16) : effectType === 'starburst' ? 12 : effectType === 'shockwave' ? 10 : effectType === 'slashes' ? 8 : 6;
      for (var mi = 0; mi < count; mi++) {
        var frac = mi / Math.max(1, count);
        var ang;
        var spd;
        if (effectType === 'sparks' || isHitImpact) {
          ang = (dir >= 0 ? 0 : Math.PI) + (frac - 0.5) * 1.65 + ((mi % 2 === 0 ? 1 : -1) * 0.14);
          spd = 175 + ((mi * 47) % 130);
        } else if (effectType === 'slashes') {
          ang = (dir >= 0 ? -0.65 : Math.PI + 0.65) + frac * 1.3;
          spd = 155 + ((mi * 39) % 95);
        } else {
          ang = Math.PI * 2 * frac + 0.15;
          spd = 135 + ((mi * 33) % 90);
        }
        var lifeDur = effectType === 'sparks' ? (0.28 + (mi % 3) * 0.06) : 0.26;
        state.particles.push({
          x: px + dir * ((mi % 3) * 4),
          y: py + ((mi % 5) - 2) * 5,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - (effectType === 'sparks' ? 35 : 10),
          r: (mi % 3 === 0 ? 2.8 : 2.1),
          color: mi % 3 === 0 ? '#FFFFFF' : col,
          kind: 'spark',
          life: lifeDur,
          maxLife: lifeDur,
          gravity: effectType === 'sparks' ? 320 : 120
        });
      }
      if (state.particles.length > 165) {
        state.particles.splice(0, state.particles.length - 165);
      }
    }

    function spawnCollectiblePickupFx(px, py, it, healedLife) {
      var eff = (it && it.effect) || 'points';
      var isCoin = isCoinCollectible(it);
      if (eff === 'life') {
        state.particles.push({
          x: px, y: py, vx: 0, vy: 0,
          r: 10, ringSpeed: 105, lineWidth: 3,
          color: healedLife ? '#34D399' : '#FB7185',
          kind: 'ring', life: 0.45, maxLife: 0.45, gravity: 0
        });
        for (var hi = 0; hi < 7; hi++) {
          var hAng = -Math.PI * 0.5 + (hi - 3) * 0.34;
          var hSpd = 65 + (hi % 3) * 25;
          state.particles.push({
            x: px + (hi - 3) * 5, y: py,
            vx: Math.cos(hAng) * hSpd, vy: Math.sin(hAng) * hSpd - 20,
            r: 5 + (hi % 2) * 2,
            color: hi % 2 === 0 ? '#FB7185' : '#34D399',
            kind: 'heart', life: 0.62, maxLife: 0.62, gravity: -30
          });
        }
      } else if (eff === 'energy') {
        state.particles.push({
          x: px, y: py, vx: 0, vy: 0,
          r: 12, ringSpeed: 165, lineWidth: 3.5,
          color: '#38BDF8',
          kind: 'ring', life: 0.4, maxLife: 0.4, gravity: 0
        });
        state.particles.push({
          x: px, y: py, vx: 0, vy: 0,
          r: 6, ringSpeed: 125, lineWidth: 2.5,
          color: '#FACC15',
          kind: 'ring', life: 0.32, maxLife: 0.32, gravity: 0
        });
        for (var ei = 0; ei < 12; ei++) {
          var eAng = (Math.PI * 2 * ei) / 12;
          var eSpd = 145 + (ei % 3) * 45;
          state.particles.push({
            x: px, y: py,
            vx: Math.cos(eAng) * eSpd, vy: Math.sin(eAng) * eSpd,
            r: 2.6, color: ei % 2 === 0 ? '#38BDF8' : '#FACC15',
            kind: 'spark', life: 0.36, maxLife: 0.36, gravity: 80
          });
        }
      } else if (eff === 'unlock_door') {
        state.particles.push({
          x: px, y: py, vx: 0, vy: 0,
          r: 10, ringSpeed: 135, lineWidth: 3.5,
          color: '#20B5A7',
          kind: 'ring', life: 0.48, maxLife: 0.48, gravity: 0
        });
        for (var ki = 0; ki < 10; ki++) {
          var kAng = (Math.PI * 2 * ki) / 10;
          var kSpd = 105 + (ki % 3) * 32;
          state.particles.push({
            x: px, y: py,
            vx: Math.cos(kAng) * kSpd, vy: Math.sin(kAng) * kSpd - 25,
            r: 4.5 + (ki % 2) * 1.5,
            color: ki % 2 === 0 ? '#FACC15' : '#2DD4BF',
            kind: 'star', life: 0.52, maxLife: 0.52, gravity: 110
          });
        }
      } else if (eff === 'bonus') {
        state.particles.push({
          x: px, y: py, vx: 0, vy: 0,
          r: 12, ringSpeed: 150, lineWidth: 3.5,
          color: '#FACC15',
          kind: 'ring', life: 0.46, maxLife: 0.46, gravity: 0
        });
        state.particles.push({
          x: px, y: py, vx: 0, vy: 0,
          r: 6, ringSpeed: 110, lineWidth: 2.5,
          color: '#A855F7',
          kind: 'ring', life: 0.36, maxLife: 0.36, gravity: 0
        });
        for (var bi = 0; bi < 14; bi++) {
          var bAng = (Math.PI * 2 * bi) / 14;
          var bSpd = 120 + (bi % 4) * 36;
          state.particles.push({
            x: px, y: py,
            vx: Math.cos(bAng) * bSpd, vy: Math.sin(bAng) * bSpd - 40,
            r: bi % 2 === 0 ? 5.2 : 2.6,
            color: bi % 3 === 0 ? '#A855F7' : (bi % 2 === 0 ? '#FACC15' : '#38BDF8'),
            kind: bi % 2 === 0 ? 'star' : 'spark',
            life: 0.5, maxLife: 0.5, gravity: 180
          });
        }
      } else {
        spawnParticles(px, py, isCoin ? '#FACC15' : '#38BDF8', 10, 145, 220);
      }
      if (state.particles.length > 180) {
        state.particles.splice(0, state.particles.length - 180);
      }
    }

    function updateParticles(dt) {
      for (var pi = state.particles.length - 1; pi >= 0; pi--) {
        var pt = state.particles[pi];
        if (pt.kind === 'ring') {
          pt.r += (pt.ringSpeed || 120) * dt;
        } else {
          pt.vy += (pt.gravity || 0) * dt;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
        }
        pt.life -= dt;
        if (pt.life <= 0) {
          state.particles.splice(pi, 1);
        }
      }
    }

    var SPEED_MAP = { calm: 265, normal: 340, fast: 425 };
    var JUMP_MAP = { low: -610, standard: -710, high: -810 };
    var GRAVITY = 1850;

    function getHeroGameplay() {
      var charCfg = projectConfig.character || {};
      var g = charCfg.gameplay || {};
      var wCells = clampNum(Number(g.widthCells) || 0.76, 0.55, 1.15);
      var hCells = clampNum(Number(g.heightCells) || 1.56, 1.0, 1.9);
      var speed = clampNum(Number(g.moveSpeedPxSec) || 0, 0, 420);
      var jumpVel = clampNum(Number(g.jumpVelocityPxSec) || 0, 0, 940);
      var jumpH = clampNum(Number(g.jumpHeightCells) || 0, 0, 4.5);
      if (!jumpVel && jumpH > 0) {
        jumpVel = Math.round(clampNum(Math.sqrt(2 * GRAVITY * jumpH * (state.tileSize || 45)), 520, 940));
      }
      var maxHp = Math.round(clampNum(Number(g.maxHp) || projectConfig.lives || 3, 1, 7));
      var rawAttacks = Array.isArray(g.attacks) ? g.attacks : ['stomp'];
      var hasMelee = rawAttacks.indexOf('melee') !== -1;
      var hasRanged = rawAttacks.indexOf('ranged') !== -1;
      return {
        widthCells: wCells,
        heightCells: hCells,
        moveSpeedPxSec: speed,
        jumpVelocityPxSec: jumpVel,
        maxHp: maxHp,
        hasStomp: true,
        hasMelee: hasMelee,
        hasRanged: hasRanged,
        attackDamage: Math.round(clampNum(Number(g.attackDamage) || 1, 1, 3)),
        attackCooldown: clampNum(Number(g.attackCooldown) || 0.45, 0.25, 1.6),
        projectileColor: g.projectileColor || '#38BDF8',
        projectileSpriteRef: g.projectileSpriteRef || '',
        projectileSize: clampNum(Number(g.projectileSize) || 1, 0.5, 2.5),
        projectileGlow: g.projectileGlow !== false,
        projectileGlowColor: g.projectileGlowColor || g.projectileColor || '#38BDF8',
        projectileSoundPreset: g.projectileSoundPreset || 'shoot-laser',
        meleeEffectType: g.meleeEffectType || 'sparks',
        meleeEffectColor: g.meleeEffectColor || '#FACC15',
        meleeSoundPreset: g.meleeSoundPreset || 'melee-slash'
      };
    }

    function getHeroSpriteSettings() {
      var charCfg = (projectConfig && projectConfig.character) || {};
      var ss = charCfg.spriteSettings || {};
      var motionMeta = charCfg.motionVideoMeta || {};
      var fallbackFps = (motionMeta.run && motionMeta.run.fps) || (charCfg.runVideoMeta && charCfg.runVideoMeta.fps) || 10;
      return {
        virtualSize: Math.round(clampNum(Number(ss.virtualSize) || 128, 64, 256)),
        animFps: Math.round(clampNum(Number(ss.animFps) || Number(fallbackFps) || 10, 4, 24)),
        attackDurationSec: clampNum(Number(ss.attackDurationSec) || 0.28, 0.14, 0.75),
        hitDurationSec: clampNum(Number(ss.hitDurationSec) || 0.35, 0.16, 0.8),
        deathDurationSec: clampNum(Number(ss.deathDurationSec) || 0.55, 0.3, 1.5),
        offsetX: Math.round(clampNum(Number(ss.offsetX) || 0, -48, 48)),
        offsetY: Math.round(clampNum(Number(ss.offsetY) || 0, -48, 48)),
        perStateMeta: (ss.perStateMeta && typeof ss.perStateMeta === 'object') ? ss.perStateMeta : {},
        perStateFrameMeta: (ss.perStateFrameMeta && typeof ss.perStateFrameMeta === 'object') ? ss.perStateFrameMeta : {}
      };
    }

    function hasHeroAttackPose() {
      var charCfg = (projectConfig && projectConfig.character) || {};
      var charPoses = charCfg.poses || {};
      return Boolean(charPoses.attack || (charCfg.attackFrames && charCfg.attackFrames.length > 0));
    }

    function resolveHeroAnimState(isPlat) {
      if (state.isDead || state.lives <= 0 || (state.deathAnimTimer || 0) > 0) return 'death';
      if ((state.hitAnimTimer || 0) > 0) return 'hit';
      if ((state.attackAnimTimer || 0) > 0) return 'attack';
      if (!state.isGrounded) return state.playerVy < 0 ? 'jump' : 'fall';
      if (isPlat) {
        if (Math.abs(state.playerVx) > 18) return 'run';
        if ((state.landTimer || 0) > 0) return 'land';
        return 'idle';
      }
      return (state.landTimer || 0) > 0 ? 'land' : 'run';
    }

    function isPlatformerLevel(lvl) {
      return Boolean(lvl && lvl.gameplayMode === 'platformer' && lvl.tilemap && Array.isArray(lvl.tilemap.cells));
    }

    function worldToScreenX(wx) {
      return state.gameplayMode === 'platformer'
        ? (wx - state.scrollX)
        : (PLAYER_X + (wx - state.scrollX));
    }

    function getRules() {
      return projectConfig.gameRules || {
        goalTemplateId: 'collect_and_portal',
        goalTargetCount: 5,
        timerMode: 'off',
        timerSeconds: 45,
        timeUpOutcome: 'retry',
        bonusRuleId: 'collect_5',
        levelClearBonusPoints: 50
      };
    }

    function getLevelPrimaryGoal(lvl, rules) {
      if (lvl && lvl.primaryGoal && lvl.primaryGoal.type) {
        return lvl.primaryGoal;
      }
      if (rules && rules.primaryGoal && rules.primaryGoal.type) {
        return rules.primaryGoal;
      }
      var tpl = (rules && rules.goalTemplateId) || 'collect_and_portal';
      var cnt = Math.max(1, Number(rules && rules.goalTargetCount) || 5);
      var secs = Math.max(10, Number(rules && rules.timerSeconds) || 45);
      if (tpl === 'collect_n') {
        return { type: 'collect_n', targetCount: cnt, label: 'Собрать ' + cnt + ' предметов' };
      }
      if (tpl === 'collect_and_portal') {
        return { type: 'collect_and_portal', targetCount: cnt, label: 'Собрать ' + cnt + ' и дойти до портала' };
      }
      if (tpl === 'timed') {
        return { type: 'timed', timerSeconds: secs, label: 'Добежать до финиша за ' + secs + 'с' };
      }
      if (tpl === 'defeat_boss') {
        return { type: 'defeat_boss', label: 'Победить босса уровня' };
      }
      if (tpl === 'custom') {
        return { type: 'portal', reachPortal: true, label: 'Добраться до финишного портала' };
      }
      return { type: 'portal', label: 'Добежать до портала' };
    }

    function resolveCollectibleTitleRuntime(ref) {
      if (!ref) return '';
      var objSettings = projectConfig.objectSettings || {};
      if (objSettings[ref] && objSettings[ref].title) return String(objSettings[ref].title).trim();
      var assets = Array.isArray(projectConfig.assets) ? projectConfig.assets : [];
      if (ref.indexOf('blob:') === 0) {
        var aid = ref.slice(5);
        for (var ai = 0; ai < assets.length; ai++) {
          if (assets[ai] && assets[ai].assetId === aid && assets[ai].label) return String(assets[ai].label).trim();
        }
      }
      return '';
    }

    function resolveMissionConfig(lvl, rules) {
      var rawGoal = (lvl && lvl.primaryGoal && lvl.primaryGoal.type && lvl.primaryGoal.type !== 'custom')
        ? lvl.primaryGoal
        : (rules && rules.primaryGoal && rules.primaryGoal.type && rules.primaryGoal.type !== 'custom')
          ? rules.primaryGoal
          : null;
      var fallbackType = (rawGoal && rawGoal.type) || ((rules && rules.goalTemplateId && rules.goalTemplateId !== 'custom') ? rules.goalTemplateId : 'portal');
      if (fallbackType === 'stars_bonus') fallbackType = 'collect_and_portal';
      if (fallbackType === 'reach_zone') fallbackType = 'portal';

      var hasStructured = Boolean(
        rawGoal && (
          rawGoal.reachPortal !== undefined ||
          rawGoal.collectCount !== undefined ||
          rawGoal.collectObjectRef !== undefined ||
          rawGoal.enemyGoalMode !== undefined ||
          rawGoal.defeatEnemyCount !== undefined ||
          rawGoal.defeatBoss !== undefined ||
          rawGoal.activateAllCheckpoints !== undefined ||
          rawGoal.collectKey !== undefined ||
          rawGoal.timerSeconds !== undefined
        )
      );

      var collectCount = 0;
      var collectObjectRef = (rawGoal && rawGoal.collectObjectRef) || '';
      var enemyGoalMode = 'none';
      var defeatEnemyCount = 0;
      var defeatBoss = false;
      var activateAllCheckpoints = false;
      var collectKey = false;
      var timerSeconds = 0;

      if (hasStructured && rawGoal) {
        collectCount = Math.max(0, Number(rawGoal.collectCount !== undefined ? rawGoal.collectCount : ((fallbackType === 'collect_n' || fallbackType === 'collect_and_portal') ? (rawGoal.targetCount || (rules && rules.goalTargetCount) || 5) : 0)) || 0);
        if (collectCount <= 0) collectObjectRef = '';
        enemyGoalMode = rawGoal.enemyGoalMode || 'none';
        if (enemyGoalMode === 'count') {
          defeatEnemyCount = Math.max(1, Number(rawGoal.defeatEnemyCount) || 1);
        }
        defeatBoss = Boolean(rawGoal.defeatBoss || fallbackType === 'defeat_boss');
        activateAllCheckpoints = Boolean(rawGoal.activateAllCheckpoints);
        collectKey = Boolean(rawGoal.collectKey);
        if (Number(rawGoal.timerSeconds) > 0) {
          timerSeconds = Math.max(10, Number(rawGoal.timerSeconds));
        } else if (fallbackType === 'timed') {
          timerSeconds = Math.max(15, Number(rules && rules.timerSeconds) || 45);
        } else if (rules && rules.timerMode && rules.timerMode !== 'off') {
          timerSeconds = Math.max(10, Number(rules.timerSeconds) || 45);
        }
      } else {
        if (fallbackType === 'collect_n' || fallbackType === 'collect_and_portal') {
          collectCount = Math.max(1, Number((rawGoal && rawGoal.targetCount) || (rules && rules.goalTargetCount) || 5) || 5);
        }
        if (fallbackType === 'defeat_boss') {
          defeatBoss = true;
        }
        if (fallbackType === 'timed') {
          timerSeconds = Math.max(15, Number((rawGoal && rawGoal.timerSeconds) || (rules && rules.timerSeconds) || 45) || 45);
        } else if (rules && rules.timerMode && rules.timerMode !== 'off') {
          timerSeconds = Math.max(10, Number(rules.timerSeconds) || 45);
        }
      }

      var legacyInstantGoal = Boolean(
        (!rawGoal || rawGoal.reachPortal !== true) &&
        !hasStructured &&
        (fallbackType === 'collect_n' || fallbackType === 'defeat_boss')
      );

      return {
        reachPortal: rawGoal && rawGoal.reachPortal === false ? false : !legacyInstantGoal,
        hasStructured: hasStructured,
        collectCount: collectCount,
        collectObjectRef: collectObjectRef,
        collectTargetTitle: collectObjectRef ? resolveCollectibleTitleRuntime(collectObjectRef) : '',
        enemyGoalMode: enemyGoalMode,
        defeatEnemyCount: defeatEnemyCount,
        defeatBoss: defeatBoss,
        activateAllCheckpoints: activateAllCheckpoints,
        collectKey: collectKey,
        timerSeconds: timerSeconds,
        legacyType: fallbackType,
        label: (rawGoal && rawGoal.label) || ''
      };
    }

    function evaluateMissionStatus() {
      var lvl = currentLevel();
      var rules = getRules();
      var mc = resolveMissionConfig(lvl, rules);
      var tasks = [];
      var blocker = '';

      if (mc.collectCount > 0) {
        var colCur = mc.collectObjectRef
          ? (state.collectedByRef[mc.collectObjectRef] || 0)
          : (state.collectedCount || 0);
        var colDone = colCur >= mc.collectCount;
        var itemTitle = mc.collectTargetTitle;
        tasks.push({
          id: 'collect',
          kind: 'collect',
          label: itemTitle ? ('Собрать ' + mc.collectCount + ' «' + itemTitle + '»') : ('Собрать ' + mc.collectCount + ' предм.'),
          shortHudLabel: itemTitle || 'Предметы',
          current: Math.min(colCur, mc.collectCount),
          target: mc.collectCount,
          done: colDone
        });
        if (!colDone && !blocker) {
          var rem = Math.max(1, mc.collectCount - colCur);
          blocker = itemTitle
            ? ('Осталось собрать ещё ' + rem + ' «' + itemTitle + '» (' + colCur + '/' + mc.collectCount + ')!')
            : ('Осталось собрать ещё ' + rem + ' (' + colCur + '/' + mc.collectCount + ') для портала!');
        }
      }

      if (mc.enemyGoalMode === 'count' && mc.defeatEnemyCount > 0) {
        var enCur = state.defeatedEnemyCount || 0;
        var enDone = enCur >= mc.defeatEnemyCount;
        tasks.push({
          id: 'defeat_count',
          kind: 'defeat_count',
          label: 'Победить ' + mc.defeatEnemyCount + ' врагов',
          shortHudLabel: 'Враги',
          current: Math.min(enCur, mc.defeatEnemyCount),
          target: mc.defeatEnemyCount,
          done: enDone
        });
        if (!enDone && !blocker) {
          blocker = 'Победи врагов (' + enCur + '/' + mc.defeatEnemyCount + '), чтобы открыть портал!';
        }
      } else if (mc.enemyGoalMode === 'all') {
        var totalEn = Math.max(0, state.defeatableEnemyTotal || 0);
        var allEnCur = state.defeatedEnemyCount || 0;
        var allEnDone = totalEn > 0 ? (allEnCur >= totalEn) : true;
        tasks.push({
          id: 'defeat_all',
          kind: 'defeat_all',
          label: 'Победить всех врагов',
          shortHudLabel: 'Все враги',
          current: totalEn > 0 ? Math.min(allEnCur, totalEn) : allEnCur,
          target: totalEn,
          done: allEnDone
        });
        if (!allEnDone && !blocker) {
          blocker = 'Победи всех врагов (' + allEnCur + '/' + totalEn + ')!';
        }
      }

      if (mc.defeatBoss) {
        var anyBossAlive = false;
        for (var bi = 0; bi < state.enemies.length; bi++) {
          if (!state.enemies[bi].dead && state.enemies[bi].tier === 'boss') {
            anyBossAlive = true;
            break;
          }
        }
        var bossDone = Boolean(state.bossDefeated) || (state.enemies.length > 0 && !anyBossAlive);
        tasks.push({
          id: 'defeat_boss',
          kind: 'defeat_boss',
          label: 'Победить босса',
          shortHudLabel: 'Босс',
          current: bossDone ? 1 : 0,
          target: 1,
          done: bossDone
        });
        if (!bossDone && !blocker) {
          blocker = 'Сначала победи босса уровня!';
        }
      }

      var cpTotal = state.checkpoints ? state.checkpoints.length : 0;
      var cpAct = 0;
      if (state.checkpoints) {
        for (var cpi = 0; cpi < state.checkpoints.length; cpi++) {
          if (state.checkpoints[cpi] && state.checkpoints[cpi].activated) cpAct += 1;
        }
      }
      if (mc.activateAllCheckpoints) {
        var cpDone = cpTotal > 0 ? (cpAct >= cpTotal) : true;
        tasks.push({
          id: 'checkpoints',
          kind: 'checkpoints',
          label: 'Активировать все чекпоинты',
          shortHudLabel: 'Чекпоинты',
          current: cpAct,
          target: cpTotal,
          done: cpDone
        });
        if (!cpDone && !blocker) {
          blocker = 'Активируй все контрольные точки (' + cpAct + '/' + cpTotal + ')!';
        }
      }

      var needKeyGate = Boolean(mc.collectKey || (state.keysRequiredCount > 0));
      if (needKeyGate) {
        var kReq = Math.max(1, state.keysRequiredCount || 1);
        var kCur = state.keysCollectedCount || 0;
        var kDone = kCur >= kReq;
        if (mc.collectKey) {
          tasks.push({
            id: 'key',
            kind: 'key',
            label: 'Найти специальный ключ',
            shortHudLabel: 'Ключ',
            current: Math.min(kCur, kReq),
            target: kReq,
            done: kDone
          });
        }
        if (!kDone && !blocker) {
          blocker = kReq > 1
            ? ('Найди ключи (' + kCur + '/' + kReq + '), чтобы открыть портал!')
            : 'Найди ключ, чтобы открыть портал!';
        }
      }

      if (mc.timerSeconds > 0) {
        var secsLeft = state.timeRemaining !== null ? Math.ceil(state.timeRemaining) : mc.timerSeconds;
        tasks.push({
          id: 'timer',
          kind: 'timer',
          label: 'Успеть за ' + mc.timerSeconds + 'с',
          shortHudLabel: 'Таймер',
          current: Math.max(0, secsLeft),
          target: mc.timerSeconds,
          done: !state.timeUp
        });
      }

      var subtaskCount = 0;
      var allSubtasksDone = !state.timeUp;
      for (var ti = 0; ti < tasks.length; ti++) {
        if (tasks[ti].kind === 'timer') continue;
        subtaskCount += 1;
        if (!tasks[ti].done) allSubtasksDone = false;
      }

      if (mc.reachPortal) {
        var portalDone = state.mode === 'levelComplete' || state.mode === 'victory';
        tasks.push({
          id: 'portal',
          kind: 'portal',
          label: 'Добраться до портала',
          shortHudLabel: 'Портал',
          current: portalDone ? 1 : 0,
          target: 1,
          done: portalDone
        });
      }

      return {
        mc: mc,
        tasks: tasks,
        subtaskCount: subtaskCount,
        allSubtasksDone: allSubtasksDone,
        portalUnlocked: allSubtasksDone && !blocker,
        firstBlockerHint: blocker,
        checkpointsActivated: cpAct,
        checkpointsTotal: cpTotal
      };
    }

    function syncMissionProgressToasts() {
      var evalRes = evaluateMissionStatus();
      var newlyCompletedLabel = '';
      for (var ti = 0; ti < evalRes.tasks.length; ti++) {
        var t = evalRes.tasks[ti];
        if (t.kind === 'portal' || t.kind === 'timer') continue;
        if (t.done && !state.missionCompletedIds[t.id]) {
          state.missionCompletedIds[t.id] = true;
          newlyCompletedLabel = t.shortHudLabel || t.label;
        }
      }
      if (evalRes.subtaskCount > 0 && evalRes.allSubtasksDone && !state.missionAllReadyAnnounced) {
        state.missionAllReadyAnnounced = true;
        state.portalOpenedSfxPlayed = true;
        state.missionToastText = 'Все задания выполнены! Теперь доберись до портала!';
        state.missionToastTimer = 3.8;
        audio.playSfx('portal_open');
      } else if (newlyCompletedLabel) {
        state.missionToastText = '✓ Выполнено: ' + newlyCompletedLabel;
        state.missionToastTimer = 2.4;
      }
    }

    function getLevelBonusGoals(lvl, rules) {
      if (lvl && lvl.bonusGoals && lvl.bonusGoals.length > 0) {
        return lvl.bonusGoals;
      }
      if (rules && rules.bonusGoals && rules.bonusGoals.length > 0) {
        return rules.bonusGoals;
      }
      var legacyRule = (rules && rules.bonusRuleId) || 'none';
      if (legacyRule === 'none') return [];
      var labelMap = {
        collect_5: 'Собрать 5 предметов',
        collect_10: 'Собрать 10 предметов',
        score_50: 'Набрать 50 очков',
        no_damage: 'Пройти без потери жизни',
        beat_timer: 'Пробежать быстрее 25 сек'
      };
      return [{
        id: 'legacy-' + legacyRule,
        ruleId: legacyRule === 'collect_10' ? 'collect_n' : legacyRule === 'collect_5' ? 'collect_n' : legacyRule === 'score_50' ? 'score_target' : legacyRule,
        label: labelMap[legacyRule] || 'Бонусное испытание',
        targetValue: legacyRule === 'collect_10' ? 10 : legacyRule === 'collect_5' ? 5 : legacyRule === 'score_50' ? 50 : legacyRule === 'beat_timer' ? 25 : 1,
        rewardType: 'star',
        rewardPoints: 25,
        enabled: true
      }];
    }

    function inferCollectibleEffect(ref, lvlEffect) {
      if (ref && ref.indexOf('heart') !== -1) return 'life';
      if (ref && (ref.indexOf('space-orb') !== -1 || ref.indexOf('speed-bolt') !== -1)) return 'energy';
      if (ref && (ref.indexOf('gold-key') !== -1 || ref.indexOf('portal-key') !== -1)) return 'unlock_door';
      if (ref && (ref.indexOf('chest') !== -1 || ref.indexOf('crystal') !== -1 || ref.indexOf('star') !== -1 || ref.indexOf('relic') !== -1 || ref.indexOf('key') !== -1)) {
        return lvlEffect === 'life' ? 'life' : 'bonus';
      }
      return lvlEffect || 'points';
    }

    function isRareCollectibleRef(ref, effect) {
      if (effect === 'bonus') return true;
      if (!ref) return false;
      return (
        ref.indexOf('crystal') !== -1 ||
        ref.indexOf('star') !== -1 ||
        ref.indexOf('chest') !== -1 ||
        ref.indexOf('relic') !== -1 ||
        ref.indexOf('key') !== -1 ||
        ref.indexOf('feather') !== -1
      );
    }

    function isCoinCollectible(it) {
      var r = (it && it.ref) ? String(it.ref).toLowerCase() : '';
      return r.indexOf('coin') !== -1 || r.indexOf('монет') !== -1;
    }

    function inferHazardEffect(ref, lvlEffect) {
      if (ref && ref.indexOf('trap') !== -1) return lvlEffect || 'lose_points';
      return lvlEffect || 'lose_life';
    }

    function isSolidCellActive(col, row) {
      var st = state.solidMap[col + ',' + row];
      return Boolean(st && st.isSolidActive !== false);
    }

    function buildLevelEntities(lvl) {
      var isPlat = isPlatformerLevel(lvl);
      state.gameplayMode = isPlat ? 'platformer' : 'auto-runner';
      state.scrollX = 0;
      state.bgOffset = 0;
      state.playerVx = 0;
      state.playerVy = 0;
      state.facing = 1;
      state.wasGrounded = true;
      state.landTimer = 0;
      state.animState = 'idle';
      state.airAnimTimer = 0;
      state.attackAnimTimer = 0;
      state.attackAnimClock = 0;
      state.hitAnimTimer = 0;
      state.hitAnimClock = 0;
      state.deathAnimTimer = 0;
      state.deathAnimClock = 0;
      state.isDead = false;
      state.heldLeft = false;
      state.heldRight = false;
      state.touchLeft = false;
      state.touchRight = false;
      state.runTimer = 0;
      state.moveAnimTimer = 0;
      state.invulnTimer = 0;
      state.portalHintTimer = 0;
      state.collectedCount = 0;
      state.coinsCount = 0;
      state.rareCollectedCount = 0;
      state.collectedByRef = {};
      state.defeatedEnemyIds = {};
      state.defeatedEnemyCount = 0;
      state.defeatableEnemyTotal = 0;
      state.bossDefeated = false;
      state.checkpointsTotal = 0;
      state.missionToastText = '';
      state.missionToastTimer = 0;
      state.missionCompletedIds = {};
      state.missionAllReadyAnnounced = false;
      state.damageTaken = 0;
      state.bonusPoints = 0;
      state.earnedStar = false;
      state.bonusGoalsResults = [];
      state.timeElapsed = 0;
      state.timeUp = false;
      state.levelCompleteReason = '';
      state.hasMoved = false;
      state.hasJumped = false;
      state.heroAssetWaitSec = 0;
      state.solidTiles = [];
      state.movingPlatforms = [];
      state.ridingPlatformId = null;
      state.ridingPlatformVx = 0;
      state.jumpCarryVx = 0;
      state.decorTiles = [];
      state.springs = [];
      state.checkpoints = [];
      state.activeCheckpointId = null;
      state.checkpointToastTimer = 0;
      state.checkpointToastText = '';
      state.checkpointSnapshot = null;
      state.solidMap = {};
      state.standingPlatformType = 'normal';
      state.standingPlatformCfg = null;
      state.stickyHoldTimer = 0;
      state.projectiles = [];
      state.heroProjectiles = [];
      state.heroAttackCooldown = 0;
      state.heroSlashTimer = 0;
      state.heroSlashBox = null;
      state.attackCount = 0;
      state.enemyHitCount = 0;
      state.energyBoostTimer = 0;
      state.keysRequiredCount = 0;
      state.keysCollectedCount = 0;
      state.popups = [];
      state.particles = [];
      state.portalBox = null;
      state.portalOpenedSfxPlayed = false;
      state.portalHintText = '';
      state.portalTransition = null;
      state.jumpBufferTimer = 0;
      state.coyoteTimer = 0;
      state.coyoteCarryVx = 0;
      state.coyoteSticky = false;
      state.coyoteStickyCfg = null;

      var rules = getRules();
      var pg = getLevelPrimaryGoal(lvl, rules);
      var mcInit = resolveMissionConfig(lvl, rules);
      if (mcInit.timerSeconds > 0) {
        state.timeRemaining = mcInit.timerSeconds;
      } else {
        state.timeRemaining = null;
      }

      var objSettings = projectConfig.objectSettings || {};

      function makeCollectible(cx, cy, ref, size) {
        var cs = objSettings[ref] || {};
        var eff = cs.effect || inferCollectibleEffect(ref, lvl.collectibleEffect);
        var pts = (typeof cs.points === 'number' && cs.points > 0) ? cs.points : (lvl.collectiblePoints || 1);
        var s = size || 44;
        return {
          x: cx,
          y: cy,
          w: s,
          h: s,
          ref: ref,
          collected: false,
          effect: eff,
          points: pts,
          energyDurationSec: clampNum(Number(cs.energyDurationSec) || 6, 2, 20),
          isRare: isRareCollectibleRef(ref, eff)
        };
      }

      function makeObstacle(ox, oy, ow, oh, ref, extraCfg, cellCol, cellRow, tsVal) {
        var os = objSettings[ref] || {};
        var eff = os.effect || inferHazardEffect(ref, lvl.hazardEffect);
        var hScale = (typeof os.hitboxScale === 'number' && os.hitboxScale > 0.5) ? os.hitboxScale : 1;
        var hc = extraCfg || {};
        var ts = tsVal || 45;
        var inferredType = hc.type || '';
        if (!inferredType) {
          if (ref.indexOf('bomb') !== -1 || ref.indexOf('mine') !== -1) inferredType = 'bomb';
          else if (ref.indexOf('meteor') !== -1) inferredType = 'falling_meteor';
          else if (ref.indexOf('desert-rock') !== -1 || ref.indexOf('boulder') !== -1) inferredType = 'rolling_boulder';
          else inferredType = 'static';
        }
        var obs = {
          x: ox,
          y: oy,
          baseX: ox,
          baseY: oy,
          col: typeof cellCol === 'number' ? cellCol : 0,
          row: typeof cellRow === 'number' ? cellRow : 0,
          w: ow,
          h: oh,
          ref: ref,
          effect: eff,
          hitboxScale: hScale,
          hit: false,
          hazardType: inferredType,
          damage: Math.max(1, Number(hc.damage) || 1)
        };
        if (inferredType === 'bomb') {
          var fuseSec = clampNum(Number(hc.fuseSec || hc.fuseSeconds) || 1.8, 0.3, 10);
          var blastR = Number(hc.blastRadiusPx) || clampNum(Number(hc.blastRadiusCells) || 2, 0.8, 6) * ts;
          obs.bombState = 'idle';
          obs.fuseSec = fuseSec;
          obs.fuseTimer = fuseSec;
          obs.blastRadiusPx = blastR;
          obs.triggerRadiusPx = Math.max(blastR, ts * 2.1);
          obs.explosionTimer = 0;
          obs.warningBeepTimer = 0;
        } else if (inferredType === 'falling_meteor') {
          var warnSec = typeof hc.warningSec === 'number' ? Math.max(0, hc.warningSec) : 0.65;
          var fallSpd = clampNum(Number(hc.fallSpeedPxSec) || 340, 120, 900);
          var intervalVal = typeof hc.fallIntervalSec === 'number'
            ? hc.fallIntervalSec
            : (typeof hc.respawnSec === 'number' ? hc.respawnSec : (typeof hc.respawnSeconds === 'number' ? hc.respawnSeconds : 3.2));
          obs.meteorState = 'waiting';
          obs.warningSec = warnSec;
          obs.fallSpeed = fallSpd;
          obs.fallIntervalSec = Math.max(0, Number(intervalVal) || 0);
          obs.stateTimer = 0;
          obs.y = -oh - 24;
        } else if (inferredType === 'rolling_boulder') {
          var rSpeed = clampNum(Number(hc.rollSpeedPxSec) || 110, 40, 420);
          var rSpanCells = clampNum(Number(hc.rollSpanCells) || 5, 1, 16);
          obs.boulderState = 'idle';
          obs.rollSpeed = rSpeed;
          obs.rollSpanPx = rSpanCells * ts;
          obs.dir = -1;
          obs.vy = 0;
          obs.rotation = 0;
          obs.traveledPx = 0;
          obs.maxTravelPx = rSpanCells * ts * 2;
          obs.minX = Math.max(0, ox - rSpanCells * ts);
          obs.maxX = ox + rSpanCells * ts;
        }
        return obs;
      }

      if (isPlat) {
        var tm = lvl.tilemap;
        var ts = Math.max(24, Number(tm.tileSize) || 45);
        var cols = Math.max(16, Number(tm.cols) || 48);
        var rows = Math.max(8, Number(tm.rows) || 12);
        state.tileSize = ts;
        state.tileCols = cols;
        state.tileRows = rows;
        state.levelLength = Math.max(W, cols * ts);

        var sp = tm.spawn || { col: 2, row: Math.max(1, rows - 3) };
        var spCol = clampNum(Math.floor(Number(sp.col) || 0), 0, cols - 1);
        var spRow = clampNum(Math.floor(Number(sp.row) || 0), 0, rows - 1);
        state.spawnX = (spCol + 0.5) * ts;
        state.spawnY = (spRow + 1) * ts;
        state.playerX = state.spawnX;
        state.playerY = state.spawnY;
        state.checkpointX = state.spawnX;
        state.checkpointY = state.spawnY;

        var pr = tm.portal || { col: cols - 4, row: Math.max(1, rows - 3) };
        var prCol = clampNum(Math.floor(Number(pr.col) || (cols - 4)), 0, cols - 1);
        var prRow = clampNum(Math.floor(Number(pr.row) || (rows - 3)), 0, rows - 1);
        var prFootY = (prRow + 1) * ts;
        state.portalBox = tm.neutralTestMode
          ? null
          : {
              x: prCol * ts - 6,
              y: prFootY - 108,
              w: ts + 12,
              h: 108,
              col: prCol,
              row: prRow,
              drawX: prCol * ts,
              footY: prFootY
            };

        var platItems = [];
        var platObstacles = [];
        var pendingEnemies = [];

        for (var ci = 0; ci < tm.cells.length; ci++) {
          var cell = tm.cells[ci];
          if (!cell || !cell.ref) continue;
          var c = Math.floor(Number(cell.col));
          var r = Math.floor(Number(cell.row));
          if (c < 0 || c >= cols || r < 0 || r >= rows) continue;

          var cKind = cell.kind;
          if (!cKind) {
            if (cell.category === 'surface' || cell.category === 'platform') cKind = 'solid';
            else if (cell.category === 'decor') cKind = 'decor';
            else if (cell.ref.indexOf('spring') !== -1) cKind = 'spring';
            else if (cell.ref.indexOf('checkpoint') !== -1) cKind = 'checkpoint';
            else if (cell.ref.indexOf(':col:') !== -1) cKind = 'collectible';
            else if (cell.ref.indexOf(':enm:') !== -1) cKind = 'enemy';
            else if (cell.ref.indexOf(':obs:') !== -1 || cell.ref.indexOf('thorns') !== -1) cKind = 'hazard';
            else cKind = 'decor';
          }

          if (cKind === 'solid') {
            var pCfg = cell.platformConfig || {};
            var pType = pCfg.type || (cell.ref === 'preset:tile:cloud-moving' ? 'moving' : 'normal');
            var cSpan = Math.max(1, Math.min(3, Math.floor(Number(cell.spanCols) || 1)));
            var cAnchorCol = cell.anchorCol !== undefined ? Math.floor(Number(cell.anchorCol)) : c;
            var cIsSpanPart = Boolean(cell.isSpanPart);
            if (pType !== 'moving') {
              var sTile = {
                col: c,
                row: r,
                x: c * ts,
                y: r * ts,
                w: ts,
                h: ts,
                spanCols: cSpan,
                anchorCol: cAnchorCol,
                isSpanPart: cIsSpanPart,
                ref: cell.ref,
                category: cell.category || 'surface',
                platformType: pType,
                platformConfig: pCfg,
                isSolidActive: true,
                platState: 'intact',
                stateTimer: 0,
                bounceAnimTimer: 0
              };
              state.solidTiles.push(sTile);
              state.solidMap[c + ',' + r] = sTile;
            }
          } else if (cKind === 'decor') {
            var cDecorSet = objSettings[cell.ref] || {};
            state.decorTiles.push({
              col: c,
              row: r,
              x: c * ts,
              y: r * ts,
              w: ts,
              h: ts,
              ref: cell.ref,
              decorPlacement: cell.decorPlacement || cDecorSet.decorPlacement || inferRuntimeDecorPlacement(cell.ref)
            });
          } else if (cKind === 'spring') {
            state.springs.push({
              col: c,
              row: r,
              x: c * ts,
              y: r * ts + Math.round(ts * 0.2),
              w: ts,
              h: Math.round(ts * 0.8),
              drawY: r * ts,
              drawH: ts,
              ref: cell.ref,
              bounceTimer: 0
            });
          } else if (cKind === 'checkpoint') {
            state.checkpoints.push({
              id: c + ',' + r,
              col: c,
              row: r,
              x: c * ts,
              y: r * ts - 12,
              footX: (c + 0.5) * ts,
              footY: (r + 1) * ts,
              w: ts,
              h: ts + 12,
              ref: cell.ref,
              activated: false,
              activateAnimTimer: 0
            });
          } else if (cKind === 'collectible') {
            platItems.push(makeCollectible(c * ts + (ts - 34) / 2, r * ts + (ts - 34) / 2, cell.ref, 34));
          } else if (cKind === 'hazard') {
            var isThorns = cell.ref.indexOf('thorns') !== -1;
            var hH = isThorns ? Math.round(ts * 0.62) : ts - 4;
            var hY = r * ts + (ts - hH);
            platObstacles.push(makeObstacle(c * ts + 2, hY, ts - 4, hH, cell.ref, cell.hazardConfig, c, r, ts));
          } else if (cKind === 'enemy') {
            pendingEnemies.push({ col: c, row: r, ref: cell.ref, enemyConfig: cell.enemyConfig || null });
          }
        }

        // Defensively synthesize missing sibling colliders for spanCols > 1 platforms without isSpanPart entries
        var initialSolidCount = state.solidTiles.length;
        for (var ssi = 0; ssi < initialSolidCount; ssi++) {
          var anchorTile = state.solidTiles[ssi];
          if (!anchorTile || anchorTile.isSpanPart || anchorTile.spanCols <= 1) continue;
          for (var scReg = 1; scReg < anchorTile.spanCols; scReg++) {
            var sibCol = anchorTile.col + scReg;
            if (sibCol >= cols) break;
            var sibKey = sibCol + ',' + anchorTile.row;
            if (state.solidMap[sibKey]) continue;
            var sibTile = {
              col: sibCol,
              row: anchorTile.row,
              x: sibCol * ts,
              y: anchorTile.y,
              w: ts,
              h: ts,
              spanCols: anchorTile.spanCols,
              anchorCol: anchorTile.col,
              isSpanPart: true,
              ref: anchorTile.ref,
              category: anchorTile.category,
              platformType: anchorTile.platformType,
              platformConfig: anchorTile.platformConfig,
              isSolidActive: true,
              platState: 'intact',
              stateTimer: 0,
              bounceAnimTimer: 0
            };
            state.solidTiles.push(sibTile);
            state.solidMap[sibKey] = sibTile;
          }
        }

        if (Array.isArray(tm.decorCells)) {
          for (var dci = 0; dci < tm.decorCells.length; dci++) {
            var dCell = tm.decorCells[dci];
            if (!dCell || !dCell.ref) continue;
            var dc = Math.floor(Number(dCell.col));
            var dr = Math.floor(Number(dCell.row));
            if (dc < 0 || dc >= cols || dr < 0 || dr >= rows) continue;
            var dCellSet = objSettings[dCell.ref] || {};
            state.decorTiles.push({
              col: dc,
              row: dr,
              x: dc * ts,
              y: dr * ts,
              w: ts,
              h: ts,
              ref: dCell.ref,
              decorPlacement: dCell.decorPlacement || dCellSet.decorPlacement || inferRuntimeDecorPlacement(dCell.ref)
            });
          }
        }

        // Group connected moving platform cells (e.g. multi-cell moving clouds) into unified moving groups
        var visitedMoving = {};
        var mpAllMap = {};
        var mpAllKeys = [];
        for (var ciAll = 0; ciAll < tm.cells.length; ciAll++) {
          var mc = tm.cells[ciAll];
          if (!mc || !mc.ref) continue;
          var mcKind = mc.kind || ((mc.category === 'surface' || mc.category === 'platform') ? 'solid' : '');
          if (mcKind !== 'solid') continue;
          var mcType = (mc.platformConfig && mc.platformConfig.type) || (mc.ref === 'preset:tile:cloud-moving' ? 'moving' : 'normal');
          if (mcType !== 'moving') continue;
          var mcCol = Math.floor(mc.col);
          var mcRow = Math.floor(mc.row);
          if (mcCol < 0 || mcCol >= cols || mcRow < 0 || mcRow >= rows) continue;
          var mCfg = mc.platformConfig || {};
          var mDirMode = (mCfg.direction === 'horizontal' || mCfg.direction === 'left' || mCfg.direction === 'right')
            ? 'horizontal'
            : 'vertical';
          var mRawDir = mCfg.direction || (mDirMode === 'vertical' ? 'vertical' : 'right');
          var mMaxDist = mDirMode === 'vertical' ? 3 : 10;
          var mDist = clampNum(Number(mCfg.distanceCells) || 3, 1, mMaxDist);
          var mSpd = clampNum(Number(mCfg.speedPxSec) || 75, 20, 260);
          var mk = mcCol + ',' + mcRow;
          var mcSpanCols = Math.max(1, Math.min(3, Math.floor(Number(mc.spanCols) || 1)));
          mpAllMap[mk] = {
            col: mcCol,
            row: mcRow,
            ref: mc.ref,
            spanCols: mcSpanCols,
            anchorCol: mc.anchorCol !== undefined ? Math.floor(Number(mc.anchorCol)) : mcCol,
            isSpanPart: Boolean(mc.isSpanPart),
            dirMode: mDirMode,
            rawDir: mRawDir,
            distCells: mDist,
            speed: mSpd,
            isCloud: isCloudRef(mc.ref)
          };
          mpAllKeys.push(mk);
        }

        // Synthesize missing span sibling cells for multi-span moving platforms so multi-row stacks detect neighbors.top accurately
        var baseMpKeyCount = mpAllKeys.length;
        for (var msi = 0; msi < baseMpKeyCount; msi++) {
          var mAnchor = mpAllMap[mpAllKeys[msi]];
          if (!mAnchor || mAnchor.isSpanPart || mAnchor.spanCols <= 1) continue;
          for (var mscReg = 1; mscReg < mAnchor.spanCols; mscReg++) {
            var mSibCol = mAnchor.col + mscReg;
            if (mSibCol >= cols) break;
            var mSibKey = mSibCol + ',' + mAnchor.row;
            if (mpAllMap[mSibKey]) continue;
            mpAllMap[mSibKey] = {
              col: mSibCol,
              row: mAnchor.row,
              ref: mAnchor.ref,
              spanCols: mAnchor.spanCols,
              anchorCol: mAnchor.col,
              isSpanPart: true,
              dirMode: mAnchor.dirMode,
              rawDir: mAnchor.rawDir,
              distCells: mAnchor.distCells,
              speed: mAnchor.speed,
              isCloud: mAnchor.isCloud
            };
            mpAllKeys.push(mSibKey);
          }
        }

        mpAllKeys.sort(function(ka, kb) {
          var a = mpAllMap[ka];
          var b = mpAllMap[kb];
          return a.row !== b.row ? (a.row - b.row) : (a.col - b.col);
        });

        for (var mki = 0; mki < mpAllKeys.length; mki++) {
          var startKey = mpAllKeys[mki];
          if (visitedMoving[startKey]) continue;
          var seed = mpAllMap[startKey];
          var queue = [seed];
          visitedMoving[startKey] = true;
          var comp = [];
          while (queue.length > 0) {
            var curM = queue.shift();
            comp.push(curM);
            var dirs4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            for (var d4 = 0; d4 < dirs4.length; d4++) {
              var nKey = (curM.col + dirs4[d4][0]) + ',' + (curM.row + dirs4[d4][1]);
              if (visitedMoving[nKey]) continue;
              var candN = mpAllMap[nKey];
              if (!candN) continue;
              if (candN.isCloud !== seed.isCloud) continue;
              if (candN.dirMode !== seed.dirMode) continue;
              if (candN.rawDir !== seed.rawDir) continue;
              visitedMoving[nKey] = true;
              queue.push(candN);
            }
          }
          var minC = comp[0].col, maxC = comp[0].col;
          var minR = comp[0].row, maxR = comp[0].row;
          var compKeySet = {};
          for (var cpi = 0; cpi < comp.length; cpi++) {
            var cc = comp[cpi];
            if (cc.col < minC) minC = cc.col;
            if (cc.col > maxC) maxC = cc.col;
            if (cc.row < minR) minR = cc.row;
            if (cc.row > maxR) maxR = cc.row;
            compKeySet[cc.col + ',' + cc.row] = true;
          }
          var grpCells = [];
          for (var gci = 0; gci < comp.length; gci++) {
            var gc = comp[gci];
            var gcSpan = gc.spanCols || 1;
            grpCells.push({
              col: gc.col,
              row: gc.row,
              ox: (gc.col - minC) * ts,
              oy: (gc.row - minR) * ts,
              w: ts,
              h: ts,
              spanCols: gcSpan,
              isSpanPart: Boolean(gc.isSpanPart),
              ref: gc.ref,
              neighbors: {
                top: Boolean(compKeySet[gc.col + ',' + (gc.row - 1)]),
                bottom: Boolean(compKeySet[gc.col + ',' + (gc.row + 1)]),
                left: Boolean(compKeySet[(gc.col - 1) + ',' + gc.row]),
                right: Boolean(compKeySet[(gc.col + 1) + ',' + gc.row]),
                spanRight: Boolean(compKeySet[(gc.col + gcSpan) + ',' + gc.row])
              }
            });
          }
          var grpW = (maxC - minC + 1) * ts;
          var grpH = (maxR - minR + 1) * ts;
          var grpBaseX = minC * ts;
          var grpBaseY = minR * ts;
          var grpDistPx = seed.distCells * ts;
          var grpMinX = seed.dirMode === 'horizontal'
            ? (seed.rawDir === 'left' ? Math.max(0, grpBaseX - grpDistPx) : grpBaseX)
            : grpBaseX;
          var grpMaxX = seed.dirMode === 'horizontal'
            ? (seed.rawDir === 'left' ? grpBaseX : Math.min(state.levelLength - grpW, grpBaseX + grpDistPx))
            : grpBaseX;
          var grpMinY = seed.dirMode === 'vertical'
            ? Math.max(Math.min(grpBaseY, ts * 0.5), grpBaseY - grpDistPx)
            : grpBaseY;
          var grpMaxY = seed.dirMode === 'vertical'
            ? Math.max(grpMinY, Math.min(H - grpH, grpBaseY))
            : grpBaseY;
          var grpStartX = clampNum(grpBaseX, grpMinX, grpMaxX);
          var grpStartY = clampNum(grpBaseY, grpMinY, grpMaxY);
          var grpInitDir = (seed.dirMode === 'horizontal' && seed.rawDir === 'left') || seed.dirMode === 'vertical' ? -1 : 1;
          state.movingPlatforms.push({
            id: 'mpg-' + minC + ',' + minR,
            col: minC,
            row: minR,
            x: grpStartX,
            y: grpStartY,
            prevX: grpStartX,
            prevY: grpStartY,
            dx: 0,
            dy: 0,
            vx: seed.dirMode === 'horizontal' ? (grpInitDir * seed.speed) : 0,
            w: grpW,
            h: grpH,
            baseX: grpBaseX,
            baseY: grpBaseY,
            minX: grpMinX,
            maxX: grpMaxX,
            minY: grpMinY,
            maxY: grpMaxY,
            direction: seed.dirMode,
            speed: seed.speed,
            dir: grpInitDir,
            ref: seed.ref,
            cells: grpCells
          });
        }

        // Constrain rolling boulder trajectories by solid walls along their row
        for (var obi = 0; obi < platObstacles.length; obi++) {
          var obItem = platObstacles[obi];
          if (obItem.hazardType === 'rolling_boulder') {
            var leftWallX = 0;
            for (var lc = obItem.col - 1; lc >= 0; lc--) {
              if (state.solidMap[lc + ',' + obItem.row]) {
                leftWallX = (lc + 1) * ts + 2;
                break;
              }
            }
            var rightWallX = state.levelLength - obItem.w;
            for (var rc = obItem.col + 1; rc < cols; rc++) {
              if (state.solidMap[rc + ',' + obItem.row]) {
                rightWallX = rc * ts - obItem.w - 2;
                break;
              }
            }
            obItem.minX = Math.max(leftWallX, obItem.baseX - obItem.rollSpanPx);
            obItem.maxX = Math.min(rightWallX, obItem.baseX + obItem.rollSpanPx);
            if (obItem.maxX < obItem.minX) obItem.maxX = obItem.minX;
          }
        }

        var RUNTIME_ENEMY_ALIASES = {
          'slime-patrol': 'slime',
          'dog': 'guard-dog',
          'dragon': 'mini-dragon',
          'forest': 'forest-monster',
          'griffin': 'sky-griffin'
        };
        function resolveRuntimeEnemyKey(ref) {
          var raw = ref && ref.indexOf('preset:enemy:') === 0 ? ref.slice('preset:enemy:'.length) : '';
          return RUNTIME_ENEMY_ALIASES[raw] || raw;
        }
        function buildBuiltinPresetFrames(enKey) {
          if (!enKey) return null;
          return {
            idle: ['preset:enemy-frame:' + enKey + ':idle'],
            run: [
              'preset:enemy-frame:' + enKey + ':move_1',
              'preset:enemy-frame:' + enKey + ':move_2',
              'preset:enemy-frame:' + enKey + ':move_3',
              'preset:enemy-frame:' + enKey + ':move_2'
            ],
            attack: ['preset:enemy-frame:' + enKey + ':attack'],
            hit: ['preset:enemy-frame:' + enKey + ':hit'],
            death: ['preset:enemy-frame:' + enKey + ':death']
          };
        }
        var BUILTIN_ENEMY_DEFAULTS = {
          slime: { name: 'Лесной слизень', tier: 'normal', canFly: false, hp: 1, speed: 78, damage: 1, detectRadius: 150, attackRange: 38, attackType: 'contact', behavior: 'patrol', patrolSpan: 130, attackCooldown: 1.0, rewardPoints: 25 },
          bat: { name: 'Летучая мышь', tier: 'normal', canFly: true, hp: 1, speed: 118, damage: 1, detectRadius: 245, attackRange: 54, attackType: 'melee', behavior: 'fly', patrolSpan: 180, attackCooldown: 1.2, rewardPoints: 30 },
          'guard-dog': { name: 'Злая механическая собака', tier: 'normal', canFly: false, hp: 2, speed: 112, damage: 1, detectRadius: 215, attackRange: 54, attackType: 'melee', behavior: 'guard', patrolSpan: 140, attackCooldown: 1.05, rewardPoints: 35 },
          spark: { name: 'Кибер-искра', tier: 'normal', canFly: false, hp: 1, speed: 128, damage: 1, detectRadius: 210, attackRange: 44, attackType: 'melee', behavior: 'chase', patrolSpan: 150, attackCooldown: 1.0, rewardPoints: 30 },
          golem: { name: 'Каменный голем', tier: 'elite', canFly: false, hp: 3, speed: 70, damage: 1, detectRadius: 200, attackRange: 58, attackType: 'melee', behavior: 'guard', patrolSpan: 110, attackCooldown: 1.4, rewardPoints: 60 },
          'forest-monster': { name: 'Лесной монстр', tier: 'elite', canFly: false, hp: 3, speed: 84, damage: 1, detectRadius: 215, attackRange: 56, attackType: 'melee', behavior: 'guard', patrolSpan: 135, attackCooldown: 1.3, rewardPoints: 55 },
          bot: { name: 'Робот-страж', tier: 'elite', canFly: false, hp: 2, speed: 84, damage: 1, detectRadius: 310, attackRange: 270, attackType: 'ranged', behavior: 'ranged', patrolSpan: 145, attackCooldown: 1.85, rewardPoints: 50, projectileColor: '#38BDF8' },
          drone: { name: 'Патрульный дрон', tier: 'elite', canFly: true, hp: 2, speed: 112, damage: 1, detectRadius: 280, attackRange: 230, attackType: 'ranged', behavior: 'ranged', patrolSpan: 170, attackCooldown: 2.0, rewardPoints: 50, projectileColor: '#F43F5E' },
          crab: { name: 'Коралловый краб', tier: 'elite', canFly: false, hp: 2, speed: 96, damage: 1, detectRadius: 190, attackRange: 50, attackType: 'melee', behavior: 'chase', patrolSpan: 140, attackCooldown: 1.15, rewardPoints: 45 },
          ghost: { name: 'Ледяной дух', tier: 'elite', canFly: true, hp: 2, speed: 95, damage: 1, detectRadius: 240, attackRange: 210, attackType: 'ranged', behavior: 'fly', patrolSpan: 170, attackCooldown: 2.1, rewardPoints: 50, projectileColor: '#67E8F9' },
          beetle: { name: 'Рогатый жук', tier: 'elite', canFly: false, hp: 2, speed: 108, damage: 1, detectRadius: 215, attackRange: 46, attackType: 'melee', behavior: 'chase', patrolSpan: 160, attackCooldown: 1.15, rewardPoints: 45 },
          'mini-dragon': { name: 'Маленький дракон', tier: 'elite', canFly: true, hp: 3, speed: 108, damage: 1, detectRadius: 270, attackRange: 225, attackType: 'ranged', behavior: 'fly', patrolSpan: 185, attackCooldown: 1.7, rewardPoints: 65, projectileColor: '#F97316' },
          'sky-griffin': { name: 'Небесный грифон', tier: 'elite', canFly: true, hp: 2, speed: 122, damage: 1, detectRadius: 255, attackRange: 64, attackType: 'melee', behavior: 'fly', patrolSpan: 185, attackCooldown: 1.25, rewardPoints: 60 },
          'boss-forest': { name: 'Король Шипов', tier: 'boss', canFly: false, hp: 8, speed: 96, damage: 1, detectRadius: 340, attackRange: 260, attackType: 'ranged', behavior: 'chase', patrolSpan: 240, attackCooldown: 1.6, rewardPoints: 150, bossPhaseThreshold: 0.5, projectileColor: '#F97316' },
          'boss-titan': { name: 'Древний Титан', tier: 'boss', canFly: false, hp: 10, speed: 86, damage: 1, detectRadius: 360, attackRange: 250, attackType: 'melee', behavior: 'guard', patrolSpan: 220, attackCooldown: 1.5, rewardPoints: 200, bossPhaseThreshold: 0.5, projectileColor: '#38BDF8' },
          'boss-cyberlord': { name: 'Кибер-Повелитель', tier: 'boss', canFly: false, hp: 9, speed: 108, damage: 1, detectRadius: 380, attackRange: 330, attackType: 'ranged', behavior: 'ranged', patrolSpan: 250, attackCooldown: 1.4, rewardPoints: 200, bossPhaseThreshold: 0.5, projectileColor: '#22D3EE' }
        };

        var platEnemies = [];
        for (var pei = 0; pei < pendingEnemies.length; pei++) {
          var pe = pendingEnemies[pei];
          var es = objSettings[pe.ref] || {};
          var esCfg = es.enemyConfig || {};
          var cellCfg = pe.enemyConfig || {};
          var enKey = resolveRuntimeEnemyKey(pe.ref);
          var baseDef = BUILTIN_ENEMY_DEFAULTS[enKey] || {
            name: es.title || 'Враг',
            tier: pe.ref.indexOf('boss') !== -1 ? 'boss' : 'normal',
            canFly: false,
            hp: 1,
            speed: 88,
            damage: 1,
            detectRadius: 200,
            attackRange: 48,
            attackType: 'contact',
            behavior: 'patrol',
            patrolSpan: 135,
            attackCooldown: 1.2,
            rewardPoints: 25
          };
          var tierVal = cellCfg.tier || esCfg.tier || baseDef.tier || 'normal';
          var behavior = cellCfg.behavior || esCfg.behavior || es.behavior || lvl.enemyBehavior || baseDef.behavior || 'patrol';
          var isBuiltin = Boolean(BUILTIN_ENEMY_DEFAULTS[enKey]);
          var canFly = isBuiltin ? Boolean(baseDef.canFly) : (behavior === 'fly');
          if (!canFly && behavior === 'fly') {
            behavior = 'chase';
          }
          var attackType = cellCfg.attackType || esCfg.attackType || (behavior === 'ranged' ? 'ranged' : baseDef.attackType) || 'contact';
          var hpCap = tierVal === 'boss' ? 30 : 12;
          var hpVal = Math.max(1, Math.min(hpCap, Number(cellCfg.hp || esCfg.hp || baseDef.hp) || 1));
          var speedVal = Math.max(20, Math.min(260, Number(cellCfg.speed || esCfg.speed || baseDef.speed) || 85));
          var dmgVal = Math.max(1, Math.min(3, Number(cellCfg.damage || esCfg.damage || baseDef.damage) || 1));
          var detectR = Math.max(60, Math.min(540, Number(cellCfg.detectRadius || esCfg.detectRadius || baseDef.detectRadius) || 200));
          var atkR = Math.max(32, Math.min(460, Number(cellCfg.attackRange || esCfg.attackRange || baseDef.attackRange) || 48));
          var patrolSpanPx = Math.max(40, Math.min(560, Number(cellCfg.patrolSpan || esCfg.patrolSpan || baseDef.patrolSpan) || 135));
          var atkCd = Math.max(0.5, Math.min(5, Number(cellCfg.attackCooldown || esCfg.attackCooldown || baseDef.attackCooldown) || 1.4));
          var rewardPts = typeof cellCfg.rewardPoints === 'number'
            ? Math.max(0, cellCfg.rewardPoints)
            : typeof esCfg.rewardPoints === 'number'
              ? Math.max(0, esCfg.rewardPoints)
              : (Number(baseDef.rewardPoints) || (tierVal === 'boss' ? 150 : tierVal === 'elite' ? 50 : 25));
          var maxSideCols = Math.max(1, Math.round((patrolSpanPx * 0.5) / ts));

          var leftC = pe.col;
          var rightC = pe.col;
          if (behavior === 'fly' || canFly) {
            leftC = Math.max(0, pe.col - maxSideCols);
            rightC = Math.min(cols - 1, pe.col + maxSideCols);
          } else {
            while (leftC > 0 && state.solidMap[(leftC - 1) + ',' + (pe.row + 1)] && !state.solidMap[(leftC - 1) + ',' + pe.row] && (pe.col - leftC) < maxSideCols) {
              leftC -= 1;
            }
            while (rightC < cols - 1 && state.solidMap[(rightC + 1) + ',' + (pe.row + 1)] && !state.solidMap[(rightC + 1) + ',' + pe.row] && (rightC - pe.col) < maxSideCols) {
              rightC += 1;
            }
          }
          var enSize = tierVal === 'boss' ? Math.round(ts * 2.16) : tierVal === 'elite' ? Math.round(ts * 1.65) : Math.round(ts * 1.46);
          var baseFootY = (pe.row + 1) * ts;
          var startX = (pe.col + 0.5) * ts - enSize * 0.5;
          var rawStartY = baseFootY - enSize;
          var hoverBaseY = canFly
            ? Math.max(24, rawStartY - (state.solidMap[pe.col + ',' + (pe.row + 1)] ? Math.round(ts * 0.45) : Math.round(ts * 0.2)))
            : rawStartY;
          var startY = canFly ? hoverBaseY : rawStartY;
          platEnemies.push({
            id: 'enm-' + pe.col + '-' + pe.row + '-' + pei,
            canDefeat: cellCfg.canDefeat !== false && esCfg.canDefeat !== false && hpVal > 0,
            baseX: startX,
            baseY: startY,
            hoverBaseY: hoverBaseY,
            minY: Math.max(20, hoverBaseY - ts * 2.4),
            maxY: Math.min(H - enSize - 8, rawStartY + Math.round(ts * 0.5)),
            x: startX,
            y: startY,
            minX: leftC * ts,
            maxX: Math.max(leftC * ts, (rightC + 1) * ts - enSize),
            w: enSize,
            h: enSize,
            ref: pe.ref,
            name: cellCfg.name || esCfg.name || es.title || baseDef.name || 'Враг',
            tier: tierVal,
            canFly: canFly,
            behavior: behavior,
            attackType: attackType,
            hp: hpVal,
            maxHp: hpVal,
            speed: speedVal,
            damage: dmgVal,
            detectRadius: detectR,
            attackRange: atkR,
            patrolSpan: patrolSpanPx,
            attackCooldown: atkCd,
            rewardPoints: rewardPts,
            bossPhaseThreshold: Number(cellCfg.bossPhaseThreshold || esCfg.bossPhaseThreshold || baseDef.bossPhaseThreshold) || 0.5,
            bossState: 'patrol',
            bossBurstTimer: 0,
            projectileColor: cellCfg.projectileColor || esCfg.projectileColor || baseDef.projectileColor || '#38BDF8',
            customFrames: cellCfg.customFrames || esCfg.customFrames || null,
            presetFrames: isBuiltin ? buildBuiltinPresetFrames(enKey) : null,
            dir: (pei % 2 === 0 ? 1 : -1),
            facing: (pei % 2 === 0 ? 1 : -1),
            lastDx: 0,
            lastDy: 0,
            moveAnimTime: (pei % 4) * 0.25,
            idleAnimTime: (pei % 4) * 0.35,
            attackTimer: 0.4 + (pei % 3) * 0.25,
            windupTimer: 0,
            attackAnimTimer: 0,
            hitFlashTimer: 0,
            dying: false,
            deathTimer: 0,
            dead: false,
            effect: es.effect || 'lose_life'
          });
        }

        state.isGrounded = Boolean(state.solidMap[spCol + ',' + (spRow + 1)]);
        state.standingPlatformId = state.isGrounded ? ('tile:' + spCol + ',' + (spRow + 1)) : '';
        if (!state.isGrounded) {
          for (var mpi = 0; mpi < state.movingPlatforms.length; mpi++) {
            var mpInit = state.movingPlatforms[mpi];
            var mpSpawnHit = (mpInit.col === spCol && mpInit.row === spRow + 1);
            if (!mpSpawnHit && mpInit.cells && mpInit.cells.length) {
              for (var mciInit = 0; mciInit < mpInit.cells.length; mciInit++) {
                var mCellInit = mpInit.cells[mciInit];
                var mSpanInit = mCellInit.isSpanPart ? 1 : Math.max(1, mCellInit.spanCols || 1);
                if (mCellInit.row === spRow + 1 && spCol >= mCellInit.col && spCol < mCellInit.col + mSpanInit) {
                  mpSpawnHit = true;
                  break;
                }
              }
            }
            if (mpSpawnHit) {
              state.isGrounded = true;
              state.ridingPlatformId = mpInit.id;
              state.standingPlatformId = 'mp:' + mpInit.id;
              state.ridingPlatformVx = mpInit.direction === 'horizontal' ? (Number(mpInit.vx) || 0) : 0;
              break;
            }
          }
        }
        state.physicsDebugLog = [];
        state.lastSupportLossEvent = null;
        state.lastFallFramesSnapshot = null;
        state.lastHeroSpriteRect = null;
        state.scrollX = clampNum(state.playerX - W * 0.36, 0, Math.max(0, state.levelLength - W));
        state.bgOffset = state.scrollX * 0.25;
        state.obstacles = platObstacles;
        state.items = platItems;
        state.enemies = platEnemies;
        var reqPlatKeys = 0;
        for (var pki = 0; pki < platItems.length; pki++) {
          if (platItems[pki] && platItems[pki].effect === 'unlock_door') reqPlatKeys += 1;
        }
        state.keysRequiredCount = reqPlatKeys;
        var platDefeatable = 0;
        for (var pdi = 0; pdi < platEnemies.length; pdi++) {
          if (platEnemies[pdi] && platEnemies[pdi].canDefeat !== false) platDefeatable += 1;
        }
        state.defeatableEnemyTotal = platDefeatable;
        state.checkpointsTotal = state.checkpoints.length;
        return;
      }

      // Auto-runner legacy level generation (preserved 100%)
      var speed = SPEED_MAP[lvl.speedPreset] || 340;
      var duration = lvl.durationSeconds || 26;
      var totalDist = Math.round(speed * duration);
      state.levelLength = Math.max(2400, totalDist);
      state.playerX = PLAYER_X;
      state.playerY = GROUND_Y;
      state.isGrounded = true;

      var obsRefs = (lvl.obstacleRefs && lvl.obstacleRefs.length) ? lvl.obstacleRefs : ['preset:obs:forest-roots'];
      var colRefs = (lvl.collectibleRefs && lvl.collectibleRefs.length) ? lvl.collectibleRefs : ['preset:col:forest-berry'];
      var enemyRefs = (lvl.enemyRefs && lvl.enemyRefs.length) ? lvl.enemyRefs : [];

      var minSafeGap = lvl.density === 'high' ? Math.max(330, speed * 0.98) : lvl.density === 'low' ? Math.max(520, speed * 1.45) : Math.max(410, speed * 1.18);

      var obstacles = [];
      var items = [];
      var enemies = [];
      var cursor = 680;
      var patternStep = 0;

      while (cursor < state.levelLength - 460) {
        var obsRef = obsRefs[patternStep % obsRefs.length];
        var colRef = colRefs[patternStep % colRefs.length];
        var pType = lvl.pattern || 'classic';

        if (pType === 'waves' && patternStep % 3 === 1) {
          for (var a = 0; a < 3; a++) {
            items.push(makeCollectible(cursor + a * 68, GROUND_Y - 72 - (a === 1 ? 44 : 0), colRef));
          }
          cursor += minSafeGap * 0.85;
        } else {
          obstacles.push(makeObstacle(cursor, GROUND_Y - 58, 58, 58, obsRef));
          if (patternStep % 2 === 0) {
            items.push(makeCollectible(cursor + 2, GROUND_Y - 148, colRef));
          } else {
            items.push(makeCollectible(cursor - 135, GROUND_Y - 54, colRef));
          }
          cursor += minSafeGap + ((patternStep % 3) * 45);
        }
        patternStep += 1;
      }

      var minNeeded = Math.max(5, Number(pg.targetCount || rules.goalTargetCount) || 5);
      var extraCursor = 420;
      while (items.length < minNeeded && extraCursor < state.levelLength - 320) {
        var extraCol = colRefs[items.length % colRefs.length];
        items.push(makeCollectible(extraCursor, GROUND_Y - 96, extraCol));
        extraCursor += 260;
      }

      if (enemyRefs.length > 0) {
        var enemyCount = enemyRefs.length === 1
          ? (lvl.density === 'low' ? 1 : 2)
          : Math.min(5, enemyRefs.length);
        for (var eIdx = 0; eIdx < enemyCount; eIdx++) {
          var eRef = enemyRefs[eIdx % enemyRefs.length];
          var es = objSettings[eRef] || {};
          var eFrac = enemyCount === 1 ? 0.54 : (0.28 + (eIdx / enemyCount) * 0.6);
          var eX = Math.round(state.levelLength * eFrac);
          var behavior = es.behavior || lvl.enemyBehavior || (
            (eRef.indexOf('drone') !== -1 || eRef.indexOf('ghost') !== -1 || eRef.indexOf('bat') !== -1)
              ? 'fly'
              : (eRef.indexOf('crab') !== -1 || eRef.indexOf('bot') !== -1 || eRef.indexOf('golem') !== -1)
                ? 'guard'
                : 'patrol'
          );
          var autoEnemyKey = eRef.indexOf('preset:enemy:') === 0 ? eRef.slice('preset:enemy:'.length) : '';
          var autoCanFly = behavior === 'fly' || eRef.indexOf('drone') !== -1 || eRef.indexOf('ghost') !== -1 || eRef.indexOf('bat') !== -1 || eRef.indexOf('dragon') !== -1 || eRef.indexOf('griffin') !== -1;
          enemies.push({
            id: 'auto-enm-' + eIdx,
            canDefeat: false,
            baseX: eX,
            x: eX,
            y: behavior === 'fly' ? GROUND_Y - 130 : GROUND_Y - 70,
            w: 70,
            h: 70,
            ref: eRef,
            canFly: autoCanFly,
            behavior: behavior,
            moveAnimTime: (eIdx % 4) * 0.25,
            idleAnimTime: (eIdx % 4) * 0.35,
            attackAnimTimer: 0,
            presetFrames: autoEnemyKey ? {
              idle: ['preset:enemy-frame:' + autoEnemyKey + ':idle'],
              run: [
                'preset:enemy-frame:' + autoEnemyKey + ':move_1',
                'preset:enemy-frame:' + autoEnemyKey + ':move_2',
                'preset:enemy-frame:' + autoEnemyKey + ':move_3',
                'preset:enemy-frame:' + autoEnemyKey + ':move_2'
              ],
              attack: ['preset:enemy-frame:' + autoEnemyKey + ':attack'],
              hit: ['preset:enemy-frame:' + autoEnemyKey + ':hit'],
              death: ['preset:enemy-frame:' + autoEnemyKey + ':death']
            } : null,
            effect: es.effect || 'lose_life'
          });
        }
      }

      state.obstacles = obstacles;
      state.items = items;
      state.enemies = enemies;
      var reqKeys = 0;
      for (var ki = 0; ki < state.items.length; ki++) {
        if (state.items[ki] && state.items[ki].effect === 'unlock_door') reqKeys += 1;
      }
      state.keysRequiredCount = reqKeys;
      state.defeatableEnemyTotal = 0;
      state.checkpointsTotal = 0;
    }

    function currentLevel() {
      return projectConfig.levels[state.levelIndex] || projectConfig.levels[0];
    }

    buildLevelEntities(currentLevel());

    function notifyState() {
      var lvl = currentLevel();
      var rules = getRules();
      var pg = getLevelPrimaryGoal(lvl, rules);
      var gp = getHeroGameplay();
      var missionEval = evaluateMissionStatus();
      var mc = missionEval.mc;
      var aliveBoss = null;
      for (var bi = 0; bi < state.enemies.length; bi++) {
        if (!state.enemies[bi].dead && !state.enemies[bi].dying && state.enemies[bi].tier === 'boss') {
          aliveBoss = state.enemies[bi];
          break;
        }
      }
      var prog = state.gameplayMode === 'platformer'
        ? Math.min(1, state.playerX / Math.max(1, state.levelLength))
        : Math.min(1, state.scrollX / Math.max(1, state.levelLength));
      var colSnapCur = mc.collectObjectRef
        ? (state.collectedByRef[mc.collectObjectRef] || 0)
        : state.collectedCount;
      var goalTargetVal = mc.collectCount > 0
        ? mc.collectCount
        : (mc.enemyGoalMode === 'count' && mc.defeatEnemyCount > 0)
          ? mc.defeatEnemyCount
          : (mc.enemyGoalMode === 'all' && state.defeatableEnemyTotal > 0)
            ? state.defeatableEnemyTotal
            : (mc.activateAllCheckpoints && missionEval.checkpointsTotal > 0)
              ? missionEval.checkpointsTotal
              : 1;
      var goalCurrentVal = mc.collectCount > 0
        ? colSnapCur
        : (mc.enemyGoalMode === 'count' || mc.enemyGoalMode === 'all')
          ? (state.defeatedEnemyCount || 0)
          : mc.activateAllCheckpoints
            ? missionEval.checkpointsActivated
            : mc.defeatBoss
              ? (state.bossDefeated || !aliveBoss ? 1 : 0)
              : (state.mode === 'levelComplete' || state.mode === 'victory' ? 1 : 0);
      var goalAchievedVal = missionEval.subtaskCount > 0
        ? missionEval.allSubtasksDone
        : (state.mode === 'levelComplete' || state.mode === 'victory');
      onStateChange({
        mode: state.mode,
        gameplayMode: state.gameplayMode,
        animState: state.animState,
        isGrounded: state.isGrounded,
        isAttacking: Boolean((state.attackAnimTimer || 0) > 0 || state.animState === 'attack'),
        isHit: Boolean((state.hitAnimTimer || 0) > 0 || state.animState === 'hit'),
        isDead: Boolean(state.isDead || state.lives <= 0 || state.animState === 'death'),
        facing: state.facing,
        hasHeroAttack: Boolean(gp.hasMelee || gp.hasRanged || hasHeroAttackPose()),
        hasBoss: Boolean(aliveBoss),
        bossName: aliveBoss ? aliveBoss.name : '',
        bossHp: aliveBoss ? aliveBoss.hp : 0,
        bossMaxHp: aliveBoss ? aliveBoss.maxHp : 0,
        levelIndex: state.levelIndex,
        totalLevels: projectConfig.levels.length,
        levelName: lvl.name,
        score: state.score,
        lives: state.lives,
        maxLives: state.maxLives,
        progress: prog,
        collectedCount: state.collectedCount,
        coinsCount: state.coinsCount,
        totalCoinsCount: state.totalCoinsCount,
        bonusPoints: state.bonusPoints,
        earnedStar: state.earnedStar,
        bonusGoalsResults: state.bonusGoalsResults || [],
        primaryGoalLabel: pg.label || mc.label || '',
        goalType: pg.type || 'portal',
        goalCurrent: goalCurrentVal,
        goalTarget: goalTargetVal,
        goalAchieved: goalAchievedVal,
        missionTasks: missionEval.tasks,
        defeatedEnemyCount: state.defeatedEnemyCount || 0,
        defeatableEnemyTotal: state.defeatableEnemyTotal || 0,
        bossDefeated: Boolean(state.bossDefeated),
        checkpointsActivated: missionEval.checkpointsActivated,
        checkpointsTotal: missionEval.checkpointsTotal,
        allSubtasksDone: missionEval.allSubtasksDone,
        portalUnlocked: missionEval.portalUnlocked,
        missionToastText: (state.missionToastTimer > 0 && state.missionToastText) ? state.missionToastText : '',
        collectTargetTitle: mc.collectTargetTitle || '',
        portalHintText: state.portalHintTimer > 0 ? state.portalHintText : '',
        timeRemaining: state.timeRemaining,
        timeElapsed: Math.round(state.timeElapsed),
        timeUp: state.timeUp,
        levelCompleteReason: state.levelCompleteReason,
        heroMoved: Boolean(state.hasMoved),
        heroJumped: Boolean(state.hasJumped),
        attackCount: state.attackCount || 0,
        enemyHitCount: state.enemyHitCount || 0,
        energyBoostSec: Math.max(0, Number((state.energyBoostTimer || 0).toFixed(1))),
        keysCollectedCount: state.keysCollectedCount || 0,
        keysRequiredCount: state.keysRequiredCount || 0,
        checkpointActive: Boolean(state.activeCheckpointId),
        checkpointToast: state.checkpointToastTimer > 0 ? state.checkpointToastText : '',
        portalTransitionActive: Boolean(state.portalTransition && state.portalTransition.active),
        checkpointSnapshot: state.checkpointSnapshot || null
      });
    }

    function getActiveSpriteMetrics(lvl) {
      var isPlat = isPlatformerLevel(lvl);
      var gp = getHeroGameplay();
      var ts = Math.max(20, state.tileSize || 45);
      var charScale = clampNum(Number((projectConfig.character && projectConfig.character.scale) || 1), 0.6, 1.8);
      var platTargetH = Math.round(clampNum(ts * gp.heightCells * 1.06 * charScale, Math.round(ts * 0.95), 240));
      var platMaxW = Math.round(clampNum(ts * gp.widthCells * 1.48 * charScale, Math.round(ts * 0.7), 240));
      var pMaxW = isPlat ? platMaxW : 118 * charScale;
      var pTargetH = isPlat ? platTargetH : 115 * charScale;
      var physWScale = clampNum(charScale, 0.85, 1.15);
      var hitWPlat = Math.round(clampNum(ts * gp.widthCells * physWScale, Math.round(ts * 0.48), Math.round(ts * 0.78)));
      var hitHPlat = Math.round(clampNum(ts * gp.heightCells * charScale, Math.round(ts * 0.9), Math.round(ts * 2.4)));
      var supportHalfPlat = Math.min(Math.floor(hitWPlat * 0.46), Math.max(10, Math.round(hitWPlat * 0.40)));
      if (isPlat) {
        return {
          pMaxW: pMaxW,
          pTargetH: pTargetH,
          hitW: hitWPlat,
          hitH: hitHPlat,
          supportHalf: supportHalfPlat
        };
      }
      var poses = (projectConfig.character && projectConfig.character.poses) || {};
      var runFrames = (projectConfig.character && projectConfig.character.runFrames) || null;
      var idleFrames = (projectConfig.character && projectConfig.character.idleFrames) || null;
      var jumpFrames = (projectConfig.character && projectConfig.character.jumpFrames) || null;
      var fallFrames = (projectConfig.character && projectConfig.character.fallFrames) || null;
      var sampleRef = poses.idle || (idleFrames && idleFrames[0]) || (runFrames && runFrames[0]) || poses.runA || (jumpFrames && jumpFrames[0]) || (fallFrames && fallFrames[0]) || '';
      var sImg = sampleRef ? getImg(sampleRef) : null;
      if (sImg && sImg.complete && sImg.naturalWidth > 0) {
        var b = getSpriteContentBounds(sImg);
        if (b && b.w > 0 && b.h > 0) {
          var effPMaxW = Math.max(8, pMaxW);
          var drawScale = Math.min(effPMaxW / b.w, Math.max(8, pTargetH) / b.h);
          var visW = b.w * drawScale;
          var visH = b.h * drawScale;
          var runnerHitW = visW * 0.64;
          return {
            pMaxW: pMaxW,
            pTargetH: pTargetH,
            hitW: runnerHitW,
            hitH: visH * 0.82,
            supportHalf: Math.min(Math.floor(runnerHitW * 0.46), Math.max(10, Math.round(runnerHitW * 0.40)))
          };
        }
      }
      var fallbackW = 68 * charScale;
      var fallbackH = 92 * charScale;
      var fallbackHitW = fallbackW * 0.64;
      return {
        pMaxW: pMaxW,
        pTargetH: pTargetH,
        hitW: fallbackHitW,
        hitH: fallbackH * 0.82,
        supportHalf: Math.min(Math.floor(fallbackHitW * 0.46), Math.max(10, Math.round(fallbackHitW * 0.40)))
      };
    }

    function getPlayerHitbox() {
      var lvl = currentLevel();
      var m = getActiveSpriteMetrics(lvl);
      var baseX = state.gameplayMode === 'platformer' ? state.playerX : PLAYER_X;
      return {
        x: baseX - m.hitW * 0.5,
        y: state.playerY - m.hitH,
        w: m.hitW,
        h: m.hitH
      };
    }

    function getPlayerFootSupportBox(metricsOpt) {
      var lvl = currentLevel();
      var m = metricsOpt || getActiveSpriteMetrics(lvl);
      var baseX = state.gameplayMode === 'platformer' ? state.playerX : PLAYER_X;
      var supportHalf = typeof m.supportHalf === 'number'
        ? m.supportHalf
        : Math.min(Math.floor(m.hitW * 0.46), Math.max(10, Math.round(m.hitW * 0.40)));
      var supportH = 8;
      return {
        x: baseX - supportHalf,
        y: state.playerY - supportH,
        w: supportHalf * 2,
        h: supportH,
        halfW: supportHalf
      };
    }

    function getObstacleHitbox(ob, ox) {
      var hs = ob.hitboxScale || 1;
      var hw = Math.max(16, (ob.w - 20) * hs);
      var hh = Math.max(16, (ob.h - 12) * hs);
      return {
        x: ox + (ob.w - hw) / 2,
        y: ob.y + (ob.h - hh),
        w: hw,
        h: hh
      };
    }

    function getEnemyHitbox(en, ex) {
      var ew = Math.max(24, en.w || 56);
      var eh = Math.max(24, en.h || 56);
      var isFlyer = Boolean(en.canFly || en.behavior === 'fly');
      var isBoss = en.tier === 'boss';
      var padX = isFlyer ? Math.round(ew * 0.16) : Math.round(ew * 0.15);
      var padTop = isFlyer ? Math.round(eh * 0.20) : isBoss ? Math.round(eh * 0.12) : Math.round(eh * 0.17);
      var padBot = isFlyer ? Math.round(eh * 0.18) : 4;
      return {
        x: ex + padX,
        y: en.y + padTop,
        w: Math.max(16, ew - padX * 2),
        h: Math.max(16, eh - padTop - padBot)
      };
    }

    function resolveMenuMusicId() {
      var a = projectConfig && projectConfig.audio;
      if (!a) return 'calm';
      if (a.menuMusicId === 'none') return 'none';
      return a.menuMusicId || 'calm';
    }

    function resolveGameplayMusicId() {
      var a = projectConfig && projectConfig.audio;
      if (!a) return 'adventure';
      if (a.gameplayMusicId === 'none') return 'none';
      return a.gameplayMusicId || 'adventure';
    }

    function startNonLevelMusic(forceUnlock) {
      if (destroyed) return;
      audio.stopAtmosphere();
      if (forceUnlock) audioSessionUnlocked = true;
      if (prototypeMode || !projectConfig.audio || !projectConfig.audio.enabled) return;
      if (!audioSessionUnlocked) return;
      audio.startMusic(resolveMenuMusicId());
    }

    function startGameplayMusic() {
      if (destroyed) return;
      audioSessionUnlocked = true;
      if (prototypeMode || !projectConfig.audio || !projectConfig.audio.enabled) return;
      audio.startMusic(resolveGameplayMusicId());
      audio.startAtmosphere(projectConfig.audio.atmosphereId || 'none');
    }

    function tryStartMenuAudio() {
      if (destroyed || state.mode === 'playing') return;
      startNonLevelMusic(true);
    }

    function unlockAudio() {
      if (destroyed) return;
      audioSessionUnlocked = true;
      if (prototypeMode || !projectConfig.audio || !projectConfig.audio.enabled) return;
      if (state.mode === 'playing') {
        if (audio.getActiveMusicId && audio.getActiveMusicId() !== resolveGameplayMusicId()) {
          startGameplayMusic();
        } else if (audio.unlockAudio) {
          audio.unlockAudio();
        }
      } else {
        tryStartMenuAudio();
      }
    }

    function triggerJump() {
      if (state.mode !== 'playing' || state.isDead || state.lives <= 0) return;
      var lvl = currentLevel();
      if (isPlatformerLevel(lvl) && lvl.tilemap && lvl.tilemap.disableJump) {
        return;
      }
      var canCoyoteJump = isPlatformerLevel(lvl) && !state.isGrounded && (state.coyoteTimer || 0) > 0 && state.playerVy >= 0;
      if (!state.isGrounded && !canCoyoteJump) {
        state.jumpBufferTimer = 0.09;
        return;
      }
      var gp = getHeroGameplay();
      var energyJumpBoost = (state.energyBoostTimer || 0) > 0 ? 1.08 : 1;
      if (isPlatformerLevel(lvl)) {
        var jumpVel = gp.jumpVelocityPxSec || (lvl.tilemap && lvl.tilemap.jumpVelocityPxSec) || Math.abs(JUMP_MAP[lvl.jumpPreset] || 710);
        var jumpMult = 1;
        var isStickyJump = state.standingPlatformType === 'sticky' || (canCoyoteJump && state.coyoteSticky);
        if (isStickyJump) {
          var stickyCfgSrc = state.standingPlatformType === 'sticky' ? state.standingPlatformCfg : state.coyoteStickyCfg;
          var sInt = clampNum(Number((stickyCfgSrc && stickyCfgSrc.intensity) || 0.65), 0.2, 1);
          jumpMult = clampNum(1 - sInt * 0.22, 0.72, 0.92);
        }
        state.playerVy = -Math.abs(Number(jumpVel) || 710) * jumpMult * energyJumpBoost;
      } else {
        state.playerVy = (JUMP_MAP[lvl.jumpPreset] || -710) * energyJumpBoost;
      }
      var nextJumpCarryVx = 0;
      if (isPlatformerLevel(lvl) && state.ridingPlatformId) {
        for (var jmi = 0; jmi < state.movingPlatforms.length; jmi++) {
          var jumpMp = state.movingPlatforms[jmi];
          if (jumpMp.id === state.ridingPlatformId && jumpMp.direction === 'horizontal') {
            nextJumpCarryVx = Number(jumpMp.vx) || 0;
            break;
          }
        }
      } else if (canCoyoteJump) {
        nextJumpCarryVx = Number(state.coyoteCarryVx) || 0;
      }
      state.isGrounded = false;
      state.wasGrounded = false;
      state.ridingPlatformId = null;
      state.ridingPlatformVx = 0;
      state.jumpCarryVx = nextJumpCarryVx;
      state.coyoteTimer = 0;
      state.coyoteCarryVx = 0;
      state.coyoteSticky = false;
      state.coyoteStickyCfg = null;
      state.standingPlatformType = 'normal';
      state.standingPlatformCfg = null;
      state.jumpBufferTimer = 0;
      state.landTimer = 0;
      state.airAnimTimer = 0;
      state.animState = resolveHeroAnimState(isPlatformerLevel(lvl));
      var jumpWasFirst = !state.hasJumped;
      state.hasJumped = true;
      audio.playSfx('jump');
      if (jumpWasFirst) notifyState();
    }

    function triggerAttack() {
      if (state.mode !== 'playing' || state.isDead || state.lives <= 0) return;
      if ((state.hitAnimTimer || 0) > 0 || (state.attackAnimTimer || 0) > 0) return;
      var gp = getHeroGameplay();
      var hasVisualAttack = hasHeroAttackPose();
      if (!gp.hasMelee && !gp.hasRanged && !hasVisualAttack) return;
      if ((state.heroAttackCooldown || 0) > 0) return;
      var ss = getHeroSpriteSettings();
      var ts = state.tileSize || 45;
      var pBox = getPlayerHitbox();
      state.attackAnimTimer = ss.attackDurationSec;
      state.attackAnimClock = 0;
      state.heroAttackCooldown = Math.max(gp.attackCooldown || 0.45, ss.attackDurationSec);
      state.attackCount = (state.attackCount || 0) + 1;
      state.animState = 'attack';
      if (gp.hasMelee) {
        var meleeDuration = clampNum(ss.attackDurationSec, 0.16, 0.35);
        var meleeEffType = gp.meleeEffectType || 'sparks';
        var meleeEffColor = gp.meleeEffectColor || '#FACC15';
        state.heroSlashTimer = meleeDuration;
        var reachW = Math.round(ts * 1.45);
        var slashX = state.facing >= 0 ? (state.playerX + pBox.w * 0.2) : (state.playerX - pBox.w * 0.2 - reachW);
        var slashY = pBox.y + 2;
        var slashH = Math.max(28, pBox.h - 4);
        state.heroSlashBox = {
          x: slashX,
          y: slashY,
          w: reachW,
          h: slashH,
          damage: gp.attackDamage || 1,
          facing: state.facing,
          totalTimer: meleeDuration,
          effectType: meleeEffType,
          effectColor: meleeEffColor,
          hitIds: {}
        };
        if (meleeEffType !== 'none') {
          var mOriginX = slashX + (state.facing >= 0 ? reachW * 0.45 : reachW * 0.55);
          var mOriginY = slashY + slashH * 0.48;
          spawnMeleeEffectParticles(mOriginX, mOriginY, state.facing, meleeEffType, meleeEffColor, false);
        }
        if (gp.meleeSoundPreset !== 'none') {
          audio.playSfx('melee_attack', gp.meleeSoundPreset || 'melee-slash');
        }
      }
      if (gp.hasRanged) {
        var projX = state.gameplayMode === 'platformer' ? state.playerX : (state.scrollX + PLAYER_X);
        var projScale = clampNum(Number(gp.projectileSize) || 1, 0.5, 2.5);
        state.heroProjectiles.push({
          x: projX + state.facing * (pBox.w * 0.55),
          y: pBox.y + pBox.h * 0.45,
          vx: state.facing * 480,
          vy: 0,
          facing: state.facing,
          r: Math.max(5, Math.round(9 * projScale)),
          sizeScale: projScale,
          glow: gp.projectileGlow !== false,
          glowColor: gp.projectileGlowColor || gp.projectileColor || '#38BDF8',
          damage: gp.attackDamage || 1,
          color: gp.projectileColor || '#38BDF8',
          spriteRef: gp.projectileSpriteRef || '',
          life: 1.5
        });
        if (gp.projectileSoundPreset !== 'none') {
          audio.playSfx('shoot', gp.projectileSoundPreset || 'shoot-laser');
        }
      } else if (!gp.hasMelee) {
        if (gp.meleeSoundPreset !== 'none') {
          audio.playSfx('melee_attack', gp.meleeSoundPreset || 'melee-whoosh');
        }
      }
      notifyState();
    }

    function setControl(dir, active) {
      if (dir === 'left') state.touchLeft = Boolean(active);
      else if (dir === 'right') state.touchRight = Boolean(active);
    }

    function respawnAtCheckpoint(preserveHitState) {
      if (state.gameplayMode !== 'platformer') return;
      state.playerX = state.checkpointX || state.spawnX;
      state.playerY = state.checkpointY || state.spawnY;
      state.playerVx = 0;
      state.playerVy = 0;
      state.ridingPlatformId = null;
      state.ridingPlatformVx = 0;
      state.jumpCarryVx = 0;
      state.coyoteTimer = 0;
      state.coyoteCarryVx = 0;
      state.coyoteSticky = false;
      state.coyoteStickyCfg = null;
      state.standingPlatformType = 'normal';
      state.standingPlatformCfg = null;
      state.standingPlatformId = '';
      state.stickyHoldTimer = 0;
      state.jumpBufferTimer = 0;
      state.landTimer = 0;
      state.airAnimTimer = 0;
      // Restore breakable/disappearing platforms before validating support at respawn point
      for (var rbi = 0; rbi < state.solidTiles.length; rbi++) {
        var rbTile = state.solidTiles[rbi];
        if (rbTile && (rbTile.platformType === 'breakable' || rbTile.platformType === 'disappearing')) {
          rbTile.platState = 'intact';
          rbTile.isSolidActive = true;
          rbTile.stateTimer = 0;
        }
      }
      var tsResp = Math.max(20, state.tileSize || 45);
      var mResp = getActiveSpriteMetrics(currentLevel());
      var supHalfResp = typeof mResp.supportHalf === 'number' ? mResp.supportHalf : 14;
      var rMinC = Math.floor((state.playerX - supHalfResp) / tsResp);
      var rMaxC = Math.floor((state.playerX + supHalfResp - 0.01) / tsResp);
      var rRow = Math.round(state.playerY / tsResp);
      var hasSolidSupport = false;
      for (var rc = rMinC; rc <= rMaxC; rc++) {
        var sTile = state.solidMap[rc + ',' + rRow];
        if (sTile && sTile.isSolidActive !== false && !state.solidMap[rc + ',' + (rRow - 1)]) {
          if (Math.abs(state.playerY - rRow * tsResp) <= 4) {
            state.playerY = rRow * tsResp;
            state.standingPlatformId = 'tile:' + rc + ',' + rRow;
            state.standingPlatformType = sTile.platformType || 'normal';
            state.standingPlatformCfg = sTile.platformConfig || null;
            hasSolidSupport = true;
            break;
          }
        }
      }
      if (!hasSolidSupport) {
        for (var rmi = 0; rmi < state.movingPlatforms.length; rmi++) {
          var rMp = state.movingPlatforms[rmi];
          var rCells = (rMp.cells && rMp.cells.length) ? rMp.cells : [{ ox: 0, oy: 0, w: rMp.w, h: rMp.h }];
          for (var rmci = 0; rmci < rCells.length; rmci++) {
            var rCell = rCells[rmci];
            if (rCell.neighbors && rCell.neighbors.top) continue;
            var rx0 = rMp.x + (rCell.ox || 0);
            var rw0 = rCell.w || tsResp;
            var ry0 = rMp.y + (rCell.oy || 0);
            if (
              state.playerX + supHalfResp > rx0 &&
              state.playerX - supHalfResp < rx0 + rw0 &&
              Math.abs(state.playerY - ry0) <= 6
            ) {
              state.playerY = ry0;
              state.ridingPlatformId = rMp.id;
              state.standingPlatformId = 'mp:' + rMp.id;
              state.standingPlatformType = 'moving';
              hasSolidSupport = true;
              break;
            }
          }
          if (hasSolidSupport) break;
        }
      }
      if (!hasSolidSupport) {
        for (var rmi2 = 0; rmi2 < state.movingPlatforms.length; rmi2++) {
          var rMpBase = state.movingPlatforms[rmi2];
          var bStartX = clampNum(rMpBase.baseX !== undefined ? rMpBase.baseX : rMpBase.x, rMpBase.minX, rMpBase.maxX);
          var bStartY = clampNum(rMpBase.baseY !== undefined ? rMpBase.baseY : rMpBase.y, rMpBase.minY, rMpBase.maxY);
          var rCells2 = (rMpBase.cells && rMpBase.cells.length) ? rMpBase.cells : [{ ox: 0, oy: 0, w: rMpBase.w, h: rMpBase.h }];
          for (var rmci2 = 0; rmci2 < rCells2.length; rmci2++) {
            var rCell2 = rCells2[rmci2];
            if (rCell2.neighbors && rCell2.neighbors.top) continue;
            var rx2 = bStartX + (rCell2.ox || 0);
            var rw2 = rCell2.w || tsResp;
            var ry2 = bStartY + (rCell2.oy || 0);
            if (
              state.playerX + supHalfResp > rx2 &&
              state.playerX - supHalfResp < rx2 + rw2 &&
              Math.abs(state.playerY - ry2) <= 6
            ) {
              rMpBase.x = bStartX;
              rMpBase.y = bStartY;
              rMpBase.prevX = bStartX;
              rMpBase.prevY = bStartY;
              rMpBase.dx = 0;
              rMpBase.dy = 0;
              state.playerY = ry2;
              state.ridingPlatformId = rMpBase.id;
              state.standingPlatformId = 'mp:' + rMpBase.id;
              state.standingPlatformType = 'moving';
              hasSolidSupport = true;
              break;
            }
          }
          if (hasSolidSupport) break;
        }
      }
      state.isGrounded = hasSolidSupport;
      state.wasGrounded = hasSolidSupport;
      if (!preserveHitState) {
        state.hitAnimTimer = 0;
        state.hitAnimClock = 0;
        state.attackAnimTimer = 0;
        state.attackAnimClock = 0;
        state.deathAnimTimer = 0;
        state.deathAnimClock = 0;
        state.isDead = false;
        state.animState = hasSolidSupport ? 'idle' : 'fall';
      } else {
        state.animState = resolveHeroAnimState(true);
      }
      state.invulnTimer = 1.2;
      state.scrollX = clampNum(state.playerX - W * 0.36, 0, Math.max(0, state.levelLength - W));
    }

    function startGame(fromLevelIdx) {
      if (destroyed) return;
      prewarmHeroAssets();
      var gp = getHeroGameplay();
      state.levelIndex = typeof fromLevelIdx === 'number' ? fromLevelIdx : 0;
      state.score = 0;
      state.levelStartScore = 0;
      state.totalCoinsCount = 0;
      state.levelStartCoins = 0;
      state.maxLives = gp.maxHp || projectConfig.lives || 3;
      state.lives = (typeof projectConfig.startLives === 'number' && projectConfig.startLives > 0)
        ? Math.min(state.maxLives, Math.floor(projectConfig.startLives))
        : state.maxLives;
      buildLevelEntities(currentLevel());
      state.mode = 'playing';
      audio.playSfx('game_start');
      startGameplayMusic();
      notifyState();
    }

    function restartCurrentLevel() {
      if (destroyed) return;
      prewarmHeroAssets();
      var gp = getHeroGameplay();
      state.score = state.levelStartScore || 0;
      state.totalCoinsCount = state.levelStartCoins || 0;
      state.maxLives = gp.maxHp || projectConfig.lives || 3;
      state.lives = (typeof projectConfig.startLives === 'number' && projectConfig.startLives > 0)
        ? Math.min(state.maxLives, Math.floor(projectConfig.startLives))
        : state.maxLives;
      buildLevelEntities(currentLevel());
      state.mode = 'playing';
      audio.playSfx('game_start');
      startGameplayMusic();
      notifyState();
    }

    function returnToMenu() {
      if (destroyed) return;
      buildLevelEntities(currentLevel());
      state.mode = 'menu';
      startNonLevelMusic(true);
      notifyState();
    }

    function nextLevel() {
      if (destroyed) return;
      if (state.levelIndex + 1 < projectConfig.levels.length) {
        state.levelIndex += 1;
        state.levelStartScore = state.score;
        state.levelStartCoins = state.totalCoinsCount;
        buildLevelEntities(currentLevel());
        state.mode = 'playing';
        startGameplayMusic();
        notifyState();
      } else {
        state.mode = 'victory';
        audio.playSfx('victory');
        startNonLevelMusic(true);
        notifyState();
      }
    }

    function togglePause() {
      if (destroyed) return;
      if (state.mode === 'playing') {
        state.mode = 'paused';
        startNonLevelMusic(true);
        notifyState();
      } else if (state.mode === 'paused') {
        state.mode = 'playing';
        startGameplayMusic();
        notifyState();
      }
    }

    function pauseGame() {
      if (destroyed) return;
      if (state.mode !== 'playing' && state.mode !== 'paused') {
        startGame(state.levelIndex || 0);
      }
      if (state.mode === 'playing') {
        state.mode = 'paused';
        startNonLevelMusic(true);
        notifyState();
      }
    }

    function handleGestureUnlock() {
      if (destroyed) return;
      unlockAudio();
    }

    function handleCanvasPointerDown(e) {
      if (destroyed) return;
      handleGestureUnlock();
      if (canvas && typeof canvas.focus === 'function') {
        try { canvas.focus({ preventScroll: true }); } catch (err) {}
      }
      if (state.mode === 'playing') {
        if (e && e.preventDefault) e.preventDefault();
        triggerJump();
      }
    }

    function isTextEntryTarget(el) {
      if (!el) return false;
      var tag = el.tagName ? String(el.tagName).toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
      return Boolean(el.isContentEditable);
    }

    function isGameKeyContext() {
      var hasCanvasFocus = Boolean(
        canvas &&
        global.document &&
        global.document.activeElement === canvas
      );
      if (requireFocusForKeyboard) return hasCanvasFocus;
      return state.mode === 'playing' || state.mode === 'paused' || hasCanvasFocus;
    }

    function handleKeyDown(e) {
      if (destroyed) return;
      if (
        isTextEntryTarget(e && e.target) ||
        isTextEntryTarget(global.document && global.document.activeElement)
      ) {
        return;
      }
      handleGestureUnlock();
      var gameCtx = isGameKeyContext();
      if (requireFocusForKeyboard && !gameCtx) {
        return;
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        if (gameCtx && e.code === 'ArrowLeft' && e.preventDefault) {
          e.preventDefault();
        }
        state.heldLeft = true;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        if (gameCtx && e.code === 'ArrowRight' && e.preventDefault) {
          e.preventDefault();
        }
        state.heldRight = true;
      } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        if (gameCtx && e.preventDefault) {
          e.preventDefault();
        }
        if (state.mode === 'playing') {
          if (!state.jumpHeld) {
            state.jumpHeld = true;
            triggerJump();
          }
        }
      } else if (e.code === 'KeyJ' || e.code === 'KeyX' || e.code === 'KeyF') {
        if (state.mode === 'playing') {
          if (gameCtx && e.preventDefault) e.preventDefault();
          triggerAttack();
        }
      } else if (e.code === 'ArrowDown') {
        if (gameCtx && e.preventDefault) {
          e.preventDefault();
        }
      } else if (e.code === 'KeyP') {
        if (state.mode === 'playing' || state.mode === 'paused') {
          togglePause();
        }
      }
    }

    function handleKeyUp(e) {
      if (destroyed) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        state.heldLeft = false;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        state.heldRight = false;
      } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        state.jumpHeld = false;
      }
    }

    function handleBlur() {
      if (destroyed) return;
      state.jumpHeld = false;
      state.heldLeft = false;
      state.heldRight = false;
      state.touchLeft = false;
      state.touchRight = false;
      if (!requireFocusForKeyboard && state.mode === 'playing') {
        state.mode = 'paused';
        audio.stopMusic();
        audio.stopAtmosphere();
        notifyState();
      }
    }

    global.addEventListener('keydown', handleKeyDown);
    global.addEventListener('keyup', handleKeyUp);
    global.addEventListener('blur', handleBlur);
    if (canvas && canvas.addEventListener) {
      canvas.addEventListener('pointerdown', handleCanvasPointerDown);
    }

    var rafId = null;
    var lastTime = performance.now();
    var destroyed = false;

    function applyLevelCompleteRewards(reasonText) {
      var lvl = currentLevel();
      var rules = getRules();
      var clearBonus = Number(rules.levelClearBonusPoints) || 0;
      var goals = getLevelBonusGoals(lvl, rules);
      var results = [];
      var bonusTotal = 0;
      var anyStar = false;

      for (var i = 0; i < goals.length; i++) {
        var bg = goals[i];
        if (!bg || bg.enabled === false) continue;
        if (bg.ruleId === 'custom') {
          results.push({
            label: bg.label,
            achieved: false,
            rewardType: bg.rewardType || 'points',
            rewardPoints: 0,
            isNote: true
          });
          continue;
        }
        var ok = false;
        var target = Number(bg.targetValue) || 1;
        if (bg.ruleId === 'collect_n') ok = state.collectedCount >= target;
        else if (bg.ruleId === 'no_damage') ok = state.damageTaken === 0;
        else if (bg.ruleId === 'beat_timer') ok = state.timeElapsed <= target;
        else if (bg.ruleId === 'collect_rare') ok = state.rareCollectedCount >= target;
        else if (bg.ruleId === 'score_target') ok = state.score >= target;
        else if (bg.ruleId === 'avoid_hazard') ok = state.damageTaken === 0;
        else if (bg.ruleId === 'collect_type') {
          ok = bg.targetObjectRef
            ? (state.collectedByRef[bg.targetObjectRef] || 0) >= target
            : state.collectedCount >= target;
        }
        var pts = ok ? (Number(bg.rewardPoints) || 0) : 0;
        if (ok) {
          bonusTotal += pts;
          if (bg.rewardType === 'star') anyStar = true;
        }
        results.push({
          label: bg.label,
          achieved: ok,
          rewardType: bg.rewardType || 'points',
          rewardPoints: pts
        });
      }

      state.bonusGoalsResults = results;
      state.earnedStar = anyStar;
      state.bonusPoints = clearBonus + bonusTotal;
      state.score += state.bonusPoints;
      state.levelCompleteReason = reasonText || 'Финиш пройден!';
    }

    function applyHeroDamage(dmgAmount, sfxEvent, effectType) {
      if (state.invulnTimer > 0 || state.mode !== 'playing' || state.isDead || (state.portalTransition && state.portalTransition.active)) return;
      var dmg = Math.max(1, Number(dmgAmount) || 1);
      var ss = getHeroSpriteSettings();
      state.damageTaken += dmg;
      state.invulnTimer = 1.1;
      audio.playSfx(sfxEvent || 'player_damage');
      if (effectType === 'lose_points') {
        state.score = Math.max(0, state.score - 5);
        state.hitAnimTimer = ss.hitDurationSec;
        state.hitAnimClock = 0;
        state.attackAnimTimer = 0;
        state.animState = 'hit';
      } else {
        state.lives -= dmg;
        if (state.lives <= 0) {
          state.lives = 0;
          state.isDead = true;
          state.deathAnimTimer = ss.deathDurationSec;
          state.deathAnimClock = 0;
          state.hitAnimTimer = 0;
          state.attackAnimTimer = 0;
          state.heroSlashTimer = 0;
          state.heroSlashBox = null;
          state.animState = 'death';
          state.mode = 'gameOver';
          audio.playSfx('game_over');
          startNonLevelMusic(true);
        } else {
          state.hitAnimTimer = ss.hitDurationSec;
          state.hitAnimClock = 0;
          state.attackAnimTimer = 0;
          state.heroSlashTimer = 0;
          state.heroSlashBox = null;
          state.animState = 'hit';
          if (state.gameplayMode === 'platformer') {
            if (state.activeCheckpointId) {
              respawnAtCheckpoint(true);
            } else {
              state.playerVy = -300;
              state.isGrounded = false;
              state.ridingPlatformId = null;
              state.ridingPlatformVx = 0;
              state.jumpCarryVx = 0;
              state.coyoteTimer = 0;
              state.coyoteCarryVx = 0;
              state.coyoteSticky = false;
              state.coyoteStickyCfg = null;
            }
          }
        }
      }
      notifyState();
    }

    function updatePlatformer(dt, lvl, rules) {
      var tm = lvl.tilemap;
      var ts = state.tileSize || 45;
      var gp = getHeroGameplay();
      var maxSpeed = Math.max(120, Math.min(520, gp.moveSpeedPxSec || Number(tm.moveSpeedPxSec) || SPEED_MAP[lvl.speedPreset] || 280));
      if (state.energyBoostTimer > 0) {
        state.energyBoostTimer = Math.max(0, state.energyBoostTimer - dt);
        maxSpeed = Math.round(maxSpeed * 1.28);
      }
      if (state.heroAttackCooldown > 0) state.heroAttackCooldown = Math.max(0, state.heroAttackCooldown - dt);
      if (state.heroSlashTimer > 0) {
        state.heroSlashTimer = Math.max(0, state.heroSlashTimer - dt);
        if (state.heroSlashTimer <= 0) state.heroSlashBox = null;
      }
      if (state.attackAnimTimer > 0) {
        state.attackAnimTimer = Math.max(0, state.attackAnimTimer - dt);
        state.attackAnimClock = (state.attackAnimClock || 0) + dt;
      }
      if (state.hitAnimTimer > 0) {
        state.hitAnimTimer = Math.max(0, state.hitAnimTimer - dt);
        state.hitAnimClock = (state.hitAnimClock || 0) + dt;
      }
      updateParticles(dt);

      // Update special platform states (breakable, disappearing, bouncy animation)
      var respawnHeroBox = getPlayerHitbox();
      for (var stIdx = 0; stIdx < state.solidTiles.length; stIdx++) {
        var sT = state.solidTiles[stIdx];
        if (sT.bounceAnimTimer > 0) sT.bounceAnimTimer = Math.max(0, sT.bounceAnimTimer - dt);
        if (sT.platformType === 'breakable' || sT.platformType === 'disappearing') {
          var pCfgT = sT.platformConfig || {};
          if (sT.platState === 'triggered') {
            sT.stateTimer -= dt;
            if (sT.stateTimer <= 0) {
              sT.platState = 'gone';
              sT.isSolidActive = false;
              sT.stateTimer = clampNum(
                Number(pCfgT.respawnDelaySec) || (sT.platformType === 'breakable' ? 3.0 : 2.5),
                0.5,
                12
              );
              spawnParticles(
                sT.x + sT.w * 0.5,
                sT.y + sT.h * 0.5,
                sT.platformType === 'breakable' ? '#D97706' : '#38BDF8',
                10,
                150,
                180
              );
              if (sT.platformType === 'breakable') {
                audio.playSfx('obstacle_hit');
              }
            }
          } else if (sT.platState === 'gone') {
            sT.stateTimer -= dt;
            if (sT.stateTimer <= 0) {
              var grpStartX = sT.spanCols > 1 ? sT.anchorCol * sT.w : sT.x;
              var grpWidth = sT.w * (sT.spanCols > 1 ? sT.spanCols : 1);
              var heroOverlapsTile = (
                respawnHeroBox.x < grpStartX + grpWidth - 1 &&
                respawnHeroBox.x + respawnHeroBox.w > grpStartX + 1 &&
                respawnHeroBox.y < sT.y + sT.h - 1 &&
                respawnHeroBox.y + respawnHeroBox.h > sT.y + 1
              );
              if (heroOverlapsTile) {
                if (sT.spanCols > 1) {
                  for (var rsc = 0; rsc < sT.spanCols; rsc++) {
                    var rSib = state.solidMap[(sT.anchorCol + rsc) + ',' + sT.row];
                    if (rSib && rSib.platState === 'gone') rSib.stateTimer = 0.08;
                  }
                } else {
                  sT.stateTimer = 0.08;
                }
              } else {
                sT.platState = 'intact';
                sT.isSolidActive = true;
                sT.stateTimer = 0;
                spawnParticles(sT.x + sT.w * 0.5, sT.y + sT.h * 0.5, '#A7F3D0', 6, 90, 90);
              }
            }
          }
        }
      }

      var moveDir = 0;
      if (state.heldLeft || state.touchLeft) moveDir -= 1;
      if (state.heldRight || state.touchRight) moveDir += 1;
      if (moveDir !== 0) {
        state.facing = moveDir;
        if (!state.hasMoved) {
          state.hasMoved = true;
          notifyState();
        }
      }

      var m = getActiveSpriteMetrics(lvl);
      var halfW = m.hitW * 0.5;
      var hitH = m.hitH;

      var prevGroundedFrame = Boolean(state.isGrounded);
      // Sub-step kinematics & collisions (<= 12.5ms) so high velocities or frame spikes never tunnel corners or seams
      var physSteps = Math.max(1, Math.min(6, Math.ceil(dt / 0.0125)));
      var subDt = dt / physSteps;
      for (var mpf = 0; mpf < state.movingPlatforms.length; mpf++) {
        state.movingPlatforms[mpf]._frameStartX = state.movingPlatforms[mpf].x;
        state.movingPlatforms[mpf]._frameStartY = state.movingPlatforms[mpf].y;
      }

      for (var pStep = 0; pStep < physSteps; pStep++) {
        if (state.jumpBufferTimer > 0) {
          state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - subDt);
        }
        if (state.coyoteTimer > 0) {
          state.coyoteTimer = Math.max(0, state.coyoteTimer - subDt);
        }
        if (state.stickyHoldTimer > 0) {
          state.stickyHoldTimer = Math.max(0, state.stickyHoldTimer - subDt);
        }

        // Update moving platforms & compute per-substep deltas
        var ridingDeltaX = 0;
        var ridingDeltaY = 0;
        state.ridingPlatformVx = 0;
        for (var mpi = 0; mpi < state.movingPlatforms.length; mpi++) {
          var mp = state.movingPlatforms[mpi];
          mp.prevX = mp.x;
          mp.prevY = mp.y;
          if (mp.direction === 'horizontal') {
            mp.x += mp.dir * mp.speed * subDt;
            if (mp.x <= mp.minX) { mp.x = mp.minX; mp.dir = 1; }
            else if (mp.x >= mp.maxX) { mp.x = mp.maxX; mp.dir = -1; }
          } else {
            mp.y += mp.dir * mp.speed * subDt;
            if (mp.y <= mp.minY) { mp.y = mp.minY; mp.dir = 1; }
            else if (mp.y >= mp.maxY) { mp.y = mp.maxY; mp.dir = -1; }
          }
          mp.dx = mp.x - mp.prevX;
          mp.dy = mp.y - mp.prevY;
          mp.vx = subDt > 0 ? (mp.dx / subDt) : 0;
          if (state.isGrounded && state.ridingPlatformId === mp.id) {
            ridingDeltaX = mp.dx;
            ridingDeltaY = mp.dy;
            state.ridingPlatformVx = mp.vx;
          }
        }

        var effectiveMaxSpeed = maxSpeed;
        var accel = state.isGrounded ? 2400 : 1700;
        var decel = state.isGrounded ? 4200 : 850;
        if (state.isGrounded && !state.ridingPlatformId) {
          var standType = state.standingPlatformType || 'normal';
          var standCfg = state.standingPlatformCfg || {};
          if (standType === 'slippery') {
            var slipInt = clampNum(Number(standCfg.intensity) || 0.7, 0.2, 1.0);
            decel = Math.round(clampNum(280 - slipInt * 215, 45, 420));
            accel = Math.round(clampNum(1320 - slipInt * 620, 520, 1400));
          } else if (standType === 'sticky') {
            var stickInt = clampNum(Number(standCfg.intensity) || 0.65, 0.2, 1.0);
            var holdFactor = state.stickyHoldTimer > 0 ? 0.68 : 1;
            effectiveMaxSpeed = maxSpeed * clampNum(1 - stickInt * 0.65, 0.28, 0.82) * holdFactor;
            decel = 4200;
            accel = 1600;
          }
        }
        var targetVx = moveDir * effectiveMaxSpeed;

        if (moveDir !== 0) {
          var reversing = (state.playerVx > 0 && targetVx < 0) || (state.playerVx < 0 && targetVx > 0);
          var step = accel * (reversing ? 1.45 : 1) * subDt;
          if (state.playerVx < targetVx) state.playerVx = Math.min(targetVx, state.playerVx + step);
          else if (state.playerVx > targetVx) state.playerVx = Math.max(targetVx, state.playerVx - step);
        } else {
          if (Math.abs(state.playerVx) <= decel * subDt) {
            state.playerVx = 0;
          } else if (state.playerVx > 0) {
            state.playerVx -= decel * subDt;
          } else {
            state.playerVx += decel * subDt;
          }
        }

        if (state.isGrounded && Math.abs(state.playerVx) > 18) {
          state.moveAnimTimer += subDt * clampNum(Math.abs(state.playerVx) / maxSpeed, 0.45, 1.45);
        }

        var preMoveX = state.playerX;
        var preMoveBottom = state.playerY;
        var preMoveTop = state.playerY - hitH;

        // X axis carry + hero horizontal movement + directional solid & moving-platform AABB collision
        var airCarryVx = (!state.isGrounded && !state.ridingPlatformId) ? (state.jumpCarryVx || 0) : 0;
        var totalDx = (state.playerVx + airCarryVx) * subDt + ridingDeltaX;
        state.playerX += totalDx;

        var prevLeft = preMoveX - halfW;
        var prevRight = preMoveX + halfW;
        var prevGroundedPlat = Boolean(state.isGrounded);
        var supportHalf = typeof m.supportHalf === 'number'
          ? m.supportHalf
          : Math.min(Math.floor(m.hitW * 0.46), Math.max(10, Math.round(m.hitW * 0.40)));
        var airLandHalf = halfW;

        function hasBodyClearanceAt(candX, candBottomY) {
          var cLeft = candX - halfW + 0.5;
          var cRight = candX + halfW - 0.5;
          var cTop = candBottomY - hitH + 0.5;
          var cBot = candBottomY - 0.5;
          var cMinC = Math.floor(cLeft / ts);
          var cMaxC = Math.floor(cRight / ts);
          var cMinR = Math.floor(cTop / ts);
          var cMaxR = Math.floor(cBot / ts);
          for (var cr = cMinR; cr <= cMaxR; cr++) {
            for (var cc = cMinC; cc <= cMaxC; cc++) {
              if (isSolidCellActive(cc, cr)) return false;
            }
          }
          for (var cmpi = 0; cmpi < state.movingPlatforms.length; cmpi++) {
            var cmp = state.movingPlatforms[cmpi];
            var cmpCells = (cmp.cells && cmp.cells.length)
              ? cmp.cells
              : [{ ox: 0, oy: 0, w: cmp.w, h: cmp.h }];
            for (var cmci = 0; cmci < cmpCells.length; cmci++) {
              var cmc = cmpCells[cmci];
              var cmx = cmp.x + (cmc.ox || 0);
              var cmy = cmp.y + (cmc.oy || 0);
              var cmw = cmc.w || ts;
              var cmh = cmc.h || ts;
              if (cRight > cmx && cLeft < cmx + cmw && cBot > cmy && cTop < cmy + cmh) {
                return false;
              }
            }
          }
          return true;
        }

        // Moving platforms X-axis blocking & airborne top-corner step-up forgiveness
        for (var mpxi = 0; mpxi < state.movingPlatforms.length; mpxi++) {
          var mpWall = state.movingPlatforms[mpxi];
          var mpWCells = (mpWall.cells && mpWall.cells.length)
            ? mpWall.cells
            : [{ ox: 0, oy: 0, w: mpWall.w, h: mpWall.h }];
          var mpRelDx = totalDx - (mpWall.dx || 0);
          var mpFaceTol = Math.max(6, Math.abs(mpRelDx) + 2);
          for (var mwci = 0; mwci < mpWCells.length; mwci++) {
            var mwCell = mpWCells[mwci];
            var mwX = mpWall.x + (mwCell.ox || 0);
            var mwPrevX = mpWall.prevX + (mwCell.ox || 0);
            var mwY = mpWall.y + (mwCell.oy || 0);
            var mwW = mwCell.w || ts;
            var mwH = mwCell.h || ts;
            if ((preMoveTop + 0.05) >= (mwY + mwH) || (preMoveBottom - 0.05) <= mwY) {
              continue;
            }
            if ((state.playerX + halfW) <= mwX || (state.playerX - halfW) >= (mwX + mwW)) {
              continue;
            }
            var mpTopExposed = !(mwCell.neighbors && mwCell.neighbors.top);
            var mpLipDepth = preMoveBottom - mwY;
            if (mpRelDx > 0 && prevRight <= mwPrevX + mpFaceTol) {
              if (!prevGroundedPlat && moveDir > 0 && mpTopExposed && mpLipDepth > 0 && mpLipDepth <= 6 && state.playerVy >= -180 && state.playerVy <= 95) {
                var stepMpRx = Math.max(state.playerX, mwX - airLandHalf + 0.5);
                if (hasBodyClearanceAt(stepMpRx, mwY)) {
                  state.playerY = mwY;
                  state.playerX = stepMpRx;
                  preMoveBottom = mwY;
                  preMoveTop = mwY - hitH;
                  continue;
                }
              }
              state.playerX = mwX - halfW - 0.01;
              if (!(!prevGroundedPlat && moveDir > 0 && mpTopExposed && mpLipDepth <= 6 && state.playerVy < -180)) {
                if (state.playerVx > (mpWall.vx || 0)) state.playerVx = Math.min(0, mpWall.vx || 0);
                if (state.jumpCarryVx > 0) state.jumpCarryVx = 0;
              }
            } else if (mpRelDx < 0 && prevLeft >= mwPrevX + mwW - mpFaceTol) {
              if (!prevGroundedPlat && moveDir < 0 && mpTopExposed && mpLipDepth > 0 && mpLipDepth <= 6 && state.playerVy >= -180 && state.playerVy <= 95) {
                var stepMpLx = Math.min(state.playerX, mwX + mwW + airLandHalf - 0.5);
                if (hasBodyClearanceAt(stepMpLx, mwY)) {
                  state.playerY = mwY;
                  state.playerX = stepMpLx;
                  preMoveBottom = mwY;
                  preMoveTop = mwY - hitH;
                  continue;
                }
              }
              state.playerX = mwX + mwW + halfW + 0.01;
              if (!(!prevGroundedPlat && moveDir < 0 && mpTopExposed && mpLipDepth <= 6 && state.playerVy < -180)) {
                if (state.playerVx < (mpWall.vx || 0)) state.playerVx = Math.max(0, mpWall.vx || 0);
                if (state.jumpCarryVx < 0) state.jumpCarryVx = 0;
              }
            }
          }
        }

        if (state.playerX - halfW < 0) {
          state.playerX = halfW;
          state.playerVx = 0;
          state.jumpCarryVx = 0;
        }
        if (state.playerX + halfW > state.levelLength) {
          state.playerX = state.levelLength - halfW;
          state.playerVx = 0;
          state.jumpCarryVx = 0;
        }

        var netDxAfterMp = state.playerX - preMoveX;
        var xFaceTol = Math.max(6, Math.abs(totalDx) + 2, Math.abs(netDxAfterMp) + 2);
        var xMinCol = Math.floor((state.playerX - halfW) / ts);
        var xMaxCol = Math.floor((state.playerX + halfW - 0.01) / ts);
        var xMinRow = Math.floor((preMoveTop + 0.05) / ts);
        var xMaxRow = Math.floor((preMoveBottom - 0.05) / ts);
        if (netDxAfterMp > 0) {
          for (var xc = xMinCol; xc <= xMaxCol; xc++) {
            var wallLeftX = xc * ts;
            if (prevRight > wallLeftX + xFaceTol) continue;
            var hitR = false;
            for (var xr = xMinRow; xr <= xMaxRow; xr++) {
              if (isSolidCellActive(xc, xr)) {
                var lipDepthR = preMoveBottom - xr * ts;
                var isTopLipOnlyR =
                  !prevGroundedPlat &&
                  moveDir > 0 &&
                  xr === xMaxRow &&
                  !isSolidCellActive(xc, xr - 1) &&
                  lipDepthR > 0 &&
                  lipDepthR <= 6;
                if (isTopLipOnlyR && state.playerVy >= -180 && state.playerVy <= 95) {
                  var stepTopYR = xr * ts;
                  var stepXR = Math.max(state.playerX, wallLeftX - airLandHalf + 0.5);
                  if (hasBodyClearanceAt(stepXR, stepTopYR)) {
                    state.playerY = stepTopYR;
                    state.playerX = stepXR;
                    preMoveBottom = stepTopYR;
                    preMoveTop = stepTopYR - hitH;
                    xMaxRow = Math.floor((preMoveBottom - 0.05) / ts);
                    continue;
                  }
                }
                state.playerX = wallLeftX - halfW - 0.01;
                if (!(isTopLipOnlyR && state.playerVy < -180)) {
                  if (state.playerVx > 0) state.playerVx = 0;
                  if (state.jumpCarryVx > 0) state.jumpCarryVx = 0;
                }
                hitR = true;
                break;
              }
            }
            if (hitR) break;
          }
        } else if (netDxAfterMp < 0) {
          for (var xcL = xMaxCol; xcL >= xMinCol; xcL--) {
            var wallRightX = (xcL + 1) * ts;
            if (prevLeft < wallRightX - xFaceTol) continue;
            var hitL = false;
            for (var xrL = xMinRow; xrL <= xMaxRow; xrL++) {
              if (isSolidCellActive(xcL, xrL)) {
                var lipDepthL = preMoveBottom - xrL * ts;
                var isTopLipOnlyL =
                  !prevGroundedPlat &&
                  moveDir < 0 &&
                  xrL === xMaxRow &&
                  !isSolidCellActive(xcL, xrL - 1) &&
                  lipDepthL > 0 &&
                  lipDepthL <= 6;
                if (isTopLipOnlyL && state.playerVy >= -180 && state.playerVy <= 95) {
                  var stepTopYL = xrL * ts;
                  var stepXL = Math.min(state.playerX, wallRightX + airLandHalf - 0.5);
                  if (hasBodyClearanceAt(stepXL, stepTopYL)) {
                    state.playerY = stepTopYL;
                    state.playerX = stepXL;
                    preMoveBottom = stepTopYL;
                    preMoveTop = stepTopYL - hitH;
                    xMaxRow = Math.floor((preMoveBottom - 0.05) / ts);
                    continue;
                  }
                }
                state.playerX = wallRightX + halfW + 0.01;
                if (!(isTopLipOnlyL && state.playerVy < -180)) {
                  if (state.playerVx < 0) state.playerVx = 0;
                  if (state.jumpCarryVx < 0) state.jumpCarryVx = 0;
                }
                hitL = true;
                break;
              }
            }
            if (hitL) break;
          }
        }

        // Y axis carry + gravity + ceiling & solid/moving platform collision
        var prevStandingPlatformId = state.standingPlatformId || '';
        var prevStandingSticky = state.standingPlatformType === 'sticky';
        var prevStandingStickyCfg = state.standingPlatformCfg;
        var prevRidingVx = state.ridingPlatformVx || 0;
        state.playerVy = Math.min(1150, state.playerVy + GRAVITY * subDt);
        state.playerY += ridingDeltaY + state.playerVy * subDt;
        state.isGrounded = false;
        state.ridingPlatformId = null;
        state.standingPlatformId = '';

        var landHalf = prevGroundedPlat ? supportHalf : airLandHalf;
        var footLeft = state.playerX - landHalf;
        var footRight = state.playerX + landHalf;
        var yMinCol = Math.floor(footLeft / ts);
        var yMaxCol = Math.floor((footRight - 0.01) / ts);

        var headLeft = state.playerX - halfW + 1.5;
        var headRight = state.playerX + halfW - 1.5;
        if (headRight <= headLeft) {
          headLeft = footLeft;
          headRight = footRight;
        }
        var hMinCol = Math.floor(headLeft / ts);
        var hMaxCol = Math.floor((headRight - 0.01) / ts);

        var yMinRow = Math.floor((state.playerY - hitH) / ts);
        var yMaxRow = Math.floor(state.playerY / ts);

        function hasCeilingOverlapAtBottom(candBottomY, stepDy) {
          var cTop = candBottomY - hitH;
          var cMinR = Math.floor((cTop + 0.5) / ts);
          var cMaxHeadR = Math.floor((cTop + Math.max(8, Math.min(ts * 0.45, hitH * 0.38))) / ts);
          var maxOverheadBot = cTop + Math.max(12, Math.abs(stepDy || 0) + hitH * 0.38);
          for (var cr = cMinR; cr <= cMaxHeadR; cr++) {
            var cellBot = (cr + 1) * ts;
            if (cellBot > maxOverheadBot) continue;
            for (var cc = hMinCol; cc <= hMaxCol; cc++) {
              if (isSolidCellActive(cc, cr)) return true;
            }
          }
          return false;
        }

        var netMovedUp = (state.playerY - hitH) < preMoveTop;
        var hitStaticCeiling = false;
        if (state.playerVy < 0 || (ridingDeltaY < 0 && netMovedUp)) {
          var headStartRow = Math.floor(preMoveTop / ts);
          var headTol = Math.max(4, Math.abs(ridingDeltaY) + 2);
          for (var yrU = headStartRow; yrU >= yMinRow; yrU--) {
            var tileBot = (yrU + 1) * ts;
            if (preMoveTop < tileBot - headTol) continue;
            var bonked = false;
            for (var ycU = hMinCol; ycU <= hMaxCol; ycU++) {
              if (isSolidCellActive(ycU, yrU)) {
                state.playerY = tileBot + hitH + 0.01;
                if (state.playerVy < 0) state.playerVy = 0;
                bonked = true;
                hitStaticCeiling = true;
                break;
              }
            }
            if (bonked) break;
          }
        }
        // Upward/descending ceiling collision against moving platforms (e.g. undersides of floating/double clouds)
        for (var mpci = 0; mpci < state.movingPlatforms.length; mpci++) {
          var mpCeil = state.movingPlatforms[mpci];
          if (!(state.playerVy < 0 || (ridingDeltaY < 0 && netMovedUp) || (mpCeil.dy > 0))) continue;
          var mpCCells = (mpCeil.cells && mpCeil.cells.length)
            ? mpCeil.cells
            : [{ ox: 0, oy: 0, w: mpCeil.w, h: mpCeil.h }];
          var mpHeadTol = Math.max(4, Math.abs(ridingDeltaY) + Math.abs(mpCeil.dy || 0) + 2);
          for (var mcci = 0; mcci < mpCCells.length; mcci++) {
            var mcCell = mpCCells[mcci];
            if (mcCell.neighbors && mcCell.neighbors.bottom) continue;
            var mcCeilX = mpCeil.x + (mcCell.ox || 0);
            var mcCeilW = mcCell.w || ts;
            var mcCeilBot = mpCeil.y + (mcCell.oy || 0) + (mcCell.h || ts);
            var mcCeilPrevBot = mpCeil.prevY + (mcCell.oy || 0) + (mcCell.h || ts);
            if (
              headRight > mcCeilX &&
              headLeft < mcCeilX + mcCeilW &&
              preMoveTop >= mcCeilPrevBot - mpHeadTol &&
              (state.playerY - hitH) < mcCeilBot
            ) {
              var candHeadPushY = mcCeilBot + hitH + 0.01;
              if (!prevGroundedPlat || hasBodyClearanceAt(state.playerX, candHeadPushY)) {
                state.playerY = candHeadPushY;
                if (state.playerVy < 0) state.playerVy = 0;
                hitStaticCeiling = true;
              }
            }
          }
        }
        if (hitStaticCeiling) {
          yMaxRow = Math.floor(state.playerY / ts);
        }

        var preLandFallY = state.playerY;
        var preLandFallVy = state.playerVy;
        if (state.playerVy >= 0) {
          var landStartRow = Math.max(0, Math.floor((preMoveBottom - 2) / ts));
          var landTol = prevGroundedPlat ? Math.max(4, Math.abs(ridingDeltaY) + 2) : 4.0;
          var edgeLandTol = prevGroundedPlat ? 0.25 : 0.9;
          var bestLandY = null;
          var bestLandRow = -1;
          var bestLandCol = -1;
          var bestRideId = null;
          var bestRideSpan = null;
          for (var yr = landStartRow; yr <= yMaxRow; yr++) {
            var tileTop = yr * ts;
            if (preMoveBottom > tileTop + landTol) {
              continue;
            }
            var landed = false;
            for (var yc = yMinCol; yc <= yMaxCol; yc++) {
              // Never land on an internal horizontal seam beneath another solid block (e.g. double-row cloud)
              if (isSolidCellActive(yc, yr - 1)) continue;
              var inCoreFoot = ((yc + 1) * ts > state.playerX - supportHalf) && (yc * ts < state.playerX + supportHalf - 0.01);
              var justSteppedOutTile =
                state.coyoteTimer > 0 &&
                preMoveBottom >= tileTop - 0.01 &&
                ((state.playerX > (yc + 1) * ts && (totalDx > 0 || state.playerVx > 0)) ||
                 (state.playerX < yc * ts && (totalDx < 0 || state.playerVx < 0)));
              var steeringAwayTile =
                !inCoreFoot &&
                preMoveBottom >= tileTop - 3 &&
                ((state.playerX < yc * ts && (moveDir < 0 || ((totalDx < -0.25 || state.playerVx < -20) && (preMoveBottom >= tileTop - 0.5 || yc * ts - state.playerX > supportHalf + 3)))) ||
                 (state.playerX > (yc + 1) * ts && (moveDir > 0 || ((totalDx > 0.25 || state.playerVx > 20) && (preMoveBottom >= tileTop - 0.5 || state.playerX - (yc + 1) * ts > supportHalf + 3)))));
              var validLedgeFromAbove = !justSteppedOutTile && !steeringAwayTile && preMoveBottom <= tileTop + edgeLandTol;
              if (isSolidCellActive(yc, yr) && (inCoreFoot || validLedgeFromAbove)) {
                bestLandY = tileTop;
                bestLandRow = yr;
                bestLandCol = yc;
                landed = true;
                break;
              }
            }
            if (landed) break;
          }
          for (var mpl = 0; mpl < state.movingPlatforms.length; mpl++) {
            var mpCand = state.movingPlatforms[mpl];
            var mpCells = (mpCand.cells && mpCand.cells.length) ? mpCand.cells : [{ ox: 0, oy: 0, w: mpCand.w, h: mpCand.h }];
            for (var mci = 0; mci < mpCells.length; mci++) {
              var mCell = mpCells[mci];
              // Skip internal horizontal seams inside multi-row moving clouds/platforms
              if (mCell.neighbors && mCell.neighbors.top) continue;
              var mcX = mpCand.x + (mCell.ox || 0);
              var mcY = mpCand.y + (mCell.oy || 0);
              var mcPrevY = mpCand.prevY + (mCell.oy || 0);
              var mcW = mCell.w || ts;
              var inCoreMp = (state.playerX + supportHalf > mcX) && (state.playerX - supportHalf < mcX + mcW);
              var mpRelDxMove = totalDx - (mpCand.dx || 0);
              var justSteppedOutMp =
                state.coyoteTimer > 0 &&
                preMoveBottom >= mcPrevY - 0.01 &&
                ((state.playerX > mcX + mcW && mpRelDxMove > 0) ||
                 (state.playerX < mcX && mpRelDxMove < 0));
              var steeringAwayMp =
                !inCoreMp &&
                preMoveBottom >= mcPrevY - 3 &&
                ((state.playerX < mcX && (moveDir < 0 || ((mpRelDxMove < -0.25 || state.playerVx < -20) && (preMoveBottom >= mcPrevY - 0.5 || mcX - state.playerX > supportHalf + 3)))) ||
                 (state.playerX > mcX + mcW && (moveDir > 0 || ((mpRelDxMove > 0.25 || state.playerVx > 20) && (preMoveBottom >= mcPrevY - 0.5 || state.playerX - (mcX + mcW) > supportHalf + 3)))));
              var mpEdgeTol = inCoreMp
                ? (prevGroundedPlat ? Math.max(6, Math.abs(mpCand.dy) + 3) : Math.max(4, Math.abs(mpCand.dy) + 2))
                : Math.max(0.9, -mpCand.dy + 0.75);
              if (
                footRight > mcX &&
                footLeft < mcX + mcW &&
                (inCoreMp || (!justSteppedOutMp && !steeringAwayMp)) &&
                preMoveBottom <= mcPrevY + mpEdgeTol &&
                state.playerY >= mcY - 1
              ) {
                if ((mpCand.dy < 0 || hitStaticCeiling) && hasCeilingOverlapAtBottom(mcY, mpCand.dy)) {
                  continue;
                }
                if (bestLandY === null || mcY < bestLandY) {
                  bestLandY = mcY;
                  bestRideId = mpCand.id;
                  bestRideSpan = { x: mcX, w: mcW };
                }
              }
            }
          }
          if (bestLandY !== null) {
            state.playerY = bestLandY;
            state.playerVy = 0;
            state.isGrounded = true;
            state.ridingPlatformId = bestRideId;
            state.standingPlatformId = bestRideId
              ? ('mp:' + bestRideId)
              : ('tile:' + bestLandCol + ',' + bestLandRow);
            state.jumpCarryVx = 0;
            if (!bestRideId && bestLandRow >= 0) {
              var landedTile = null;
              var bouncedTile = null;
              for (var lc = yMinCol; lc <= yMaxCol; lc++) {
                var lt = state.solidMap[lc + ',' + bestLandRow];
                if (!lt || lt.isSolidActive === false) continue;
                if (lt.platformType === 'bouncy' && !bouncedTile) {
                  bouncedTile = lt;
                }
                if ((lt.platformType === 'breakable' || lt.platformType === 'disappearing') && lt.platState === 'intact') {
                  var ltCfg = lt.platformConfig || {};
                  var ltTimer = clampNum(
                    Number(lt.platformType === 'breakable' ? ltCfg.breakDelaySec : ltCfg.fadeDelaySec) || (lt.platformType === 'breakable' ? 0.6 : 1.2),
                    0.15,
                    5
                  );
                  if (lt.spanCols > 1) {
                    for (var sc = 0; sc < lt.spanCols; sc++) {
                      var sib = state.solidMap[(lt.anchorCol + sc) + ',' + lt.row];
                      if (sib && sib.platState === 'intact') {
                        sib.platState = 'triggered';
                        sib.stateTimer = ltTimer;
                      }
                    }
                  } else {
                    lt.platState = 'triggered';
                    lt.stateTimer = ltTimer;
                  }
                }
                if (!landedTile || lt.platformType === 'sticky' || (lt.platformType === 'slippery' && landedTile.platformType !== 'sticky')) {
                  landedTile = lt;
                }
              }
              if (bouncedTile) {
                var bCfg = bouncedTile.platformConfig || {};
                var bounceMult = clampNum(Number(bCfg.bounceMultiplier) || 1.4, 1.05, 2.5);
                var baseJumpVel = Math.abs(gp.jumpVelocityPxSec || (tm && tm.jumpVelocityPxSec) || Math.abs(JUMP_MAP[lvl.jumpPreset] || 710));
                state.playerVy = -(baseJumpVel * bounceMult);
                state.isGrounded = false;
                state.ridingPlatformId = null;
                state.coyoteTimer = 0;
                state.coyoteCarryVx = 0;
                state.coyoteSticky = false;
                state.coyoteStickyCfg = null;
                state.standingPlatformType = 'normal';
                state.standingPlatformCfg = null;
                if (bouncedTile.spanCols > 1) {
                  for (var bsc = 0; bsc < bouncedTile.spanCols; bsc++) {
                    var bSib = state.solidMap[(bouncedTile.anchorCol + bsc) + ',' + bouncedTile.row];
                    if (bSib) bSib.bounceAnimTimer = 0.28;
                  }
                } else {
                  bouncedTile.bounceAnimTimer = 0.28;
                }
                spawnParticles(state.playerX, bestLandY, '#2DD4BF', 8, 130, 120);
                audio.playSfx('jump');
              } else {
                if (!prevGroundedPlat) {
                  var coreMinC = Math.floor((state.playerX - supportHalf) / ts);
                  var coreMaxC = Math.floor((state.playerX + supportHalf - 0.01) / ts);
                  var hasCoreSolid = false;
                  for (var ccCore = coreMinC; ccCore <= coreMaxC; ccCore++) {
                    if (isSolidCellActive(ccCore, bestLandRow) && !isSolidCellActive(ccCore, bestLandRow - 1)) {
                      hasCoreSolid = true;
                      break;
                    }
                  }
                  var safeEdgePad = Math.min(ts * 0.28, Math.max(9.5, halfW * 0.58));
                  var steerAwayEdgePad = Math.min(safeEdgePad, 4.5);
                  if (!hasCoreSolid) {
                    var bestNudgeX = null;
                    var bestNudgeDist = 9999;
                    for (var lcN = yMinCol; lcN <= yMaxCol; lcN++) {
                      if (!isSolidCellActive(lcN, bestLandRow) || isSolidCellActive(lcN, bestLandRow - 1)) continue;
                      var hitLeftCorner = state.playerX < lcN * ts;
                      var desiredPad = hitLeftCorner
                        ? (moveDir < 0 ? steerAwayEdgePad : safeEdgePad)
                        : (moveDir > 0 ? steerAwayEdgePad : safeEdgePad);
                      var candEdgeX = hitLeftCorner
                        ? (lcN * ts + desiredPad)
                        : ((lcN + 1) * ts - desiredPad);
                      if (!hasBodyClearanceAt(candEdgeX, bestLandY)) {
                        candEdgeX = hitLeftCorner
                          ? (lcN * ts + steerAwayEdgePad)
                          : ((lcN + 1) * ts - steerAwayEdgePad);
                      }
                      var nd = Math.abs(candEdgeX - state.playerX);
                      if (nd < bestNudgeDist && hasBodyClearanceAt(candEdgeX, bestLandY)) {
                        bestNudgeDist = nd;
                        bestNudgeX = candEdgeX;
                      }
                    }
                    if (bestNudgeX !== null) {
                      state.playerX = bestNudgeX;
                    } else {
                      // Blocked overhead or beside wall: reject corner snap so hero never hover-locks in mid-air
                      state.playerY = preLandFallY;
                      state.playerVy = preLandFallVy;
                      state.isGrounded = false;
                      state.ridingPlatformId = null;
                      state.standingPlatformId = '';
                    }
                  } else {
                    var coreEdgeSupportOk = true;
                    for (var ccEdge = coreMinC; ccEdge <= coreMaxC; ccEdge++) {
                      if (!isSolidCellActive(ccEdge, bestLandRow) || isSolidCellActive(ccEdge, bestLandRow - 1)) continue;
                      var edgeTileL = ccEdge * ts;
                      var edgeTileR = (ccEdge + 1) * ts;
                      if (!isSolidCellActive(ccEdge - 1, bestLandRow) && state.playerX >= edgeTileL - supportHalf - 1 && state.playerX < edgeTileL + safeEdgePad) {
                        var isOffLeftEdge = state.playerX < edgeTileL - 0.01;
                        if (moveDir === 0 || state.playerX < edgeTileL + safeEdgePad) {
                          var candEdgeLX = edgeTileL + (moveDir < 0 ? steerAwayEdgePad : safeEdgePad);
                          if (!hasBodyClearanceAt(candEdgeLX, bestLandY)) {
                            candEdgeLX = edgeTileL + steerAwayEdgePad;
                          }
                          if (hasBodyClearanceAt(candEdgeLX, bestLandY)) {
                            if (candEdgeLX > state.playerX && (moveDir >= 0 || isOffLeftEdge)) {
                              state.playerX = candEdgeLX;
                            }
                          } else if (isOffLeftEdge) {
                            coreEdgeSupportOk = false;
                            break;
                          }
                        }
                      }
                      if (!isSolidCellActive(ccEdge + 1, bestLandRow) && state.playerX <= edgeTileR + supportHalf + 1 && state.playerX > edgeTileR - safeEdgePad) {
                        var isOffRightEdge = state.playerX > edgeTileR + 0.01;
                        if (moveDir === 0 || state.playerX > edgeTileR - safeEdgePad) {
                          var candEdgeRX = edgeTileR - (moveDir > 0 ? steerAwayEdgePad : safeEdgePad);
                          if (!hasBodyClearanceAt(candEdgeRX, bestLandY)) {
                            candEdgeRX = edgeTileR - steerAwayEdgePad;
                          }
                          if (hasBodyClearanceAt(candEdgeRX, bestLandY)) {
                            if (candEdgeRX < state.playerX && (moveDir <= 0 || isOffRightEdge)) {
                              state.playerX = candEdgeRX;
                            }
                          } else if (isOffRightEdge) {
                            coreEdgeSupportOk = false;
                            break;
                          }
                        }
                      }
                    }
                    if (!coreEdgeSupportOk) {
                      state.playerY = preLandFallY;
                      state.playerVy = preLandFallVy;
                      state.isGrounded = false;
                      state.ridingPlatformId = null;
                      state.standingPlatformId = '';
                    }
                  }
                }
                if (state.isGrounded) {
                  state.standingPlatformType = (landedTile && landedTile.platformType) || 'normal';
                  state.standingPlatformCfg = (landedTile && landedTile.platformConfig) || null;
                  if (!prevGroundedPlat && moveDir === 0 && state.standingPlatformType !== 'slippery' && Math.abs(state.playerVx) > 0) {
                    state.playerVx = 0;
                    state.jumpCarryVx = 0;
                  }
                  if (!prevGroundedPlat && state.standingPlatformType === 'sticky') {
                    var holdSec = clampNum(Number((state.standingPlatformCfg && state.standingPlatformCfg.holdDurationSec) || 0.8), 0.2, 3);
                    state.stickyHoldTimer = holdSec * 0.6;
                  }
                } else {
                  state.standingPlatformType = 'normal';
                  state.standingPlatformCfg = null;
                }
              }
            } else {
              var mpEdgeSupportOk = true;
              if (!prevGroundedPlat && bestRideSpan) {
                var mpCoreLeft = state.playerX - supportHalf;
                var mpCoreRight = state.playerX + supportHalf;
                var mpSafePad = Math.min(ts * 0.28, Math.max(9.5, halfW * 0.58));
                var mpSteerPad = Math.min(mpSafePad, 4.5);
                if (mpCoreRight <= bestRideSpan.x) {
                  var mpNudgeL = bestRideSpan.x + (moveDir < 0 ? mpSteerPad : mpSafePad);
                  if (!hasBodyClearanceAt(mpNudgeL, bestLandY)) mpNudgeL = bestRideSpan.x + mpSteerPad;
                  if (hasBodyClearanceAt(mpNudgeL, bestLandY)) {
                    state.playerX = mpNudgeL;
                  } else {
                    mpEdgeSupportOk = false;
                  }
                } else if (mpCoreLeft >= bestRideSpan.x + bestRideSpan.w) {
                  var mpNudgeR = bestRideSpan.x + bestRideSpan.w - (moveDir > 0 ? mpSteerPad : mpSafePad);
                  if (!hasBodyClearanceAt(mpNudgeR, bestLandY)) mpNudgeR = bestRideSpan.x + bestRideSpan.w - mpSteerPad;
                  if (hasBodyClearanceAt(mpNudgeR, bestLandY)) {
                    state.playerX = mpNudgeR;
                  } else {
                    mpEdgeSupportOk = false;
                  }
                } else if (state.playerX < bestRideSpan.x + mpSafePad && (moveDir === 0 || state.playerX < bestRideSpan.x + mpSafePad)) {
                  var isOffMpLeft = state.playerX < bestRideSpan.x - 0.01;
                  var mpEdgeLX = bestRideSpan.x + (moveDir < 0 ? mpSteerPad : mpSafePad);
                  if (!hasBodyClearanceAt(mpEdgeLX, bestLandY)) mpEdgeLX = bestRideSpan.x + mpSteerPad;
                  if (hasBodyClearanceAt(mpEdgeLX, bestLandY)) {
                    if (mpEdgeLX > state.playerX && (moveDir >= 0 || isOffMpLeft)) state.playerX = mpEdgeLX;
                  } else if (isOffMpLeft) {
                    mpEdgeSupportOk = false;
                  }
                } else if (state.playerX > bestRideSpan.x + bestRideSpan.w - mpSafePad && (moveDir === 0 || state.playerX > bestRideSpan.x + bestRideSpan.w - mpSafePad)) {
                  var isOffMpRight = state.playerX > bestRideSpan.x + bestRideSpan.w + 0.01;
                  var mpEdgeRX = bestRideSpan.x + bestRideSpan.w - (moveDir > 0 ? mpSteerPad : mpSafePad);
                  if (!hasBodyClearanceAt(mpEdgeRX, bestLandY)) mpEdgeRX = bestRideSpan.x + bestRideSpan.w - mpSteerPad;
                  if (hasBodyClearanceAt(mpEdgeRX, bestLandY)) {
                    if (mpEdgeRX < state.playerX && (moveDir <= 0 || isOffMpRight)) state.playerX = mpEdgeRX;
                  } else if (isOffMpRight) {
                    mpEdgeSupportOk = false;
                  }
                }
              }
              if (mpEdgeSupportOk) {
                state.standingPlatformType = 'moving';
                state.standingPlatformCfg = null;
                if (!prevGroundedPlat && moveDir === 0 && Math.abs(state.playerVx) > 0) {
                  state.playerVx = 0;
                  state.jumpCarryVx = 0;
                }
              } else {
                state.playerY = preLandFallY;
                state.playerVy = preLandFallVy;
                state.isGrounded = false;
                state.ridingPlatformId = null;
                state.standingPlatformId = '';
                state.standingPlatformType = 'normal';
                state.standingPlatformCfg = null;
              }
            }
          } else {
            state.standingPlatformType = 'normal';
            state.standingPlatformCfg = null;
          }
        } else {
          state.standingPlatformType = 'normal';
          state.standingPlatformCfg = null;
        }

        // Post-Y swept side-wall clamp: if falling past a platform corner without landing, keep hitbox cleanly outside solid tiles
        if (!state.isGrounded && state.playerY > preMoveBottom) {
          var postMinC = Math.floor((state.playerX - halfW + 0.01) / ts);
          var postMaxC = Math.floor((state.playerX + halfW - 0.01) / ts);
          var postMinR = Math.floor((state.playerY - hitH + 0.05) / ts);
          var postMaxR = Math.floor((state.playerY - 0.05) / ts);
          for (var pr = postMinR; pr <= postMaxR; pr++) {
            for (var pc = postMinC; pc <= postMaxC; pc++) {
              if (!isSolidCellActive(pc, pr)) continue;
              var pTileL = pc * ts;
              var pTileR = (pc + 1) * ts;
              if (prevRight <= pTileL + xFaceTol && state.playerX + halfW > pTileL) {
                state.playerX = pTileL - halfW - 0.01;
                if (state.playerVx > 0) state.playerVx = 0;
              } else if (prevLeft >= pTileR - xFaceTol && state.playerX - halfW < pTileR) {
                state.playerX = pTileR + halfW + 0.01;
                if (state.playerVx < 0) state.playerVx = 0;
              }
            }
          }
        }

        if (state.isGrounded) {
          state.coyoteTimer = 0.10;
          state.coyoteCarryVx = state.ridingPlatformVx || 0;
          state.coyoteSticky = (state.standingPlatformType === 'sticky');
          state.coyoteStickyCfg = state.standingPlatformCfg;
        } else if (prevGroundedPlat && state.playerVy >= 0) {
          state.coyoteTimer = 0.10;
          state.coyoteCarryVx = prevRidingVx;
          state.coyoteSticky = prevStandingSticky;
          state.coyoteStickyCfg = prevStandingStickyCfg;
        } else if (state.playerVy < 0) {
          state.coyoteTimer = 0;
        }

        if ((state.isGrounded || state.coyoteTimer > 0) && state.jumpBufferTimer > 0 && !(tm && tm.disableJump)) {
          triggerJump();
        }

        // Substep spring bounce check so fast falls never tunnel through a spring tile
        var subPBox = {
          x: state.playerX - halfW,
          y: state.playerY - hitH,
          w: m.hitW,
          h: hitH
        };
        for (var spSub = 0; spSub < state.springs.length; spSub++) {
          var spObj = state.springs[spSub];
          if (
            state.playerVy >= -60 &&
            subPBox.x < spObj.x + spObj.w &&
            subPBox.x + subPBox.w > spObj.x &&
            subPBox.y < spObj.y + spObj.h &&
            subPBox.y + subPBox.h > spObj.y
          ) {
            var baseJSub = Math.abs(gp.jumpVelocityPxSec || Number(tm.jumpVelocityPxSec) || Math.abs(JUMP_MAP[lvl.jumpPreset] || 710));
            state.playerVy = -(baseJSub * 1.38);
            state.isGrounded = false;
            state.ridingPlatformId = null;
            state.ridingPlatformVx = 0;
            state.jumpCarryVx = 0;
            state.coyoteTimer = 0;
            state.coyoteCarryVx = 0;
            state.coyoteSticky = false;
            state.coyoteStickyCfg = null;
            spObj.bounceTimer = 0.28;
            audio.playSfx('jump');
          }
        }
      }

      for (var mpfOut = 0; mpfOut < state.movingPlatforms.length; mpfOut++) {
        var mpOut = state.movingPlatforms[mpfOut];
        mpOut.dx = mpOut.x - (mpOut._frameStartX !== undefined ? mpOut._frameStartX : mpOut.prevX);
        mpOut.dy = mpOut.y - (mpOut._frameStartY !== undefined ? mpOut._frameStartY : mpOut.prevY);
      }

      if (prevGroundedFrame && !state.isGrounded) {
        var lossReason = state.playerVy < 0 ? 'jumped' : 'left_support';
        state.lastSupportLossEvent = {
          t: Number((state.runTimer || 0).toFixed(3)),
          x: Number((state.playerX || 0).toFixed(2)),
          y: Number((state.playerY || 0).toFixed(2)),
          vx: Number((state.playerVx || 0).toFixed(1)),
          vy: Number((state.playerVy || 0).toFixed(1)),
          reason: lossReason
        };
      }
      if (allowPhysicsDiagnostics) {
        state.physicsDebugLog.push({
          t: Number((state.runTimer || 0).toFixed(3)),
          x: Number((state.playerX || 0).toFixed(2)),
          y: Number((state.playerY || 0).toFixed(2)),
          vx: Number((state.playerVx || 0).toFixed(1)),
          vy: Number((state.playerVy || 0).toFixed(1)),
          grounded: Boolean(state.isGrounded),
          anim: state.animState,
          platId: state.standingPlatformId || ''
        });
        if (state.physicsDebugLog.length > 120) {
          state.physicsDebugLog.shift();
        }
      }

      if (!prevGroundedFrame && state.isGrounded) {
        state.landTimer = 0.11;
      } else if (state.isGrounded) {
        state.landTimer = Math.max(0, (state.landTimer || 0) - dt);
      } else {
        state.landTimer = 0;
      }
      state.wasGrounded = state.isGrounded;
      if (!state.isGrounded) {
        state.airAnimTimer = (state.airAnimTimer || 0) + dt;
      } else {
        state.airAnimTimer = 0;
      }
      state.animState = resolveHeroAnimState(true);

      // Camera smooth horizontal follow (frame-rate independent exponential damping)
      var maxScrollX = Math.max(0, state.levelLength - W);
      var targetScroll = clampNum(state.playerX - W * 0.36, 0, maxScrollX);
      var camDiff = targetScroll - state.scrollX;
      if (Math.abs(camDiff) < 0.25) {
        state.scrollX = targetScroll;
      } else {
        var camAlpha = 1 - Math.exp(-10 * Math.min(dt, 0.05));
        state.scrollX = clampNum(state.scrollX + camDiff * camAlpha, 0, maxScrollX);
      }
      state.bgOffset = state.scrollX * 0.25;

      // Abyss fall -> lose life & respawn at latest checkpoint or spawn
      if (state.playerY > H + 56 && state.mode === 'playing' && !state.isDead) {
        if (allowPhysicsDiagnostics) {
          state.lastFallFramesSnapshot = state.physicsDebugLog.slice(-60);
        }
        var ssAbyss = getHeroSpriteSettings();
        state.damageTaken += 1;
        state.lives -= 1;
        if (state.lives <= 0) {
          state.lives = 0;
          state.isDead = true;
          state.deathAnimTimer = ssAbyss.deathDurationSec;
          state.deathAnimClock = 0;
          state.hitAnimTimer = 0;
          state.attackAnimTimer = 0;
          state.animState = 'death';
          state.mode = 'gameOver';
          audio.playSfx('game_over');
          startNonLevelMusic(true);
        } else {
          state.hitAnimTimer = ssAbyss.hitDurationSec;
          state.hitAnimClock = 0;
          state.attackAnimTimer = 0;
          audio.playSfx('life_lost');
          respawnAtCheckpoint(true);
        }
        notifyState();
        return;
      }

      var playerBox = getPlayerHitbox();
      var pg = getLevelPrimaryGoal(lvl, rules);

      // Spring pads
      for (var si = 0; si < state.springs.length; si++) {
        var sp = state.springs[si];
        if (sp.bounceTimer > 0) sp.bounceTimer = Math.max(0, sp.bounceTimer - dt);
        if (
          state.playerVy >= -60 &&
          playerBox.x < sp.x + sp.w &&
          playerBox.x + playerBox.w > sp.x &&
          playerBox.y < sp.y + sp.h &&
          playerBox.y + playerBox.h > sp.y
        ) {
          var baseJ = Math.abs(gp.jumpVelocityPxSec || Number(tm.jumpVelocityPxSec) || Math.abs(JUMP_MAP[lvl.jumpPreset] || 710));
          state.playerVy = -(baseJ * 1.38);
          state.isGrounded = false;
          state.ridingPlatformId = null;
          state.ridingPlatformVx = 0;
          state.jumpCarryVx = 0;
          state.coyoteTimer = 0;
          state.coyoteCarryVx = 0;
          state.coyoteSticky = false;
          state.coyoteStickyCfg = null;
          sp.bounceTimer = 0.28;
          audio.playSfx('jump');
        }
      }

      // Checkpoints
      for (var cpi = 0; cpi < state.checkpoints.length; cpi++) {
        var cp = state.checkpoints[cpi];
        if (cp.activateAnimTimer > 0) {
          cp.activateAnimTimer = Math.max(0, cp.activateAnimTimer - dt);
        }
        if (
          !cp.activated &&
          playerBox.x < cp.x + cp.w &&
          playerBox.x + playerBox.w > cp.x &&
          playerBox.y < cp.y + cp.h &&
          playerBox.y + playerBox.h > cp.y
        ) {
          cp.activated = true;
          cp.activateAnimTimer = 0.85;
          state.activeCheckpointId = cp.id;
          state.checkpointX = cp.footX;
          state.checkpointY = cp.footY;
          state.checkpointToastTimer = 2.4;
          state.checkpointToastText = 'Контрольная точка сохранена';
          state.checkpointSnapshot = {
            activeCheckpointId: cp.id,
            collectedCount: state.collectedCount,
            score: state.score,
            checkpointX: cp.footX,
            checkpointY: cp.footY
          };
          spawnParticles(cp.x + cp.w * 0.5, cp.y + cp.h * 0.35, '#20B5A7', 12, 135, 160);
          spawnParticles(cp.x + cp.w * 0.5, cp.y + cp.h * 0.25, '#FACC15', 8, 110, 120);
          audio.playSfx('collect');
          syncMissionProgressToasts();
          notifyState();
        }
      }

      // Collectibles (world coordinates)
      for (var ii = 0; ii < state.items.length; ii++) {
        var it = state.items[ii];
        if (it.collected) continue;
        if (
          playerBox.x < it.x + it.w &&
          playerBox.x + playerBox.w > it.x &&
          playerBox.y < it.y + it.h &&
          playerBox.y + playerBox.h > it.y
        ) {
          it.collected = true;
          state.collectedCount += 1;
          state.collectedByRef[it.ref] = (state.collectedByRef[it.ref] || 0) + 1;
          if (it.isRare) state.rareCollectedCount += 1;
          var healedLifePlat = false;
          var pCx = it.x + it.w * 0.5;
          var pCy = it.y + it.h * 0.5;
          if (it.effect === 'life') {
            var prevLivesPlat = state.lives;
            state.lives = Math.min(state.maxLives || 3, state.lives + 1);
            healedLifePlat = state.lives > prevLivesPlat;
            state.score += it.points;
            state.popups.push({
              x: pCx,
              y: it.y - 6,
              text: healedLifePlat ? '+1 жизнь!' : 'Макс. жизней!',
              color: healedLifePlat ? '#34D399' : '#FB7185',
              life: 1.05
            });
          } else if (it.effect === 'energy') {
            var durSecPlat = it.energyDurationSec || 6;
            state.energyBoostTimer = Math.max(state.energyBoostTimer || 0, durSecPlat);
            state.score += it.points;
            state.popups.push({
              x: pCx,
              y: it.y - 6,
              text: 'Ускорение ' + durSecPlat + 'с!',
              color: '#38BDF8',
              life: 1.05
            });
          } else if (it.effect === 'unlock_door') {
            state.keysCollectedCount = (state.keysCollectedCount || 0) + 1;
            state.score += it.points;
            var allKeysNowPlat = (state.keysCollectedCount || 0) >= Math.max(1, state.keysRequiredCount || 1);
            state.popups.push({
              x: pCx,
              y: it.y - 6,
              text: allKeysNowPlat ? 'Ключ! Портал открыт' : 'Ключ собран!',
              color: '#2DD4BF',
              life: 1.15
            });
            audio.playSfx('portal_open');
          } else if (it.effect === 'bonus') {
            var bonusGainPlat = it.points * 2;
            state.score += bonusGainPlat;
            state.popups.push({
              x: pCx,
              y: it.y - 6,
              text: '+' + bonusGainPlat + '!',
              color: '#FACC15',
              life: 1.05
            });
          } else {
            state.score += it.points;
            if (it.points > 0) {
              state.popups.push({
                x: pCx,
                y: it.y - 4,
                text: '+' + it.points,
                color: '#FACC15',
                life: 0.85
              });
            }
          }
          state.collectFlash = 0.25;
          var isCoin = isCoinCollectible(it);
          if (isCoin) {
            state.coinsCount += 1;
            state.totalCoinsCount += 1;
          }
          spawnCollectiblePickupFx(pCx, pCy, it, healedLifePlat);
          if (it.effect === 'life') audio.playSfx('collect', 'collect-heart');
          else if (it.effect === 'energy') audio.playSfx('collect', 'collect-energy');
          else if (it.effect === 'unlock_door') audio.playSfx('collect', 'collect-key');
          else if (it.effect === 'bonus') audio.playSfx('collect', 'collect-chest');
          else audio.playSfx(isCoin ? 'coin_collect' : 'collect', isCoin ? undefined : 'collect-crystal');
          var mcPickup = resolveMissionConfig(lvl, rules);
          var collectGoalTarget = mcPickup.collectCount > 0 ? mcPickup.collectCount : Math.max(1, Number(pg.targetCount || rules.goalTargetCount) || 5);
          syncMissionProgressToasts();
          if (!mcPickup.reachPortal && pg.type === 'collect_n' && state.collectedCount >= collectGoalTarget) {
            applyLevelCompleteRewards('Собрано нужное число предметов (' + collectGoalTarget + ')!');
            if (state.levelIndex + 1 < projectConfig.levels.length) {
              state.mode = 'levelComplete';
              audio.playSfx('level_complete');
              startNonLevelMusic(true);
            } else {
              state.mode = 'victory';
              audio.playSfx('victory');
              startNonLevelMusic(true);
            }
            notifyState();
            return;
          }
          notifyState();
        }
      }

      // Obstacles / Dynamic Hazards (bombs, falling meteors, rolling boulders, static hazards)
      for (var oj = 0; oj < state.obstacles.length; oj++) {
        var ob = state.obstacles[oj];
        if (ob.hazardType === 'bomb') {
          var bCx = ob.x + ob.w * 0.5;
          var bCy = ob.y + ob.h * 0.5;
          var nearX = clampNum(bCx, playerBox.x, playerBox.x + playerBox.w);
          var nearY = clampNum(bCy, playerBox.y, playerBox.y + playerBox.h);
          var distToHero = Math.hypot(bCx - nearX, bCy - nearY);
          if (ob.bombState === 'idle') {
            if (distToHero <= ob.triggerRadiusPx) {
              ob.bombState = 'warning';
              ob.fuseTimer = ob.fuseSec;
              ob.warningBeepTimer = 0.34;
              audio.playSfx('bomb_warning');
            }
          } else if (ob.bombState === 'warning') {
            ob.fuseTimer -= dt;
            ob.warningBeepTimer -= dt;
            if (ob.warningBeepTimer <= 0 && ob.fuseTimer > 0.08) {
              ob.warningBeepTimer = clampNum(ob.fuseTimer * 0.35, 0.16, 0.42);
              audio.playSfx('bomb_warning');
            }
            if (ob.fuseTimer <= 0) {
              ob.fuseTimer = 0;
              ob.bombState = 'exploded';
              ob.explosionTimer = 0.45;
              audio.playSfx('bomb_explosion');
              spawnParticles(bCx, bCy, '#F97316', 18, 210, 180);
              spawnParticles(bCx, bCy, '#FACC15', 10, 150, 90);
              if (distToHero <= ob.blastRadiusPx) {
                applyHeroDamage(ob.damage || 1, 'player_damage', ob.effect);
                if (state.mode !== 'playing') return;
              }
            }
          } else if (ob.bombState === 'exploded') {
            if (ob.explosionTimer > 0) {
              ob.explosionTimer = Math.max(0, ob.explosionTimer - dt);
            }
          }
          continue;
        }

        if (ob.hazardType === 'falling_meteor') {
          var mHorizDist = Math.abs(state.playerX - (ob.baseX + ob.w * 0.5));
          if (ob.meteorState === 'waiting') {
            if (mHorizDist <= ts * 6.5) {
              if (ob.warningSec > 0) {
                ob.meteorState = 'warning';
                ob.stateTimer = ob.warningSec;
              } else {
                ob.meteorState = 'falling';
                ob.y = -ob.h - 10;
                ob.stateTimer = 0;
              }
            }
          } else if (ob.meteorState === 'warning') {
            ob.stateTimer -= dt;
            if (ob.stateTimer <= 0) {
              ob.meteorState = 'falling';
              ob.y = -ob.h - 10;
              ob.stateTimer = 0;
            }
          } else if (ob.meteorState === 'falling') {
            ob.y += ob.fallSpeed * dt;
            var mBox = getObstacleHitbox(ob, ob.x);
            if (
              playerBox.x < mBox.x + mBox.w &&
              playerBox.x + playerBox.w > mBox.x &&
              playerBox.y < mBox.y + mBox.h &&
              playerBox.y + playerBox.h > mBox.y
            ) {
              spawnParticles(ob.x + ob.w * 0.5, ob.y + ob.h * 0.5, '#FB7185', 12, 160, 220);
              applyHeroDamage(ob.damage || 1, 'player_damage', ob.effect);
              ob.meteorState = ob.fallIntervalSec > 0 ? 'cooldown' : 'done';
              ob.stateTimer = ob.fallIntervalSec;
              ob.y = -ob.h - 24;
              if (state.mode !== 'playing') return;
              continue;
            }
            var mCol = Math.floor((ob.x + ob.w * 0.5) / ts);
            var mBotRow = Math.floor((ob.y + ob.h) / ts);
            var hitGround = mBotRow >= 0 && mBotRow < state.tileRows && isSolidCellActive(mCol, mBotRow) && (ob.y + ob.h >= mBotRow * ts);
            if (hitGround || ob.y > H + 32) {
              if (hitGround) {
                spawnParticles(ob.x + ob.w * 0.5, mBotRow * ts, '#F97316', 10, 140, 240);
              }
              ob.meteorState = ob.fallIntervalSec > 0 ? 'cooldown' : 'done';
              ob.stateTimer = ob.fallIntervalSec;
              ob.y = -ob.h - 24;
            }
          } else if (ob.meteorState === 'cooldown') {
            ob.stateTimer -= dt;
            if (ob.stateTimer <= 0) {
              ob.meteorState = 'waiting';
              ob.stateTimer = 0;
            }
          }
          continue;
        }

        if (ob.hazardType === 'rolling_boulder') {
          if (ob.boulderState === 'idle') {
            var bTriggerDist = Math.max(ts * 8, ob.rollSpanPx + ts * 2);
            if (Math.abs(state.playerX - (ob.x + ob.w * 0.5)) <= bTriggerDist) {
              ob.boulderState = 'rolling';
              ob.dir = state.playerX <= ob.x ? -1 : 1;
              if (ob.dir < 0 && ob.x <= ob.minX && ob.maxX > ob.minX) ob.dir = 1;
              else if (ob.dir > 0 && ob.x >= ob.maxX && ob.maxX > ob.minX) ob.dir = -1;
            }
          } else if (ob.boulderState === 'rolling') {
            var bCenterCol = Math.floor((ob.x + ob.w * 0.5) / ts);
            var bFootRow = Math.floor((ob.y + ob.h + 2) / ts);
            if (!isSolidCellActive(bCenterCol, bFootRow)) {
              ob.vy = Math.min(900, (ob.vy || 0) + GRAVITY * dt);
              ob.y += ob.vy * dt;
              var bLandRow = Math.floor((ob.y + ob.h) / ts);
              if (isSolidCellActive(bCenterCol, bLandRow)) {
                ob.y = bLandRow * ts - ob.h;
                ob.vy = 0;
              }
            }
            var bStep = ob.dir * ob.rollSpeed * dt;
            ob.x += bStep;
            ob.traveledPx += Math.abs(bStep);
            ob.rotation += bStep / Math.max(12, ob.w * 0.5);

            var frontCol = ob.dir < 0 ? Math.floor(ob.x / ts) : Math.floor((ob.x + ob.w) / ts);
            var midRow = Math.floor((ob.y + ob.h * 0.5) / ts);
            if (ob.y > H + 40) {
              ob.boulderState = 'removed';
              continue;
            }
            if (
              isSolidCellActive(frontCol, midRow) ||
              (ob.dir < 0 && ob.x <= ob.minX) ||
              (ob.dir > 0 && ob.x >= ob.maxX) ||
              ob.traveledPx >= ob.maxTravelPx
            ) {
              ob.x = clampNum(ob.x, ob.minX, ob.maxX);
              ob.boulderState = 'stopped';
              spawnParticles(ob.x + ob.w * 0.5, ob.y + ob.h, '#94A3B8', 8, 110, 260);
              continue;
            }
            if (state.invulnTimer <= 0 && state.mode === 'playing') {
              var bBox = getObstacleHitbox(ob, ob.x);
              if (
                playerBox.x < bBox.x + bBox.w &&
                playerBox.x + playerBox.w > bBox.x &&
                playerBox.y < bBox.y + bBox.h &&
                playerBox.y + playerBox.h > bBox.y
              ) {
                applyHeroDamage(ob.damage || 1, 'player_damage', ob.effect);
                if (state.mode !== 'playing') return;
              }
            }
          }
          continue;
        }

        // Static hazard AABB contact
        if (state.invulnTimer <= 0 && state.mode === 'playing') {
          var hitBox = getObstacleHitbox(ob, ob.x);
          if (
            playerBox.x < hitBox.x + hitBox.w &&
            playerBox.x + playerBox.w > hitBox.x &&
            playerBox.y < hitBox.y + hitBox.h &&
            playerBox.y + playerBox.h > hitBox.y
          ) {
            applyHeroDamage(ob.damage || 1, 'player_damage', ob.effect);
            if (state.mode !== 'playing') return;
            break;
          }
        }
      }

      function finishLevelSuccess(reasonText) {
        applyLevelCompleteRewards(reasonText);
        if (state.levelIndex + 1 < projectConfig.levels.length) {
          state.mode = 'levelComplete';
          audio.playSfx('level_complete');
          startNonLevelMusic(true);
        } else {
          state.mode = 'victory';
          audio.playSfx('victory');
          startNonLevelMusic(true);
        }
        notifyState();
      }

      function damageEnemy(en, dmgAmount) {
        if (!en || en.dead || en.dying) return false;
        var dmg = Math.max(1, Number(dmgAmount) || 1);
        state.enemyHitCount = (state.enemyHitCount || 0) + 1;
        en.hp = Math.max(0, (en.hp || 1) - dmg);
        en.hitFlashTimer = 0.28;
        if (en.hp <= 0) {
          en.dying = true;
          en.deathTimer = 0.42;
          en.windupTimer = 0;
          audio.playSfx('enemy_defeat');
          spawnParticles(en.x + en.w * 0.5, en.y + en.h * 0.5, '#A855F7', 12, 160, 220);
          var pts = typeof en.rewardPoints === 'number' ? en.rewardPoints : 25;
          state.score += pts;
          state.popups.push({
            x: en.x + en.w * 0.5,
            y: en.y,
            text: '+' + pts,
            color: '#FACC15',
            life: 0.95
          });
          if (en.tier === 'boss') {
            var anyBossLeft = false;
            for (var bi = 0; bi < state.enemies.length; bi++) {
              if (!state.enemies[bi].dead && !state.enemies[bi].dying && state.enemies[bi].tier === 'boss') {
                anyBossLeft = true;
                break;
              }
            }
            var mcBoss = resolveMissionConfig(lvl, rules);
            if (!anyBossLeft && !mcBoss.reachPortal && pg.type === 'defeat_boss') {
              state.bossDefeated = true;
              finishLevelSuccess('Босс «' + (en.name || 'Босс') + '» повержен!');
              return true;
            }
          }
        } else {
          audio.playSfx('enemy_hit');
          spawnParticles(en.x + en.w * 0.5, en.y + en.h * 0.4, '#FB7185', 6, 120, 200);
          state.popups.push({
            x: en.x + en.w * 0.5,
            y: en.y,
            text: '-' + dmg + ' HP',
            color: '#FB7185',
            life: 0.65
          });
        }
        notifyState();
        return false;
      }

      // Hero projectiles vs enemies & solid walls
      for (var hpjIdx = state.heroProjectiles.length - 1; hpjIdx >= 0; hpjIdx--) {
        var hpj = state.heroProjectiles[hpjIdx];
        hpj.x += hpj.vx * dt;
        hpj.y += hpj.vy * dt;
        hpj.life -= dt;
        if (hpj.life <= 0 || hpj.x < -40 || hpj.x > state.levelLength + 40 || hpj.y < -40 || hpj.y > H + 40) {
          state.heroProjectiles.splice(hpjIdx, 1);
          continue;
        }
        var hpCol = Math.floor(hpj.x / ts);
        var hpRow = Math.floor(hpj.y / ts);
        if (isSolidCellActive(hpCol, hpRow)) {
          state.heroProjectiles.splice(hpjIdx, 1);
          continue;
        }
        for (var hek = 0; hek < state.enemies.length; hek++) {
          var hTarget = state.enemies[hek];
          if (hTarget.dead || hTarget.dying) continue;
          var hBox = getEnemyHitbox(hTarget, hTarget.x);
          if (
            hpj.x + hpj.r > hBox.x &&
            hpj.x - hpj.r < hBox.x + hBox.w &&
            hpj.y + hpj.r > hBox.y &&
            hpj.y - hpj.r < hBox.y + hBox.h
          ) {
            state.heroProjectiles.splice(hpjIdx, 1);
            if (damageEnemy(hTarget, hpj.damage || 1)) return;
            break;
          }
        }
      }

      // Enemies AI, multi-state Boss AI, stomp & melee defeat, projectiles
      for (var ek = 0; ek < state.enemies.length; ek++) {
        var en = state.enemies[ek];
        if (en.dead) continue;
        if (en.dying) {
          en.deathTimer = Math.max(0, (en.deathTimer || 0) - dt);
          en.hitFlashTimer = Math.max(0, (en.hitFlashTimer || 0) - dt);
          en.lastDx = 0;
          en.lastDy = 0;
          if (en.deathTimer <= 0) {
            en.dead = true;
            if (en.canDefeat !== false && en.id && !state.defeatedEnemyIds[en.id]) {
              state.defeatedEnemyIds[en.id] = true;
              state.defeatedEnemyCount = (state.defeatedEnemyCount || 0) + 1;
            }
            if (en.tier === 'boss') {
              var anyBossStillAlive = false;
              for (var biDead = 0; biDead < state.enemies.length; biDead++) {
                if (!state.enemies[biDead].dead && state.enemies[biDead].tier === 'boss') {
                  anyBossStillAlive = true;
                  break;
                }
              }
              if (!anyBossStillAlive) state.bossDefeated = true;
            }
            syncMissionProgressToasts();
            notifyState();
          }
          continue;
        }
        if (en.hitFlashTimer > 0) en.hitFlashTimer = Math.max(0, en.hitFlashTimer - dt);
        if (en.attackTimer > 0) en.attackTimer = Math.max(0, en.attackTimer - dt);
        if (en.windupTimer > 0) en.windupTimer = Math.max(0, en.windupTimer - dt);
        if (en.attackAnimTimer > 0) en.attackAnimTimer = Math.max(0, en.attackAnimTimer - dt);

        var enCx = en.x + en.w * 0.5;
        var enCy = en.y + en.h * 0.5;
        var dxHero = state.playerX - enCx;
        var dyHero = (state.playerY - 26) - enCy;
        var distHero = Math.sqrt(dxHero * dxHero + dyHero * dyHero);
        var seesHero = distHero <= (en.detectRadius || 200);
        var span = Math.max(0, (en.maxX || en.baseX) - (en.minX || en.baseX));
        var moveSpeed = en.speed || 85;

        // Check Hero Melee Slash Hitbox against this enemy
        if (state.heroSlashBox && state.heroSlashTimer > 0 && !state.heroSlashBox.hitIds[ek]) {
          var sb = state.heroSlashBox;
          var slashBoxEnemy = getEnemyHitbox(en, en.x);
          if (
            sb.x < slashBoxEnemy.x + slashBoxEnemy.w &&
            sb.x + sb.w > slashBoxEnemy.x &&
            sb.y < slashBoxEnemy.y + slashBoxEnemy.h &&
            sb.y + sb.h > slashBoxEnemy.y
          ) {
            sb.hitIds[ek] = true;
            if (sb.effectType && sb.effectType !== 'none') {
              spawnMeleeEffectParticles(
                en.x + en.w * 0.5,
                en.y + en.h * 0.45,
                sb.facing || 1,
                sb.effectType,
                sb.effectColor || '#FACC15',
                true
              );
            }
            if (damageEnemy(en, sb.damage || 1)) return;
            if (en.dead || en.dying) continue;
          }
        }

        var prevEnX = en.x;
        var prevEnY = en.y;
        if (en.tier === 'boss') {
          var enraged = en.hp <= Math.max(1, Math.ceil((en.maxHp || 1) * (en.bossPhaseThreshold || 0.5)));
          en.bossTimer = (en.bossTimer || 0) + dt;
          en.facing = dxHero >= 0 ? 1 : -1;
          if (!seesHero) {
            if (span > 10) {
              en.x += (en.dir || 1) * (moveSpeed * 0.7) * dt;
              if (en.x <= en.minX) { en.x = en.minX; en.dir = 1; }
              if (en.x >= en.maxX) { en.x = en.maxX; en.dir = -1; }
              en.facing = en.dir || 1;
            }
            en.bossState = 'patrol';
            en.y = en.baseY;
          } else if (en.bossState === 'telegraph') {
            en.windupTimer = Math.max(en.windupTimer, 0.12);
            if (en.bossTimer >= (enraged ? 0.36 : 0.5)) {
              en.bossTimer = 0;
              var doRanged = (en.attackType === 'ranged' || Math.abs(dxHero) > 130) && (en.attackTimer <= 0);
              if (doRanged) {
                var pLenB = Math.max(1, distHero);
                var bSpd = enraged ? 340 : 285;
                var volleyOffsets = enraged ? [-0.22, 0, 0.22] : [0];
                var baseAng = Math.atan2(dyHero, dxHero);
                for (var vi = 0; vi < volleyOffsets.length; vi++) {
                  var ang = baseAng + volleyOffsets[vi];
                  state.projectiles.push({
                    x: en.x + en.w * 0.5 + en.facing * (en.w * 0.36),
                    y: en.y + en.h * 0.42,
                    vx: Math.cos(ang) * bSpd,
                    vy: clampNum(Math.sin(ang) * bSpd, -150, 150),
                    r: enraged ? 9 : 8,
                    damage: en.damage || 1,
                    color: en.projectileColor || '#F97316',
                    life: 3.1
                  });
                }
                en.attackTimer = enraged ? Math.max(0.85, (en.attackCooldown || 1.5) * 0.72) : (en.attackCooldown || 1.5);
                en.attackAnimTimer = 0.42;
                en.bossState = 'patrol';
              } else {
                en.bossState = 'charge';
                en.chargeDir = en.facing;
                en.attackAnimTimer = 0.45;
              }
            }
          } else if (en.bossState === 'charge') {
            var chargeSpeed = moveSpeed * (enraged ? 2.15 : 1.75);
            en.x = clampNum(en.x + (en.chargeDir || en.facing) * chargeSpeed * dt, en.minX, en.maxX);
            en.y = en.baseY - Math.abs(Math.sin(en.bossTimer * 10)) * (enraged ? 14 : 8);
            if (en.bossTimer >= 0.65 || en.x <= en.minX || en.x >= en.maxX) {
              en.bossTimer = 0;
              en.bossState = 'patrol';
              en.y = en.baseY;
            }
          } else {
            // Patrol / approach phase
            var approachSpd = moveSpeed * (enraged ? 1.2 : 0.95);
            if (Math.abs(dxHero) > 18) {
              en.x = clampNum(en.x + en.facing * approachSpd * dt, en.minX, en.maxX);
            }
            en.y = en.baseY;
            if (en.bossTimer >= (enraged ? 0.95 : 1.35)) {
              en.bossTimer = 0;
              en.bossState = 'telegraph';
              en.windupTimer = 0.4;
            }
          }
        } else if (en.behavior === 'fly') {
          var flyMinX = Math.max(0, en.minX - ts * 1.4);
          var flyMaxX = Math.min(Math.max(0, state.levelLength - en.w), en.maxX + ts * 1.4);
          var flyMinY = typeof en.minY === 'number' ? en.minY : Math.max(20, en.baseY - ts * 2.4);
          var flyMaxY = typeof en.maxY === 'number' ? en.maxY : Math.min(H - en.h - 8, en.baseY + ts * 0.5);
          var homeFlyY = typeof en.hoverBaseY === 'number' ? en.hoverBaseY : en.baseY;
          if (seesHero) {
            en.facing = dxHero >= 0 ? 1 : -1;
            var desiredFlyX = en.attackType === 'ranged'
              ? clampNum(state.playerX - en.facing * Math.max(85, (en.attackRange || 200) * 0.55) - en.w * 0.5, flyMinX, flyMaxX)
              : clampNum(state.playerX - en.w * 0.5, flyMinX, flyMaxX);
            var desiredFlyY = en.attackType === 'ranged'
              ? clampNum(state.playerY - en.h * 1.15, flyMinY, flyMaxY)
              : clampNum(state.playerY - en.h * 0.72, flyMinY, flyMaxY);
            var fDx = desiredFlyX - en.x;
            var fDy = desiredFlyY - en.y;
            var fDist = Math.sqrt(fDx * fDx + fDy * fDy);
            if (fDist > 2) {
              var chaseStep = Math.min(fDist, moveSpeed * 1.15 * dt);
              en.x += (fDx / fDist) * chaseStep;
              en.y += (fDy / fDist) * chaseStep;
            }
            if (en.attackType !== 'ranged' && distHero <= (en.attackRange || 54) && en.attackTimer <= 0) {
              en.windupTimer = 0.36;
              en.attackAnimTimer = 0.38;
              en.attackTimer = en.attackCooldown || 1.2;
            }
          } else {
            if (en.x < en.minX - 2) {
              en.x = Math.min(en.minX, en.x + moveSpeed * 0.9 * dt);
              en.facing = 1;
              en.dir = 1;
            } else if (en.x > en.maxX + 2) {
              en.x = Math.max(en.maxX, en.x - moveSpeed * 0.9 * dt);
              en.facing = -1;
              en.dir = -1;
            } else if (span > 10) {
              en.x += (en.dir || 1) * moveSpeed * dt;
              if (en.x <= en.minX) { en.x = en.minX; en.dir = 1; }
              if (en.x >= en.maxX) { en.x = en.maxX; en.dir = -1; }
              en.facing = en.dir || 1;
            }
            var patrolWaveY = clampNum(homeFlyY + Math.sin(state.runTimer * 2.6 + ek) * Math.round(ts * 0.36), flyMinY, flyMaxY);
            var yRetDelta = patrolWaveY - en.y;
            var maxYRet = moveSpeed * 0.8 * dt;
            if (Math.abs(yRetDelta) <= maxYRet) en.y = patrolWaveY;
            else en.y += Math.sign(yRetDelta) * maxYRet;
          }
        } else if (en.behavior === 'guard') {
          if (seesHero) {
            en.facing = dxHero >= 0 ? 1 : -1;
            if (Math.abs(dxHero) > 8) {
              en.x = clampNum(en.x + en.facing * (moveSpeed * 1.25) * dt, en.minX, en.maxX);
            }
            if (distHero <= (en.attackRange || 54) && en.attackTimer <= 0) {
              en.windupTimer = 0.36;
              en.attackAnimTimer = 0.38;
              en.attackTimer = en.attackCooldown || 1.2;
            }
          } else {
            var postDx = en.baseX - en.x;
            if (Math.abs(postDx) > 2) {
              var retStep = Math.min(Math.abs(postDx), moveSpeed * 0.78 * dt);
              en.x += Math.sign(postDx) * retStep;
              en.facing = postDx >= 0 ? 1 : -1;
            } else {
              en.x = en.baseX;
              en.facing = Math.floor((state.runTimer + ek) / 1.8) % 2 === 0 ? 1 : -1;
            }
          }
          en.y = en.baseY;
        } else if (en.behavior === 'chase') {
          if (seesHero) {
            en.facing = dxHero >= 0 ? 1 : -1;
            if (Math.abs(dxHero) > 8) {
              en.x = clampNum(en.x + en.facing * (moveSpeed * 1.32) * dt, en.minX, en.maxX);
            }
            if (distHero <= (en.attackRange || 52) && en.attackTimer <= 0) {
              en.windupTimer = 0.36;
              en.attackAnimTimer = 0.38;
              en.attackTimer = en.attackCooldown || 1.2;
            }
          } else if (span > 10) {
            en.x += (en.dir || 1) * (moveSpeed * 0.65) * dt;
            if (en.x <= en.minX) { en.x = en.minX; en.dir = 1; }
            if (en.x >= en.maxX) { en.x = en.maxX; en.dir = -1; }
            en.facing = en.dir || 1;
          }
          en.y = en.baseY;
        } else if (en.behavior === 'ranged') {
          if (seesHero) {
            en.facing = dxHero >= 0 ? 1 : -1;
            var prefRange = en.attackRange || 240;
            if (distHero < prefRange * 0.36 && span > 10) {
              en.x = clampNum(en.x - en.facing * (moveSpeed * 0.65) * dt, en.minX, en.maxX);
            } else if (distHero > prefRange * 0.76 && span > 10) {
              en.x = clampNum(en.x + en.facing * (moveSpeed * 0.68) * dt, en.minX, en.maxX);
            }
          } else if (span > 10) {
            en.x += (en.dir || 1) * (moveSpeed * 0.75) * dt;
            if (en.x <= en.minX) { en.x = en.minX; en.dir = 1; }
            if (en.x >= en.maxX) { en.x = en.maxX; en.dir = -1; }
            en.facing = en.dir || 1;
          }
          en.y = en.baseY;
        } else {
          // Patrol
          if (span > 10) {
            en.x += (en.dir || 1) * moveSpeed * dt;
            if (en.x <= en.minX) { en.x = en.minX; en.dir = 1; }
            if (en.x >= en.maxX) { en.x = en.maxX; en.dir = -1; }
            en.facing = en.dir || 1;
          } else {
            en.x = en.baseX;
          }
          en.y = en.baseY;
        }
        en.lastDx = en.x - prevEnX;
        en.lastDy = en.y - prevEnY;
        var enMovedDist = Math.abs(en.lastDx || 0) + Math.abs(en.lastDy || 0);
        var enMoveSpeedPx = dt > 0 ? (enMovedDist / dt) : 0;
        if (en.canFly || en.behavior === 'fly' || enMoveSpeedPx > 4) {
          en.moveAnimTime = (en.moveAnimTime || 0) + dt;
        } else {
          en.idleAnimTime = (en.idleAnimTime || 0) + dt;
        }

        // Non-boss ranged attack firing (for ranged behavior OR fly with attackType === 'ranged')
        if (en.tier !== 'boss' && (en.behavior === 'ranged' || en.attackType === 'ranged') && seesHero && distHero <= (en.attackRange || 260) && en.attackTimer <= 0) {
          en.facing = dxHero >= 0 ? 1 : -1;
          en.windupTimer = 0.36;
          en.attackAnimTimer = 0.44;
          en.attackTimer = en.attackCooldown || 1.85;
          var pLen = Math.max(1, distHero);
          var pSpeed = 290;
          state.projectiles.push({
            x: en.x + en.w * 0.5 + en.facing * (en.w * 0.34),
            y: en.y + en.h * 0.44,
            vx: (dxHero / pLen) * pSpeed,
            vy: clampNum((dyHero / pLen) * pSpeed, -110, 110),
            r: 7,
            damage: en.damage || 1,
            color: en.projectileColor || '#38BDF8',
            life: 2.8
          });
        }

        en.nearHero = distHero <= (en.detectRadius || 200) + 35;

        if (state.mode === 'playing') {
          var eBox = getEnemyHitbox(en, en.x);
          if (
            playerBox.x < eBox.x + eBox.w &&
            playerBox.x + playerBox.w > eBox.x &&
            playerBox.y < eBox.y + eBox.h &&
            playerBox.y + playerBox.h > eBox.y
          ) {
            var stompHit = state.playerVy > 35 && state.playerY <= (eBox.y + eBox.h * 0.58);
            if (stompHit) {
              state.playerVy = -480;
              state.isGrounded = false;
              state.invulnTimer = Math.max(state.invulnTimer, 0.25);
              if (damageEnemy(en, 1)) return;
              continue;
            }

            if (state.invulnTimer <= 0) {
              var dmgAmount = Math.max(1, en.damage || 1);
              en.windupTimer = 0.32;
              en.attackAnimTimer = 0.36;
              applyHeroDamage(dmgAmount, 'player_damage', en.effect);
              break;
            }
          }
        }
      }

      // Enemy projectiles
      for (var prjIdx = state.projectiles.length - 1; prjIdx >= 0; prjIdx--) {
        var prj = state.projectiles[prjIdx];
        prj.x += prj.vx * dt;
        prj.y += prj.vy * dt;
        prj.life -= dt;
        if (prj.life <= 0 || prj.x < -40 || prj.x > state.levelLength + 40 || prj.y < -40 || prj.y > H + 40) {
          state.projectiles.splice(prjIdx, 1);
          continue;
        }
        var pCol = Math.floor(prj.x / ts);
        var pRow = Math.floor(prj.y / ts);
        if (isSolidCellActive(pCol, pRow)) {
          state.projectiles.splice(prjIdx, 1);
          continue;
        }
        if (
          state.invulnTimer <= 0 &&
          state.mode === 'playing' &&
          prj.x + prj.r > playerBox.x &&
          prj.x - prj.r < playerBox.x + playerBox.w &&
          prj.y + prj.r > playerBox.y &&
          prj.y - prj.r < playerBox.y + playerBox.h
        ) {
          state.projectiles.splice(prjIdx, 1);
          applyHeroDamage(Math.max(1, prj.damage || 1), 'player_damage', 'lose_life');
          break;
        }
      }

      // Floating combat/score popups
      for (var popIdx = state.popups.length - 1; popIdx >= 0; popIdx--) {
        var pop = state.popups[popIdx];
        pop.y -= 38 * dt;
        pop.life -= dt;
        if (pop.life <= 0) state.popups.splice(popIdx, 1);
      }

      // Finish portal overlap check -> smooth 6-step portal entry transition
      if (state.mode === 'playing' && state.portalBox && !(state.portalTransition && state.portalTransition.active)) {
        var pb = state.portalBox;
        if (
          playerBox.x < pb.x + pb.w &&
          playerBox.x + playerBox.w > pb.x &&
          playerBox.y < pb.y + pb.h &&
          playerBox.y + playerBox.h > pb.y
        ) {
          var mPortalEval = evaluateMissionStatus();
          if (mPortalEval.firstBlockerHint) {
            var hadPortalHint = state.portalHintTimer > 0;
            state.portalHintTimer = 2.0;
            state.portalHintText = mPortalEval.firstBlockerHint;
            if (!hadPortalHint) notifyState();
          } else {
            var pCenterX = pb.drawX + (state.tileSize || 45) * 0.5;
            var pCenterY = pb.footY - 22;
            state.portalTransition = {
              active: true,
              timer: 0,
              duration: 0.85,
              startX: state.playerX,
              startY: state.playerY,
              targetX: pCenterX,
              targetY: pCenterY,
              reasonText: (mPortalEval.subtaskCount > 0 && mPortalEval.allSubtasksDone)
                ? 'Все задания миссии выполнены и портал достигнут!'
                : 'Портал достигнут!',
              flashTriggered: false
            };
            state.playerVx = 0;
            state.playerVy = 0;
            state.heldLeft = false;
            state.heldRight = false;
            state.touchLeft = false;
            state.touchRight = false;
            state.invulnTimer = 2.0;
            spawnParticles(pCenterX, pb.footY - 56, '#FACC15', 18, 210, 40);
            spawnParticles(pCenterX, pb.footY - 56, '#20B5A7', 14, 175, 20);
            audio.playSfx('portal_open');
            notifyState();
          }
        }
      }
    }

    function update(dt) {
      state.menuAnimTimer = (state.menuAnimTimer || 0) + dt;
      if (state.mode !== 'playing') return;
      var lvl = currentLevel();
      var rules = getRules();
      state.runTimer += dt;
      if (state.checkpointToastTimer > 0) {
        state.checkpointToastTimer = Math.max(0, state.checkpointToastTimer - dt);
        if (state.checkpointToastTimer === 0) notifyState();
      }
      if (state.portalTransition && state.portalTransition.active) {
        var ptr = state.portalTransition;
        ptr.timer += dt;
        updateParticles(dt);
        var tp = clampNum(ptr.timer / Math.max(0.1, ptr.duration), 0, 1);
        var ease = 1 - Math.pow(1 - tp, 2);
        state.playerX = ptr.startX + (ptr.targetX - ptr.startX) * ease;
        state.playerY = ptr.startY + (ptr.targetY - ptr.startY) * ease;
        if (tp >= 0.45 && !ptr.flashTriggered) {
          ptr.flashTriggered = true;
          spawnParticles(ptr.targetX, ptr.targetY - 28, '#FEF08A', 20, 240, 20);
        }
        if (tp >= 1) {
          var finalReason = ptr.reasonText || 'Портал достигнут!';
          ptr.active = false;
          applyLevelCompleteRewards(finalReason);
          if (state.levelIndex + 1 < projectConfig.levels.length) {
            state.mode = 'levelComplete';
            audio.playSfx('level_complete');
            startNonLevelMusic(true);
          } else {
            state.mode = 'victory';
            audio.playSfx('victory');
            startNonLevelMusic(true);
          }
          notifyState();
        }
        return;
      }
      state.timeElapsed += dt;
      state.heroAssetWaitSec = (state.heroAssetWaitSec || 0) + dt;
      if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
      if (state.collectFlash > 0) state.collectFlash = Math.max(0, state.collectFlash - dt);
      if (state.portalHintTimer > 0) {
        state.portalHintTimer = Math.max(0, state.portalHintTimer - dt);
        if (state.portalHintTimer === 0) notifyState();
      }
      if (state.missionToastTimer > 0) {
        state.missionToastTimer = Math.max(0, state.missionToastTimer - dt);
        if (state.missionToastTimer === 0) {
          state.missionToastText = '';
          notifyState();
        }
      }

      if (state.timeRemaining !== null) {
        var prevSec = Math.ceil(state.timeRemaining);
        state.timeRemaining = Math.max(0, state.timeRemaining - dt);
        if (Math.ceil(state.timeRemaining) !== prevSec) {
          notifyState();
        }
        if (state.timeRemaining <= 0) {
          state.timeUp = true;
          var mcTimeout = resolveMissionConfig(lvl, rules);
          if (!mcTimeout.hasStructured && rules.timeUpOutcome === 'finish') {
            applyLevelCompleteRewards('Время вышло — уровень завершён!');
            if (state.levelIndex + 1 < projectConfig.levels.length) {
              state.mode = 'levelComplete';
              audio.playSfx('level_complete');
              startNonLevelMusic(true);
            } else {
              state.mode = 'victory';
              audio.playSfx('victory');
              startNonLevelMusic(true);
            }
          } else {
            state.mode = 'gameOver';
            audio.playSfx('game_over');
            startNonLevelMusic(true);
          }
          notifyState();
          return;
        }
      }

      if (isPlatformerLevel(lvl)) {
        updatePlatformer(dt, lvl, rules);
        return;
      }

      // Auto-runner physics & loop (preserved 100%)
      if (state.heroAttackCooldown > 0) state.heroAttackCooldown = Math.max(0, state.heroAttackCooldown - dt);
      if (state.heroSlashTimer > 0) {
        state.heroSlashTimer = Math.max(0, state.heroSlashTimer - dt);
        if (state.heroSlashTimer <= 0) state.heroSlashBox = null;
      }
      if (state.attackAnimTimer > 0) {
        state.attackAnimTimer = Math.max(0, state.attackAnimTimer - dt);
        state.attackAnimClock = (state.attackAnimClock || 0) + dt;
      }
      if (state.hitAnimTimer > 0) {
        state.hitAnimTimer = Math.max(0, state.hitAnimTimer - dt);
        state.hitAnimClock = (state.hitAnimClock || 0) + dt;
      }
      var speed = SPEED_MAP[lvl.speedPreset] || 340;
      if (state.energyBoostTimer > 0) {
        state.energyBoostTimer = Math.max(0, state.energyBoostTimer - dt);
        speed = Math.round(speed * 1.25);
      }
      state.scrollX += speed * dt;
      state.bgOffset += speed * 0.25 * dt;
      state.moveAnimTimer += dt;
      if (!state.hasMoved && state.scrollX > 40) {
        state.hasMoved = true;
        notifyState();
      }

      var prevGroundedRunner = Boolean(state.isGrounded);
      if (!state.isGrounded) {
        state.playerVy += GRAVITY * dt;
        state.playerY += state.playerVy * dt;
        if (state.playerY >= GROUND_Y) {
          state.playerY = GROUND_Y;
          state.playerVy = 0;
          state.isGrounded = true;
        }
      }
      if (!prevGroundedRunner && state.isGrounded) {
        state.landTimer = 0.11;
      } else if (state.isGrounded) {
        state.landTimer = Math.max(0, (state.landTimer || 0) - dt);
      } else {
        state.landTimer = 0;
      }
      state.wasGrounded = state.isGrounded;
      if (!state.isGrounded) {
        state.airAnimTimer = (state.airAnimTimer || 0) + dt;
      } else {
        state.airAnimTimer = 0;
      }
      state.animState = resolveHeroAnimState(false);

      updateParticles(dt);

      var playerBox = getPlayerHitbox();
      var pg = getLevelPrimaryGoal(lvl, rules);

      // Collectibles
      for (var i = 0; i < state.items.length; i++) {
        var it = state.items[i];
        if (it.collected) continue;
        var sx = PLAYER_X + (it.x - state.scrollX);
        if (sx < -80 || sx > W + 80) continue;
        if (
          playerBox.x < sx + it.w &&
          playerBox.x + playerBox.w > sx &&
          playerBox.y < it.y + it.h &&
          playerBox.y + playerBox.h > it.y
        ) {
          it.collected = true;
          state.collectedCount += 1;
          state.collectedByRef[it.ref] = (state.collectedByRef[it.ref] || 0) + 1;
          if (it.isRare) state.rareCollectedCount += 1;
          var healedLifeAuto = false;
          var aCx = it.x + it.w * 0.5;
          var aCy = it.y + it.h * 0.5;
          if (it.effect === 'life') {
            var prevLivesAuto = state.lives;
            state.lives = Math.min(state.maxLives || 3, state.lives + 1);
            healedLifeAuto = state.lives > prevLivesAuto;
            state.score += it.points;
            state.popups.push({
              x: aCx,
              y: it.y - 6,
              text: healedLifeAuto ? '+1 жизнь!' : 'Макс. жизней!',
              color: healedLifeAuto ? '#34D399' : '#FB7185',
              life: 1.05
            });
          } else if (it.effect === 'energy') {
            var durSecAuto = it.energyDurationSec || 6;
            state.energyBoostTimer = Math.max(state.energyBoostTimer || 0, durSecAuto);
            state.score += it.points;
            state.popups.push({
              x: aCx,
              y: it.y - 6,
              text: 'Ускорение ' + durSecAuto + 'с!',
              color: '#38BDF8',
              life: 1.05
            });
          } else if (it.effect === 'unlock_door') {
            state.keysCollectedCount = (state.keysCollectedCount || 0) + 1;
            state.score += it.points;
            var allKeysNowAuto = (state.keysCollectedCount || 0) >= Math.max(1, state.keysRequiredCount || 1);
            state.popups.push({
              x: aCx,
              y: it.y - 6,
              text: allKeysNowAuto ? 'Ключ! Портал открыт' : 'Ключ собран!',
              color: '#2DD4BF',
              life: 1.15
            });
            audio.playSfx('portal_open');
          } else if (it.effect === 'bonus') {
            var bonusGainAuto = it.points * 2;
            state.score += bonusGainAuto;
            state.popups.push({
              x: aCx,
              y: it.y - 6,
              text: '+' + bonusGainAuto + '!',
              color: '#FACC15',
              life: 1.05
            });
          } else {
            state.score += it.points;
            if (it.points > 0) {
              state.popups.push({
                x: aCx,
                y: it.y - 4,
                text: '+' + it.points,
                color: '#FACC15',
                life: 0.85
              });
            }
          }
          state.collectFlash = 0.25;
          var isCoinAuto = isCoinCollectible(it);
          if (isCoinAuto) {
            state.coinsCount += 1;
            state.totalCoinsCount += 1;
          }
          spawnCollectiblePickupFx(aCx, aCy, it, healedLifeAuto);
          if (it.effect === 'life') audio.playSfx('collect', 'collect-heart');
          else if (it.effect === 'energy') audio.playSfx('collect', 'collect-energy');
          else if (it.effect === 'unlock_door') audio.playSfx('collect', 'collect-key');
          else if (it.effect === 'bonus') audio.playSfx('collect', 'collect-chest');
          else audio.playSfx(isCoinAuto ? 'coin_collect' : 'collect', isCoinAuto ? undefined : 'collect-crystal');
          var mcAutoPick = resolveMissionConfig(lvl, rules);
          var collectGoalTarget = mcAutoPick.collectCount > 0 ? mcAutoPick.collectCount : Math.max(1, Number(pg.targetCount || rules.goalTargetCount) || 5);
          syncMissionProgressToasts();
          if (!mcAutoPick.reachPortal && pg.type === 'collect_n' && state.collectedCount >= collectGoalTarget) {
            applyLevelCompleteRewards('Собрано нужное число предметов (' + collectGoalTarget + ')!');
            if (state.levelIndex + 1 < projectConfig.levels.length) {
              state.mode = 'levelComplete';
              audio.playSfx('level_complete');
              startNonLevelMusic(true);
            } else {
              state.mode = 'victory';
              audio.playSfx('victory');
              startNonLevelMusic(true);
            }
            notifyState();
            return;
          }
          notifyState();
        }
      }

      // Obstacles & Hazards
      if (state.invulnTimer <= 0) {
        for (var j = 0; j < state.obstacles.length; j++) {
          var ob = state.obstacles[j];
          var ox = PLAYER_X + (ob.x - state.scrollX);
          if (ox < -100 || ox > W + 100) continue;
          var hitBox = getObstacleHitbox(ob, ox);
          if (
            playerBox.x < hitBox.x + hitBox.w &&
            playerBox.x + playerBox.w > hitBox.x &&
            playerBox.y < hitBox.y + hitBox.h &&
            playerBox.y + playerBox.h > hitBox.y
          ) {
            applyHeroDamage(1, 'player_damage', ob.effect);
            break;
          }
        }
      }

      // Enemies (patrol / fly / guard)
      for (var k = 0; k < state.enemies.length; k++) {
        var en = state.enemies[k];
        if (en.behavior === 'patrol') {
          en.x = en.baseX + Math.sin(state.runTimer * 2.4 + k) * 48;
          en.y = GROUND_Y - 62;
        } else if (en.behavior === 'fly') {
          en.x = en.baseX + Math.cos(state.runTimer * 1.8 + k) * 30;
          en.y = GROUND_Y - 122 + Math.sin(state.runTimer * 3.2 + k) * 26;
        } else {
          en.x = en.baseX;
          en.y = GROUND_Y - 62 - Math.abs(Math.sin(state.runTimer * 3.4 + k)) * 24;
        }

        if (state.invulnTimer <= 0) {
          var ex = PLAYER_X + (en.x - state.scrollX);
          if (ex >= -100 && ex <= W + 100) {
            var eBox = getEnemyHitbox(en, ex);
            if (
              playerBox.x < eBox.x + eBox.w &&
              playerBox.x + playerBox.w > eBox.x &&
              playerBox.y < eBox.y + eBox.h &&
              playerBox.y + playerBox.h > eBox.y
            ) {
              applyHeroDamage(1, 'obstacle_hit', en.effect);
              break;
            }
          }
        }
      }

      // Finish line check (never complete early on collect_and_portal if items remain!)
      if (state.scrollX >= state.levelLength && state.mode === 'playing') {
        var autoEval = evaluateMissionStatus();
        var mcAuto = autoEval.mc;
        if (mcAuto.collectCount > 0 && state.collectedCount < mcAuto.collectCount) {
          var colRefs = (lvl.collectibleRefs && lvl.collectibleRefs.length) ? lvl.collectibleRefs : ['preset:col:forest-berry'];
          var extStart = state.levelLength;
          state.levelLength += 520;
          state.items.push({
            x: extStart + 220,
            y: GROUND_Y - 90,
            w: 44,
            h: 44,
            ref: mcAuto.collectObjectRef || colRefs[0],
            collected: false,
            effect: inferCollectibleEffect(mcAuto.collectObjectRef || colRefs[0], lvl.collectibleEffect),
            points: lvl.collectiblePoints || 1,
            isRare: false
          });
          state.items.push({
            x: extStart + 380,
            y: GROUND_Y - 120,
            w: 44,
            h: 44,
            ref: mcAuto.collectObjectRef || colRefs[colRefs.length > 1 ? 1 : 0],
            collected: false,
            effect: inferCollectibleEffect(mcAuto.collectObjectRef || colRefs[colRefs.length > 1 ? 1 : 0], lvl.collectibleEffect),
            points: lvl.collectiblePoints || 1,
            isRare: false
          });
          notifyState();
          return;
        }

        applyLevelCompleteRewards(
          (autoEval.subtaskCount > 0 && autoEval.allSubtasksDone)
            ? 'Все задания миссии выполнены и портал достигнут!'
            : 'Портал достигнут!'
        );
        if (state.levelIndex + 1 < projectConfig.levels.length) {
          state.mode = 'levelComplete';
          audio.playSfx('level_complete');
          startNonLevelMusic(true);
        } else {
          state.mode = 'victory';
          audio.playSfx('victory');
          startNonLevelMusic(true);
        }
        notifyState();
      }
    }

    var BRIGHTNESS_ALPHA_MAP = { natural: 0, light: 0.1, lighter: 0.18 };
    function resolveBrightnessAlpha(val) {
      if (!val) return BRIGHTNESS_ALPHA_MAP.light;
      return typeof BRIGHTNESS_ALPHA_MAP[val] === 'number' ? BRIGHTNESS_ALPHA_MAP[val] : BRIGHTNESS_ALPHA_MAP.light;
    }

    function resolveLevelContrastVeil(contrast) {
      if (contrast === 'softer') {
        return { alpha: 0.24, color: 'rgba(244, 248, 247, 0.24)' };
      }
      if (contrast === 'lighter') {
        return { alpha: 0.42, color: 'rgba(255, 255, 255, 0.42)' };
      }
      return { alpha: 0, color: 'rgba(255, 255, 255, 0)' };
    }

    function inferRuntimeDecorPlacement(ref) {
      var text = String(ref || '').toLowerCase();
      if (
        text.indexOf('decor-crystals') !== -1 ||
        text.indexOf('decor-glow') !== -1 ||
        text.indexOf('decor-lantern') !== -1 ||
        /кристалл|crystal|glow|sparkle|effect|свеч|огон|фонар|облак|звезд|маги|aurora|particle|парящ|floating/i.test(text)
      ) {
        return 'floating';
      }
      if (/фон|background|задн|дальн|горизонт/i.test(text)) {
        return 'background';
      }
      if (/платформ|мостик|полк|карниз/i.test(text)) {
        return 'platform';
      }
      return 'ground';
    }

    function computeCoverDrawRect(srcW, srcH, dstW, dstH) {
      var safeSrcW = Math.max(1, srcW);
      var safeSrcH = Math.max(1, srcH);
      var srcRatio = safeSrcW / safeSrcH;
      var dstRatio = Math.max(1, dstW) / Math.max(1, dstH);
      if (srcRatio > dstRatio) {
        var sw = Math.round(safeSrcH * dstRatio);
        return { sx: Math.round((safeSrcW - sw) / 2), sy: 0, sw: sw, sh: safeSrcH };
      }
      var sh = Math.round(safeSrcW / dstRatio);
      return { sx: 0, sy: Math.round((safeSrcH - sh) / 2), sw: safeSrcW, sh: sh };
    }

    var spriteBoundsCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
    var platformBoundsCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
    function getSpriteContentBounds(img, alphaMinOpt) {
      if (!img) return null;
      // Unified >= 24 alpha threshold aligned with editor normalization (replaces legacy > 80 threshold)
      var alphaMin = typeof alphaMinOpt === 'number' ? alphaMinOpt : 24;
      var activeCache = alphaMin !== 24 ? platformBoundsCache : spriteBoundsCache;
      if (activeCache && activeCache.has(img)) {
        return activeCache.get(img);
      }
      var w = Math.max(1, img.naturalWidth || 1);
      var h = Math.max(1, img.naturalHeight || 1);
      var fallback = { x: 0, y: 0, w: w, h: h, footW: w, anchorXRatio: 0.5 };
      if (typeof document === 'undefined' || !document.createElement) return fallback;
      try {
        var sampleScale = Math.min(1, 200 / Math.max(w, h));
        var sw = Math.max(1, Math.round(w * sampleScale));
        var sh = Math.max(1, Math.round(h * sampleScale));
        var sCanvas = document.createElement('canvas');
        sCanvas.width = sw;
        sCanvas.height = sh;
        var sCtx = sCanvas.getContext('2d');
        if (!sCtx || !sCtx.getImageData) return fallback;
        sCtx.clearRect(0, 0, sw, sh);
        sCtx.drawImage(img, 0, 0, sw, sh);
        var imgData = sCtx.getImageData(0, 0, sw, sh);
        var data = imgData && imgData.data;
        if (!data) return fallback;
        var minX = sw, minY = sh, maxX = -1, maxY = -1;
        var colCounts = new Array(sw);
        for (var ci0 = 0; ci0 < sw; ci0++) colCounts[ci0] = 0;
        for (var y = 0; y < sh; y++) {
          for (var x = 0; x < sw; x++) {
            if (data[(y * sw + x) * 4 + 3] >= alphaMin) {
              colCounts[x] += 1;
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX < minX || maxY < minY) {
          if (activeCache) activeCache.set(img, fallback);
          return fallback;
        }
        var maxColCount = 0;
        for (var cx0 = minX; cx0 <= maxX; cx0++) {
          if (colCounts[cx0] > maxColCount) maxColCount = colCounts[cx0];
        }
        var coreThreshold = Math.max(2, Math.round(maxColCount * 0.55));
        var coreWeightedSumX = 0;
        var coreWeightTotal = 0;
        for (var cx1 = minX; cx1 <= maxX; cx1++) {
          if (colCounts[cx1] >= coreThreshold) {
            coreWeightedSumX += (cx1 + 0.5) * colCounts[cx1];
            coreWeightTotal += colCounts[cx1];
          }
        }
        var footStartY = Math.max(minY, maxY - Math.floor((maxY - minY + 1) * 0.18));
        var footMinX = maxX;
        var footMaxX = minX;
        var footSumX = 0;
        var footCount = 0;
        var foundFoot = false;
        for (var fy = footStartY; fy <= maxY; fy++) {
          for (var fx = minX; fx <= maxX; fx++) {
            if (data[(fy * sw + fx) * 4 + 3] >= alphaMin) {
              if (fx < footMinX) footMinX = fx;
              if (fx > footMaxX) footMaxX = fx;
              footSumX += fx;
              footCount += 1;
              foundFoot = true;
            }
          }
        }
        var natScaleX = w / sw;
        var natScaleY = h / sh;
        var resX = Math.max(0, Math.round(minX * natScaleX));
        var resY = Math.max(0, Math.round(minY * natScaleY));
        var resX1 = Math.min(w, Math.round((maxX + 1) * natScaleX));
        var resY1 = Math.min(h, Math.round((maxY + 1) * natScaleY));
        var resW = Math.max(1, resX1 - resX);
        var resH = Math.max(1, resY1 - resY);
        var resFootW = foundFoot && footMaxX >= footMinX
          ? Math.max(1, Math.round((footMaxX - footMinX + 1) * natScaleX))
          : resW;
        var resAnchorRatio = 0.5;
        if (foundFoot && footCount > 0) {
          var footCenterRaw = (footSumX / footCount + 0.5) * natScaleX;
          resAnchorRatio = clampNum((footCenterRaw - resX) / Math.max(1, resW), 0.22, 0.78);
        } else if (coreWeightTotal > 0) {
          var coreCenterRaw = (coreWeightedSumX / coreWeightTotal) * natScaleX;
          resAnchorRatio = clampNum((coreCenterRaw - resX) / Math.max(1, resW), 0.22, 0.78);
        }
        var res = {
          x: resX,
          y: resY,
          w: resW,
          h: resH,
          footW: resFootW,
          anchorXRatio: resAnchorRatio
        };
        if (activeCache) activeCache.set(img, res);
        return res;
      } catch (e) {
        if (activeCache) activeCache.set(img, fallback);
        return fallback;
      }
    }

    function computeProportionalSpriteRect(srcW, srcH, bounds, maxW, targetH, centerX, groundY, opts) {
      var safeSrcW = Math.max(1, srcW || 1);
      var safeSrcH = Math.max(1, srcH || 1);
      var b = (bounds && bounds.w > 0 && bounds.h > 0) ? bounds : { x: 0, y: 0, w: safeSrcW, h: safeSrcH, anchorXRatio: 0.5 };
      if (!opts) {
        var scaleLegacy = Math.min(Math.max(8, maxW) / Math.max(1, b.w), Math.max(8, targetH) / Math.max(1, b.h));
        return {
          x: centerX - (b.x + b.w * 0.5) * scaleLegacy,
          y: groundY - (b.y + b.h) * scaleLegacy,
          w: safeSrcW * scaleLegacy,
          h: safeSrcH * scaleLegacy
        };
      }
      var effMaxW = opts.animState === 'attack'
        ? Math.max(Math.max(8, maxW), Math.round(Math.max(8, targetH) * 1.40))
        : Math.max(Math.max(8, maxW), Math.round(Math.max(8, targetH) * 1.02));
      var baseScale = Math.min(effMaxW / Math.max(1, b.w), Math.max(8, targetH) / Math.max(1, b.h));
      var stateScale = clampNum(Number(opts.stateScale) || 1, 0.6, 1.5);
      var scale = baseScale * stateScale;
      var virtualSize = Math.max(32, Number(opts.virtualSize) || 128);
      var pxPerUnit = Math.max(8, targetH) / virtualSize;
      var anchorXRatio = clampNum((typeof b.anchorXRatio === 'number') ? b.anchorXRatio : 0.5, 0.15, 0.85);
      var finalX = centerX + (Number(opts.rawOffsetX) || 0) + (Number(opts.offsetX) || 0) * pxPerUnit;
      var finalY = groundY + (Number(opts.rawOffsetY) || 0) + (Number(opts.offsetY) || 0) * pxPerUnit;
      return {
        x: finalX - (b.x + b.w * anchorXRatio) * scale,
        y: finalY - (b.y + b.h) * scale,
        w: safeSrcW * scale,
        h: safeSrcH * scale
      };
    }

    var unifiedRunBoundsCache = {};
    function getRunFramesUnifiedBounds(refs, expectedW, expectedH) {
      if (!refs || refs.length < 2) return null;
      var loadedImgs = [];
      for (var ri = 0; ri < refs.length; ri++) {
        var rImg = getImg(refs[ri]);
        if (rImg && rImg.complete && rImg.naturalWidth > 0) {
          if (rImg.naturalWidth !== expectedW || rImg.naturalHeight !== expectedH) {
            return null;
          }
          loadedImgs.push(rImg);
        }
      }
      if (loadedImgs.length < 2) return null;
      var cacheKey = refs.join('|') + ':' + loadedImgs.length + ':' + expectedW + 'x' + expectedH;
      if (unifiedRunBoundsCache[cacheKey]) {
        return unifiedRunBoundsCache[cacheKey];
      }
      var minX = expectedW, minY = expectedH, maxX = -1, maxY = -1;
      var anchorCenterSum = 0;
      var anchorCount = 0;
      for (var li = 0; li < loadedImgs.length; li++) {
        var b = getSpriteContentBounds(loadedImgs[li]);
        if (!b) continue;
        if (b.x < minX) minX = b.x;
        if (b.y < minY) minY = b.y;
        if (b.x + b.w > maxX) maxX = b.x + b.w;
        if (b.y + b.h > maxY) maxY = b.y + b.h;
        var bAnchor = typeof b.anchorXRatio === 'number' ? b.anchorXRatio : 0.5;
        anchorCenterSum += b.x + b.w * bAnchor;
        anchorCount += 1;
      }
      if (maxX <= minX || maxY <= minY) return null;
      var unifiedW = maxX - minX;
      var unifiedAnchorRatio = anchorCount > 0
        ? clampNum((anchorCenterSum / anchorCount - minX) / Math.max(1, unifiedW), 0.15, 0.85)
        : 0.5;
      var unified = { x: minX, y: minY, w: unifiedW, h: maxY - minY, anchorXRatio: unifiedAnchorRatio };
      unifiedRunBoundsCache[cacheKey] = unified;
      return unified;
    }

    var spriteSurfaceCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
    var bgSurfaceCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

    function canUseOffscreenSurfaceCache(img) {
      return Boolean(
        img &&
        typeof document !== 'undefined' &&
        typeof HTMLCanvasElement !== 'undefined' &&
        typeof HTMLImageElement !== 'undefined' &&
        (canvas instanceof HTMLCanvasElement) &&
        (img instanceof HTMLImageElement) &&
        img.complete &&
        img.naturalWidth > 0
      );
    }

    function renderCrispScaledCanvas(srcImg, sx, sy, sw, sh, dstW, dstH) {
      var safeSw = Math.max(1, sw);
      var safeSh = Math.max(1, sh);
      var safeDstW = Math.max(1, Math.round(dstW));
      var safeDstH = Math.max(1, Math.round(dstH));
      var out = document.createElement('canvas');
      out.width = safeDstW;
      out.height = safeDstH;
      var octx = out.getContext('2d');
      if (!octx) return null;
      octx.imageSmoothingEnabled = true;
      if ('imageSmoothingQuality' in octx) {
        octx.imageSmoothingQuality = 'high';
      }

      if (safeSw > safeDstW * 2.1 || safeSh > safeDstH * 2.1) {
        var midW = Math.max(safeDstW, Math.min(safeSw, Math.round(safeDstW * 2)));
        var midH = Math.max(safeDstH, Math.min(safeSh, Math.round(safeDstH * 2)));
        var tmp = document.createElement('canvas');
        tmp.width = midW;
        tmp.height = midH;
        var tctx = tmp.getContext('2d');
        if (tctx) {
          tctx.imageSmoothingEnabled = true;
          if ('imageSmoothingQuality' in tctx) {
            tctx.imageSmoothingQuality = 'high';
          }
          tctx.drawImage(srcImg, sx, sy, safeSw, safeSh, 0, 0, midW, midH);
          octx.drawImage(tmp, 0, 0, midW, midH, 0, 0, safeDstW, safeDstH);
          tmp.width = 0;
          tmp.height = 0;
          return out;
        }
      }

      octx.drawImage(srcImg, sx, sy, safeSw, safeSh, 0, 0, safeDstW, safeDstH);
      return out;
    }

    function getCachedSpriteSurface(img, sx, sy, sw, sh, devW, devH) {
      if (!spriteSurfaceCache || !canUseOffscreenSurfaceCache(img)) return null;
      if (devW > 1024 || devH > 1024) return null;
      var key = sx + ':' + sy + ':' + sw + 'x' + sh + '->' + devW + 'x' + devH;
      var bucket = spriteSurfaceCache.get(img);
      if (bucket) {
        for (var bi = 0; bi < bucket.length; bi++) {
          if (bucket[bi].key === key) return bucket[bi].canvas;
        }
      } else {
        bucket = [];
        spriteSurfaceCache.set(img, bucket);
      }
      var built = renderCrispScaledCanvas(img, sx, sy, sw, sh, devW, devH);
      if (!built) return null;
      if (bucket.length >= 4) bucket.shift();
      bucket.push({ key: key, canvas: built });
      return built;
    }

    function getCachedBgSurface(img, cacheKey, sx, sy, sw, sh, devW, devH, veilAlpha, veilColorOpt) {
      if (!bgSurfaceCache || !canUseOffscreenSurfaceCache(img)) return null;
      var bucket = bgSurfaceCache.get(img);
      if (bucket && bucket.key === cacheKey) return bucket.canvas;
      var built = renderCrispScaledCanvas(img, sx, sy, sw, sh, devW, devH);
      if (!built) return null;
      if (veilAlpha && veilAlpha > 0) {
        var bctx = built.getContext('2d');
        if (bctx) {
          bctx.fillStyle = veilColorOpt || ('rgba(255, 255, 255, ' + veilAlpha + ')');
          bctx.fillRect(0, 0, devW, devH);
        }
      }
      bgSurfaceCache.set(img, { key: cacheKey, canvas: built });
      return built;
    }

    function applySpriteSmoothing(img) {
      if (!img) return;
      var nw = img.naturalWidth || 0;
      var nh = img.naturalHeight || 0;
      var isPixelArt = nw > 0 && nh > 0 && nw <= 96 && nh <= 96;
      ctx.imageSmoothingEnabled = !isPixelArt;
      if (!isPixelArt && 'imageSmoothingQuality' in ctx) {
        ctx.imageSmoothingQuality = 'high';
      }
    }

    function drawCrispSubImage(img, sx, sy, sw, sh, dx, dy, dw, dh) {
      var nw = img.naturalWidth || 0;
      var nh = img.naturalHeight || 0;
      var isPixelArt = nw > 0 && nh > 0 && nw <= 96 && nh <= 96;
      var devW = Math.max(1, Math.round(Math.abs(dw) * renderBackingScale));
      var devH = Math.max(1, Math.round(Math.abs(dh) * renderBackingScale));
      if (!isPixelArt && (sw > devW * 1.35 || sh > devH * 1.35) && canUseOffscreenSurfaceCache(img)) {
        var surface = getCachedSpriteSurface(img, sx, sy, sw, sh, devW, devH);
        if (surface) {
          ctx.imageSmoothingEnabled = true;
          if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(surface, dx, dy, dw, dh);
          return;
        }
      }
      applySpriteSmoothing(img);
      if (sx === 0 && sy === 0 && sw === nw && sh === nh) {
        ctx.drawImage(img, dx, dy, dw, dh);
      } else {
        ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      }
    }

    function drawObjectContain(img, x, y, boxW, boxH, anchorBottom, visCfg, maxVScale) {
      var sb = getSpriteContentBounds(img);
      var sx = sb ? sb.x : 0;
      var sy = sb ? sb.y : 0;
      var natW = Math.max(1, (sb && sb.w) || img.naturalWidth || boxW);
      var natH = Math.max(1, (sb && sb.h) || img.naturalHeight || boxH);
      var capVScale = (typeof maxVScale === 'number' && maxVScale > 0) ? maxVScale : 1.8;
      var minVScale = capVScale > 2 ? 0.4 : 0.5;
      var vScale = visCfg ? clampNum(Number(visCfg.visualScale) || 1, minVScale, capVScale) : 1;
      var vUnit = Math.max(20, state.tileSize || 45) / 96;
      var vOffX = visCfg ? (Number(visCfg.visualOffsetX) || 0) * vUnit : 0;
      var vOffY = visCfg ? ((Number(visCfg.visualOffsetY) || 0) + (Number(visCfg.surfaceOffsetPx) || 0)) * vUnit : 0;
      var scale = Math.min(boxW / natW, boxH / natH) * vScale;
      var dw = natW * scale;
      var dh = natH * scale;
      var dx = x + (boxW - dw) / 2 + vOffX;
      var dy = (anchorBottom ? (y + boxH - dh) : (y + (boxH - dh) / 2)) + vOffY;
      ctx.save();
      drawCrispSubImage(img, sx, sy, natW, natH, dx, dy, dw, dh);
      ctx.restore();
    }

    function drawEnemySpriteFrame(img, activeFrames, x, y, boxW, boxH, anchorBottom, visCfg) {
      var sb = getSpriteContentBounds(img);
      var sx = sb ? sb.x : 0;
      var sy = sb ? sb.y : 0;
      var natW = Math.max(1, (sb && sb.w) || img.naturalWidth || boxW);
      var natH = Math.max(1, (sb && sb.h) || img.naturalHeight || boxH);
      var refList = null;
      if (activeFrames && img.naturalWidth > 0 && img.naturalHeight > 0) {
        refList = []
          .concat(activeFrames.idle || [])
          .concat(activeFrames.run || []);
      }
      var uBounds = (refList && refList.length >= 2)
        ? getRunFramesUnifiedBounds(refList, img.naturalWidth, img.naturalHeight)
        : null;
      var scale;
      if (uBounds && uBounds.w > 0 && uBounds.h > 0) {
        var baseScale = Math.min(boxW / uBounds.w, boxH / uBounds.h);
        var maxAttackFit = Math.min((boxW * 1.24) / natW, (boxH * 1.12) / natH);
        scale = Math.min(baseScale, maxAttackFit);
      } else {
        scale = Math.min(boxW / natW, boxH / natH);
      }
      var vScale = visCfg ? clampNum(Number(visCfg.visualScale) || 1, 0.5, 1.8) : 1;
      var vUnit = Math.max(20, state.tileSize || 45) / 96;
      var vOffX = visCfg ? (Number(visCfg.visualOffsetX) || 0) * vUnit : 0;
      var vOffY = visCfg ? (Number(visCfg.visualOffsetY) || 0) * vUnit : 0;
      var scaledScale = scale * vScale;
      var dw = natW * scaledScale;
      var dh = natH * scaledScale;
      var dx = x + (boxW - dw) / 2 + vOffX;
      var dy;
      if (anchorBottom) {
        dy = y + boxH - dh + vOffY;
      } else if (uBounds && uBounds.h > 0 && sb && scale <= Math.min(boxW / uBounds.w, boxH / uBounds.h) + 0.0001) {
        dy = y + (boxH - uBounds.h * scaledScale) * 0.5 + (sb.y - uBounds.y) * scaledScale + vOffY;
      } else {
        dy = y + (boxH - dh) / 2 + vOffY;
      }
      ctx.save();
      drawCrispSubImage(img, sx, sy, natW, natH, dx, dy, dw, dh);
      ctx.restore();
    }

    var RUNTIME_PLATFORM_SETS = {
      'grass-dirt': { body: '#6E452B', dark: '#53321D', light: '#8B5B3B', cap: '#45AA3C', hi: '#7BE45C', shade: '#2F822A', edge: '#3D2414', bottom: '#361F10', accent: '#65C954', capRatio: 0.27, r: 6 },
      'stone': { body: '#516073', dark: '#394657', light: '#6B7D94', cap: '#7B8EA6', hi: '#B4C6DC', shade: '#475569', edge: '#27313F', bottom: '#232B38', accent: '#94A3B8', capRatio: 0.2, r: 5 },
      'wood-bridge': { body: '#9C5C2A', dark: '#733F17', light: '#BD773E', cap: '#C98345', hi: '#F0B67D', shade: '#81491D', edge: '#542C0E', bottom: '#47240A', accent: '#472811', capRatio: 0.24, r: 5 },
      'asphalt': { body: '#2A303C', dark: '#1C2029', light: '#3B4354', cap: '#465063', hi: '#94A3B8', shade: '#262C37', edge: '#11151C', bottom: '#0F131A', accent: '#FACC15', capRatio: 0.2, r: 4 },
      'cloud': { body: '#CFE7F7', dark: '#A3CCE8', light: '#EBF6FE', cap: '#FFFFFF', hi: '#FFFFFF', shade: '#B6DBF3', edge: '#7DB2D9', bottom: '#7FAFD2', accent: '#E0F2FE', capRatio: 0.28, r: 8 },
      'sand': { body: '#D49A54', dark: '#B37837', light: '#E7B472', cap: '#F1C778', hi: '#FFE4A3', shade: '#C68841', edge: '#8D5821', bottom: '#7E4D1B', accent: '#F7D894', capRatio: 0.24, r: 6 },
      'underwater-coral': { body: '#1D5E70', dark: '#124250', light: '#287A8F', cap: '#20B5A7', hi: '#67E8F9', shade: '#15887E', edge: '#0E333F', bottom: '#0B2B36', accent: '#FB7185', capRatio: 0.26, r: 7 },
      'ice': { body: '#289CE0', dark: '#1875B2', light: '#56C9FA', cap: '#CBEFFB', hi: '#FFFFFF', shade: '#7CD7F9', edge: '#0E5B8F', bottom: '#0C4D7A', accent: '#E0F7FF', capRatio: 0.23, r: 6 },
      'neon': { body: '#1B1A3B', dark: '#121028', light: '#2A275A', cap: '#0EA5E9', hi: '#67E8F9', shade: '#4338CA', edge: '#7C3AED', bottom: '#0D0B1F', accent: '#22D3EE', capRatio: 0.2, r: 5 }
    };

    var LEGACY_SET_ALIASES = {
      'grass': 'grass-dirt',
      'forest-grass-top': 'grass-dirt',
      'dirt': 'grass-dirt',
      'forest-dirt-fill': 'grass-dirt',
      'stone': 'stone',
      'plat-steps': 'stone',
      'wood': 'wood-bridge',
      'plat-long': 'wood-bridge',
      'plat-medium': 'grass-dirt',
      'plat-small': 'stone',
      'plat-floating': 'grass-dirt',
      'ice': 'ice',
      'sand': 'sand',
      'asphalt': 'asphalt',
      'cloud': 'cloud',
      'cloud-short': 'cloud',
      'cloud-long': 'cloud',
      'cloud-puff': 'cloud',
      'cloud-moving': 'cloud',
      'coral': 'underwater-coral',
      'underwater-coral': 'underwater-coral',
      'neon': 'neon'
    };

    function isCloudRef(ref) {
      if (!ref || ref.indexOf('preset:tile:') !== 0) return false;
      var raw = ref.slice('preset:tile:'.length);
      return (
        raw === 'set:cloud' ||
        raw === 'cloud' ||
        raw === 'cloud-short' ||
        raw === 'cloud-long' ||
        raw === 'cloud-puff' ||
        raw === 'cloud-moving'
      );
    }

    function traceRuntimeCloudTop(x0, x1, topY, w, colIdx, hasLeft, hasRight, hasTop) {
      if (hasTop) {
        ctx.lineTo(x1, topY);
        return;
      }
      var span = Math.max(4, x1 - x0);
      var midX = (x0 + x1) * 0.5;
      var puffAmp = Math.max(2.5, Math.min(6, w * 0.11));
      if (!hasLeft && !hasRight && ctx.bezierCurveTo) {
        ctx.bezierCurveTo(
          x0 + span * 0.22,
          topY - puffAmp * 1.15,
          midX - span * 0.08,
          topY - puffAmp * 1.25,
          midX,
          topY - puffAmp * 0.45
        );
        ctx.bezierCurveTo(
          midX + span * 0.1,
          topY - puffAmp * 1.05,
          x1 - span * 0.2,
          topY - puffAmp * 0.9,
          x1,
          topY
        );
      } else if (ctx.quadraticCurveTo) {
        var crestLift = colIdx % 2 === 0 ? puffAmp * 1.15 : puffAmp * 0.65;
        ctx.quadraticCurveTo(midX, topY - crestLift, x1, topY);
      } else {
        ctx.lineTo(x1, topY);
      }
    }

    function drawModularCloudTile(x, y, w, h, raw, hasTop, hasBottom, hasLeft, hasRight, colHint) {
      var overlap = 0.9;
      var edgeY = y + (hasTop ? -overlap : 1.5);
      var seamBottomY = y + (hasBottom ? h + overlap : h * 0.85);
      var padL = hasLeft ? -overlap : Math.max(1.5, w * 0.04);
      var padR = hasRight ? -overlap : Math.max(1.5, w * 0.04);
      var leftX = x + padL;
      var rightX = x + w - padR;
      var crestStartX = (hasLeft || hasTop) ? leftX : leftX + Math.min(w * 0.08, 4);
      var crestEndX = (hasRight || hasTop) ? rightX : rightX - Math.min(w * 0.08, 4);
      var botStartX = (hasRight || hasBottom) ? rightX : rightX - Math.min(w * 0.08, 4);
      var botEndX = (hasLeft || hasBottom) ? leftX : leftX + Math.min(w * 0.08, 4);
      var midX = (crestStartX + crestEndX) * 0.5;
      var sideY = y + h * 0.48;
      var colIdx = (typeof colHint === 'number') ? Math.abs(Math.round(colHint)) : Math.abs(Math.round(x / Math.max(1, w)));
      var botAmp = Math.max(3, Math.min(7, h * 0.14));

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(crestStartX, edgeY);

      traceRuntimeCloudTop(crestStartX, crestEndX, edgeY, w, colIdx, hasLeft, hasRight, hasTop);

      if (!hasRight && ctx.bezierCurveTo) {
        var rTopCtrlX = hasTop ? rightX : rightX + w * 0.04;
        var rBotCtrlX = hasBottom ? rightX : rightX - w * 0.02;
        ctx.bezierCurveTo(
          rTopCtrlX,
          edgeY,
          rightX + w * 0.08,
          sideY - h * 0.12,
          rightX + w * 0.04,
          sideY
        );
        ctx.bezierCurveTo(
          rightX + w * 0.06,
          sideY + h * 0.2,
          rBotCtrlX,
          seamBottomY,
          botStartX,
          seamBottomY
        );
      } else {
        ctx.lineTo(botStartX, seamBottomY);
      }

      if (!hasBottom && ctx.bezierCurveTo) {
        var bSpan = botStartX - botEndX;
        var dipA = seamBottomY + (colIdx % 2 === 0 ? botAmp * 1.15 : botAmp * 0.85);
        ctx.bezierCurveTo(
          botStartX - bSpan * 0.22,
          dipA,
          midX + bSpan * 0.16,
          dipA,
          midX,
          seamBottomY + botAmp * 0.22
        );
        ctx.bezierCurveTo(
          midX - bSpan * 0.16,
          dipA,
          botEndX + bSpan * 0.22,
          dipA,
          botEndX,
          seamBottomY
        );
      } else {
        ctx.lineTo(botEndX, seamBottomY);
      }

      if (!hasLeft && ctx.bezierCurveTo) {
        var lBotCtrlX = hasBottom ? leftX : leftX - w * 0.02;
        var lTopCtrlX = hasTop ? leftX : leftX - w * 0.04;
        ctx.bezierCurveTo(
          lBotCtrlX,
          seamBottomY,
          leftX - w * 0.06,
          sideY + h * 0.2,
          leftX - w * 0.04,
          sideY
        );
        ctx.bezierCurveTo(
          leftX - w * 0.08,
          sideY - h * 0.12,
          lTopCtrlX,
          edgeY,
          crestStartX,
          edgeY
        );
      } else {
        ctx.lineTo(crestStartX, edgeY);
      }
      ctx.closePath();

      if (ctx.createLinearGradient) {
        var cg = ctx.createLinearGradient(0, y, 0, y + h);
        cg.addColorStop(0, hasTop ? '#E6F4FE' : '#FFFFFF');
        cg.addColorStop(0.5, '#ECF7FF');
        cg.addColorStop(1, hasBottom ? '#E6F4FE' : '#BCE1F8');
        ctx.fillStyle = cg;
      } else {
        ctx.fillStyle = '#E6F4FE';
      }
      ctx.fill();

      if (ctx.arc) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.beginPath();
        ctx.arc(x + w * 0.34, y + h * 0.42, Math.max(4, w * 0.17), 0, Math.PI * 2);
        ctx.arc(x + w * 0.66, y + h * 0.46, Math.max(4, w * 0.15), 0, Math.PI * 2);
        ctx.fill();
      }

      // Stroke ONLY exposed outer edges so internal shared borders stay seamless
      ctx.strokeStyle = '#7DB4DC';
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (!hasTop) {
        ctx.beginPath();
        ctx.moveTo(crestStartX, edgeY);
        traceRuntimeCloudTop(crestStartX, crestEndX, edgeY, w, colIdx, hasLeft, hasRight, false);
        ctx.stroke();

        if (ctx.quadraticCurveTo) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.lineWidth = Math.max(2, h * 0.08);
          ctx.beginPath();
          ctx.moveTo(crestStartX, edgeY + 1.5);
          traceRuntimeCloudTop(crestStartX, crestEndX, edgeY + 1.5, w, colIdx, hasLeft, hasRight, false);
          ctx.stroke();
          ctx.restore();
        }
      }

      if (!hasRight) {
        ctx.beginPath();
        ctx.moveTo(crestEndX, edgeY);
        if (ctx.bezierCurveTo) {
          var rsTopCtrlX = hasTop ? rightX : rightX + w * 0.04;
          var rsBotCtrlX = hasBottom ? rightX : rightX - w * 0.02;
          ctx.bezierCurveTo(
            rsTopCtrlX,
            edgeY,
            rightX + w * 0.08,
            sideY - h * 0.12,
            rightX + w * 0.04,
            sideY
          );
          ctx.bezierCurveTo(
            rightX + w * 0.06,
            sideY + h * 0.2,
            rsBotCtrlX,
            seamBottomY,
            botStartX,
            seamBottomY
          );
        } else {
          ctx.lineTo(botStartX, seamBottomY);
        }
        ctx.stroke();
      }

      if (!hasBottom) {
        ctx.beginPath();
        ctx.moveTo(botStartX, seamBottomY);
        if (ctx.bezierCurveTo) {
          var bSpanS = botStartX - botEndX;
          var dipAS = seamBottomY + (colIdx % 2 === 0 ? botAmp * 1.15 : botAmp * 0.85);
          ctx.bezierCurveTo(
            botStartX - bSpanS * 0.22,
            dipAS,
            midX + bSpanS * 0.16,
            dipAS,
            midX,
            seamBottomY + botAmp * 0.22
          );
          ctx.bezierCurveTo(
            midX - bSpanS * 0.16,
            dipAS,
            botEndX + bSpanS * 0.22,
            dipAS,
            botEndX,
            seamBottomY
          );
        } else {
          ctx.lineTo(botEndX, seamBottomY);
        }
        ctx.stroke();
      }

      if (!hasLeft) {
        ctx.beginPath();
        ctx.moveTo(botEndX, seamBottomY);
        if (ctx.bezierCurveTo) {
          var lsBotCtrlX = hasBottom ? leftX : leftX - w * 0.02;
          var lsTopCtrlX = hasTop ? leftX : leftX - w * 0.04;
          ctx.bezierCurveTo(
            lsBotCtrlX,
            seamBottomY,
            leftX - w * 0.06,
            sideY + h * 0.2,
            leftX - w * 0.04,
            sideY
          );
          ctx.bezierCurveTo(
            leftX - w * 0.08,
            sideY - h * 0.12,
            lsTopCtrlX,
            edgeY,
            crestStartX,
            edgeY
          );
        } else {
          ctx.lineTo(crestStartX, edgeY);
        }
        ctx.stroke();
      }

      ctx.restore();
    }

    function drawModularSolidTile(x, y, w, h, ref, neighbors, colHint) {
      if (!ref || ref.indexOf('preset:tile:') !== 0) return false;
      var raw = ref.slice('preset:tile:'.length);
      var setId = raw.indexOf('set:') === 0 ? raw.slice(4) : (LEGACY_SET_ALIASES[raw] || null);
      if (!setId || !RUNTIME_PLATFORM_SETS[setId]) return false;

      var pal = RUNTIME_PLATFORM_SETS[setId];
      var rw = w + 0.6;
      var rh = h + 0.6;
      var hasTop = Boolean(neighbors.top) || raw === 'dirt' || raw === 'forest-dirt-fill';
      var hasBottom = Boolean(neighbors.bottom);
      var hasLeft = Boolean(neighbors.left);
      var hasRight = Boolean(neighbors.right);

      if (setId === 'cloud') {
        drawModularCloudTile(x, y, w, h, raw, hasTop, hasBottom, hasLeft, hasRight, colHint);
        return true;
      }

      var isSlimDeck = !hasTop && !hasBottom && (setId === 'wood-bridge' || setId === 'neon' || setId === 'asphalt' || raw === 'plat-long' || raw === 'plat-medium');
      var bodyH = isSlimDeck
        ? Math.round(h * (setId === 'wood-bridge' ? 0.68 : (setId === 'neon' ? 0.72 : 0.76)))
        : ((setId === 'ice' && !hasBottom) ? Math.round(h * 0.84) : rh);

      var chamf = (setId === 'stone' || setId === 'neon' || setId === 'ice')
        ? Math.max(3, Math.round(Math.min(w, h) * 0.14))
        : 0;
      var r = Math.min((setId === 'grass-dirt' || setId === 'sand' || setId === 'underwater-coral') ? 8 : pal.r, Math.max(2, Math.round(Math.min(w, h) * 0.16)));
      var rTL = (!hasTop && !hasLeft) ? r : 0;
      var rTR = (!hasTop && !hasRight) ? r : 0;
      var rBR = (!hasBottom && !hasRight) ? r : 0;
      var rBL = (!hasBottom && !hasLeft) ? r : 0;

      ctx.save();
      if (!hasBottom && ctx.quadraticCurveTo && ctx.clip) {
        ctx.beginPath();
        if (chamf > 0) {
          var cTL = (!hasTop && !hasLeft) ? chamf : 0;
          var cTR = (!hasTop && !hasRight) ? chamf : 0;
          var cBR = (!hasBottom && !hasRight) ? chamf : 0;
          var cBL = (!hasBottom && !hasLeft) ? chamf : 0;
          ctx.moveTo(x + cTL, y);
          ctx.lineTo(x + rw - cTR, y);
          if (cTR > 0) ctx.lineTo(x + rw, y + cTR);
          ctx.lineTo(x + rw, y + bodyH - cBR);
          if (cBR > 0) ctx.lineTo(x + rw - cBR, y + bodyH);
          ctx.lineTo(x + cBL, y + bodyH);
          if (cBL > 0) ctx.lineTo(x, y + bodyH - cBL);
          ctx.lineTo(x, y + cTL);
          if (cTL > 0) ctx.lineTo(x + cTL, y);
        } else {
          ctx.moveTo(x + rTL, y);
          ctx.lineTo(x + rw - rTR, y);
          if (rTR > 0) ctx.quadraticCurveTo(x + rw, y, x + rw, y + rTR); else ctx.lineTo(x + rw, y);
          ctx.lineTo(x + rw, y + bodyH - rBR);
          if (rBR > 0) ctx.quadraticCurveTo(x + rw, y + bodyH, x + rw - rBR, y + bodyH); else ctx.lineTo(x + rw, y + bodyH);
          if (setId === 'underwater-coral' && !hasBottom) {
            ctx.quadraticCurveTo(x + rw * 0.72, y + bodyH + 4, x + rw * 0.5, y + bodyH - 1);
            ctx.quadraticCurveTo(x + rw * 0.25, y + bodyH + 4, x + rBL, y + bodyH);
          } else {
            ctx.lineTo(x + rBL, y + bodyH);
          }
          if (rBL > 0) ctx.quadraticCurveTo(x, y + bodyH, x, y + bodyH - rBL); else ctx.lineTo(x, y + bodyH);
          ctx.lineTo(x, y + rTL);
          if (rTL > 0) ctx.quadraticCurveTo(x, y, x + rTL, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.clip();
      }

      ctx.fillStyle = pal.body;
      ctx.fillRect(x, y, rw, bodyH);

      if (setId === 'grass-dirt') {
        ctx.fillStyle = pal.dark;
        ctx.fillRect(x + w * 0.14, y + bodyH * 0.48, Math.max(2, w * 0.18), Math.max(2, bodyH * 0.1));
        ctx.fillRect(x + w * 0.62, y + bodyH * 0.7, Math.max(2, w * 0.2), Math.max(2, bodyH * 0.11));
        ctx.fillStyle = pal.light;
        ctx.fillRect(x + w * 0.36, y + bodyH * 0.56, Math.max(2, w * 0.14), Math.max(2, bodyH * 0.08));
      } else if (setId === 'sand') {
        ctx.fillStyle = pal.dark;
        ctx.fillRect(x, y + bodyH * 0.44, rw, Math.max(2, bodyH * 0.14));
        ctx.fillStyle = pal.light;
        ctx.fillRect(x + w * 0.12, y + bodyH * 0.66, w * 0.52, Math.max(2, bodyH * 0.12));
      } else if (setId === 'stone') {
        ctx.fillStyle = pal.light;
        ctx.fillRect(x + 2, y + bodyH * 0.28, w * 0.43, bodyH * 0.26);
        ctx.fillRect(x + w * 0.12, y + bodyH * 0.62, w * 0.5, bodyH * 0.25);
        ctx.fillStyle = pal.dark;
        ctx.fillRect(x + w * 0.51, y + bodyH * 0.28, w * 0.43, bodyH * 0.26);
        ctx.fillRect(x + w * 0.66, y + bodyH * 0.62, w * 0.28, bodyH * 0.25);
      } else if (setId === 'wood-bridge') {
        ctx.fillStyle = pal.light;
        ctx.fillRect(x, y + bodyH * 0.26, rw, Math.max(2, bodyH * 0.22));
        ctx.fillStyle = pal.dark;
        ctx.fillRect(x, y + bodyH * 0.56, rw, Math.max(2, bodyH * 0.1));
        ctx.fillRect(x + w * 0.33, y + 2, Math.max(1.5, w * 0.04), bodyH - 4);
        ctx.fillRect(x + w * 0.67, y + 2, Math.max(1.5, w * 0.04), bodyH - 4);
        ctx.fillStyle = pal.accent;
        ctx.fillRect(x + w * 0.12, y + bodyH * 0.36, 3, 3);
        ctx.fillRect(x + w * 0.82, y + bodyH * 0.36, 3, 3);
      } else if (setId === 'asphalt') {
        ctx.fillStyle = pal.dark;
        ctx.fillRect(x + w * 0.1, y + bodyH * 0.36, w * 0.8, bodyH * 0.44);
        ctx.fillStyle = pal.accent;
        ctx.fillRect(x + w * 0.14, y + bodyH * 0.48, w * 0.26, Math.max(2, bodyH * 0.1));
        ctx.fillRect(x + w * 0.6, y + bodyH * 0.48, w * 0.26, Math.max(2, bodyH * 0.1));
      } else if (setId === 'underwater-coral') {
        if (ctx.arc) {
          ctx.fillStyle = pal.accent;
          ctx.beginPath();
          ctx.arc(x + w * 0.26, y + bodyH * 0.56, Math.max(2, w * 0.09), 0, Math.PI * 2);
          ctx.arc(x + w * 0.72, y + bodyH * 0.68, Math.max(2, w * 0.07), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = pal.light;
        ctx.fillRect(x + w * 0.4, y + bodyH * 0.42, w * 0.24, Math.max(3, bodyH * 0.12));
      } else if (setId === 'ice') {
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.18, y + bodyH * 0.24);
        ctx.lineTo(x + w * 0.42, y + bodyH * 0.24);
        ctx.lineTo(x + w * 0.28, y + bodyH * 0.82);
        ctx.lineTo(x + w * 0.1, y + bodyH * 0.82);
        ctx.closePath();
        ctx.fill();
      } else if (setId === 'neon') {
        ctx.fillStyle = pal.accent;
        ctx.fillRect(x + w * 0.12, y + bodyH * 0.48, w * 0.76, Math.max(2, bodyH * 0.09));
        ctx.fillStyle = pal.edge;
        ctx.fillRect(x + w * 0.22, y + bodyH * 0.74, w * 0.56, Math.max(2, bodyH * 0.08));
      }

      if (!hasTop) {
        var capH = Math.max(6, Math.round(h * pal.capRatio));
        ctx.fillStyle = pal.cap;
        ctx.fillRect(x, y, rw, capH);
        ctx.fillStyle = pal.hi;
        ctx.fillRect(x, y, rw, Math.max(2, Math.round(h * 0.08)));
        ctx.fillStyle = pal.shade;
        ctx.fillRect(x, y + capH - 2, rw, 2);
        if (setId === 'grass-dirt' || setId === 'underwater-coral') {
          ctx.fillStyle = pal.cap;
          if (ctx.quadraticCurveTo) {
            ctx.beginPath();
            ctx.moveTo(x, y + capH - 1);
            ctx.quadraticCurveTo(x + w * 0.16, y + capH + h * 0.12, x + w * 0.34, y + capH - 1);
            ctx.quadraticCurveTo(x + w * 0.5, y + capH + h * 0.08, x + w * 0.64, y + capH - 1);
            ctx.quadraticCurveTo(x + w * 0.82, y + capH + h * 0.14, x + rw, y + capH - 1);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillRect(x + w * 0.1, y + capH - 1, Math.max(2, w * 0.2), Math.max(2, h * 0.08));
            ctx.fillRect(x + w * 0.56, y + capH - 1, Math.max(2, w * 0.26), Math.max(2, h * 0.09));
          }
        }
      }
      if (!hasLeft) { ctx.fillStyle = pal.edge; ctx.fillRect(x, y, Math.max(2, w * 0.06), bodyH); }
      if (!hasRight) { ctx.fillStyle = pal.edge; ctx.fillRect(x + w - Math.max(2, w * 0.06), y, Math.max(2, w * 0.06), bodyH); }
      if (!hasBottom) { ctx.fillStyle = pal.bottom; ctx.fillRect(x, y + bodyH - Math.max(3, h * 0.08), rw, Math.max(3, h * 0.08)); }

      var jointS = Math.max(4, Math.round(Math.min(w, h) * 0.14));
      if (hasTop && hasLeft && neighbors.topLeft === false) {
        ctx.fillStyle = pal.cap;
        ctx.fillRect(x, y, jointS, jointS);
      }
      if (hasTop && hasRight && neighbors.topRight === false) {
        ctx.fillStyle = pal.cap;
        ctx.fillRect(x + w - jointS, y, jointS, jointS);
      }
      if (hasBottom && hasLeft && neighbors.bottomLeft === false) {
        ctx.fillStyle = pal.bottom;
        ctx.fillRect(x, y + bodyH - jointS * 0.65, jointS * 0.65, jointS * 0.65);
      }
      if (hasBottom && hasRight && neighbors.bottomRight === false) {
        ctx.fillStyle = pal.bottom;
        ctx.fillRect(x + w - jointS * 0.65, y + bodyH - jointS * 0.65, jointS * 0.65, jointS * 0.65);
      }

      ctx.restore();

      if (!hasBottom) {
        if (setId === 'ice') {
          ctx.save();
          ctx.fillStyle = pal.light;
          ctx.strokeStyle = pal.edge;
          ctx.lineWidth = 1;
          var baseIY = y + bodyH - 1;
          var teeth = [[0.14, 0.24, 0.34, 0.99], [0.44, 0.54, 0.64, 0.96], [0.72, 0.82, 0.9, 0.99]];
          for (var iti = 0; iti < teeth.length; iti++) {
            var tc = teeth[iti];
            ctx.beginPath();
            ctx.moveTo(x + w * tc[0], baseIY);
            ctx.lineTo(x + w * tc[1], y + h * tc[3]);
            ctx.lineTo(x + w * tc[2], baseIY);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        } else if (setId === 'neon') {
          ctx.save();
          ctx.fillStyle = pal.accent;
          ctx.fillRect(x + w * 0.18, y + bodyH, w * 0.22, Math.max(3, h * 0.09));
          ctx.fillRect(x + w * 0.6, y + bodyH, w * 0.22, Math.max(3, h * 0.09));
          ctx.restore();
        } else if (setId === 'wood-bridge' && isSlimDeck) {
          ctx.save();
          ctx.fillStyle = pal.edge;
          ctx.fillRect(x + w * 0.14, y + bodyH, w * 0.72, Math.max(2, h * 0.07));
          ctx.restore();
        }
      }
      return true;
    }

    function computeMirroredBgTiles(bgOffset, natW, natH) {
      var tileW = Math.max(W, Math.round((H * Math.max(1, natW)) / Math.max(1, natH)));
      var safeOffset = Math.max(0, bgOffset || 0);
      var firstTileIdx = Math.floor(safeOffset / tileW);
      var localOx = Math.floor(safeOffset - firstTileIdx * tileW);
      var tiles = [];
      for (var i = 0; ; i++) {
        var tx = i * tileW - localOx;
        if (tx >= W) break;
        var tileIndex = firstTileIdx + i;
        tiles.push({
          x: tx,
          w: tileW + 1,
          mirrored: tileIndex % 2 === 1
        });
      }
      return tiles;
    }

    function drawBackground(bgRef, opts) {
      var cfgOpts = opts || {};
      if (cfgOpts.neutralTestMode) {
        var ng = ctx.createLinearGradient(0, 0, 0, H);
        ng.addColorStop(0, '#F7FBFA');
        ng.addColorStop(1, '#E8F2F0');
        ctx.fillStyle = ng;
        ctx.fillRect(0, 0, W, H);
        var gridStep = 90;
        var gridOff = Math.floor((state.scrollX || 0) % gridStep);
        ctx.save();
        ctx.strokeStyle = 'rgba(32, 181, 167, 0.08)';
        ctx.lineWidth = 1;
        for (var gx = -gridOff; gx < W; gx += gridStep) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, H);
          ctx.stroke();
        }
        ctx.restore();
        return true;
      }
      var entry = getImgEntry(bgRef);
      var bgImg = entry ? entry.img : null;
      if (bgImg && bgImg.complete && bgImg.naturalWidth > 0 && entry.status !== 'error') {
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';
        var imgAspect = bgImg.naturalWidth / Math.max(1, bgImg.naturalHeight);
        var usePanoramaMode = cfgOpts.scrollMode === 'panorama' || (cfgOpts.scrollMode !== 'mirror' && imgAspect >= 2.0 && cfgOpts.mirrorScroll);
        var contrastVeil = cfgOpts.backgroundContrast
          ? resolveLevelContrastVeil(cfgOpts.backgroundContrast)
          : {
              alpha: cfgOpts.applyBrightness
                ? resolveBrightnessAlpha(projectConfig.startScreen && projectConfig.startScreen.backgroundBrightness)
                : 0,
              color: ''
            };
        var veilAlpha = contrastVeil.alpha;
        var veilCss = contrastVeil.color || ('rgba(255, 255, 255, ' + veilAlpha + ')');
        var veilKey = (cfgOpts.backgroundContrast || 'b') + ':' + veilAlpha.toFixed(3);
        if (usePanoramaMode) {
          var panoDrawW = Math.max(W, Math.round(H * imgAspect));
          var maxPanX = Math.max(0, panoDrawW - W);
          var maxLevelScroll = Math.max(1, (state.levelLength || W) - W);
          var panProg = clampNum((state.scrollX || 0) / maxLevelScroll, 0, 1);
          var panoX = maxPanX > 0 ? -(panProg * maxPanX) : 0;
          var devPanoW = Math.min(4096, Math.max(W, Math.round(panoDrawW * renderBackingScale)));
          var devPanoH = Math.round(H * renderBackingScale);
          var panoCache = getCachedBgSurface(
            bgImg,
            'pano:' + devPanoW + 'x' + devPanoH + ':' + veilKey,
            0, 0, bgImg.naturalWidth, bgImg.naturalHeight,
            devPanoW, devPanoH, veilAlpha, veilCss
          );
          if (panoCache) {
            ctx.drawImage(panoCache, panoX, 0, panoDrawW, H);
          } else {
            ctx.drawImage(bgImg, panoX, 0, panoDrawW, H);
            if (veilAlpha > 0) {
              ctx.fillStyle = veilCss;
              ctx.fillRect(0, 0, W, H);
            }
          }
        } else if (cfgOpts.mirrorScroll) {
          var tiles = computeMirroredBgTiles(state.bgOffset, bgImg.naturalWidth, bgImg.naturalHeight);
          var baseTileW = Math.max(W, Math.round((H * Math.max(1, bgImg.naturalWidth)) / Math.max(1, bgImg.naturalHeight)));
          var devTileW = Math.min(2560, Math.max(W, Math.round(baseTileW * renderBackingScale)));
          var devTileH = Math.round(H * renderBackingScale);
          var tileCache = getCachedBgSurface(
            bgImg,
            'tile:' + devTileW + 'x' + devTileH + ':' + veilKey,
            0, 0, bgImg.naturalWidth, bgImg.naturalHeight,
            devTileW, devTileH, veilAlpha, veilCss
          );
          var tileSrc = tileCache || bgImg;
          for (var ti = 0; ti < tiles.length; ti++) {
            var tile = tiles[ti];
            if (tile.mirrored) {
              ctx.save();
              ctx.translate(tile.x + tile.w, 0);
              ctx.scale(-1, 1);
              ctx.drawImage(tileSrc, 0, 0, tile.w, H);
              ctx.restore();
            } else {
              ctx.drawImage(tileSrc, tile.x, 0, tile.w, H);
            }
          }
          if (!tileCache && veilAlpha > 0) {
            ctx.fillStyle = veilCss;
            ctx.fillRect(0, 0, W, H);
          }
        } else {
          var crop = computeCoverDrawRect(bgImg.naturalWidth, bgImg.naturalHeight, W, H);
          var devCoverW = Math.round(W * renderBackingScale);
          var devCoverH = Math.round(H * renderBackingScale);
          var coverCache = getCachedBgSurface(
            bgImg,
            'cover:' + devCoverW + 'x' + devCoverH + ':' + veilKey,
            crop.sx, crop.sy, crop.sw, crop.sh,
            devCoverW, devCoverH, veilAlpha, veilCss
          );
          if (coverCache) {
            ctx.drawImage(coverCache, 0, 0, W, H);
          } else {
            ctx.drawImage(bgImg, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, W, H);
            if (veilAlpha > 0) {
              ctx.fillStyle = veilCss;
              ctx.fillRect(0, 0, W, H);
            }
          }
        }
        ctx.restore();
        return true;
      }

      // CRITICAL P0: Never silently replace a configured startScreenArtworkRef with pale empty gradient!
      if (cfgOpts.strictArtwork) {
        ctx.fillStyle = '#1B2C33';
        ctx.fillRect(0, 0, W, H);
        return false;
      }

      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#EBF5F4');
      g.addColorStop(1, '#F8FBFA');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      return false;
    }

    function hasActiveExternalBgCanvas() {
      return Boolean(
        bgCanvas &&
        bgCtx &&
        !prototypeMode &&
        typeof bgCanvas.clientWidth === 'number' &&
        bgCanvas.clientWidth > 0 &&
        typeof bgCanvas.clientHeight === 'number' &&
        bgCanvas.clientHeight > 0
      );
    }

    function clearExternalBgCanvas() {
      if (!bgCanvas || !bgCtx) return;
      if (typeof bgCtx.setTransform === 'function') {
        bgCtx.setTransform(1, 0, 0, 1, 0, 0);
      }
      if (typeof bgCtx.clearRect === 'function') {
        bgCtx.clearRect(0, 0, bgCanvas.width || 0, bgCanvas.height || 0);
      }
    }

    function drawExternalBgCanvas(bgRef, opts) {
      if (!bgCanvas || !bgCtx) return false;
      var cfgOpts = opts || {};
      var bgW = bgCanvas.clientWidth || W;
      var bgH = bgCanvas.clientHeight || H;
      if (bgW <= 0 || bgH <= 0) return false;
      var dpr = typeof global.devicePixelRatio === 'number' && global.devicePixelRatio > 0
        ? clampNum(global.devicePixelRatio, 1, 2)
        : 1;
      var pxW = Math.max(1, Math.round(bgW * dpr));
      var pxH = Math.max(1, Math.round(bgH * dpr));
      if (bgCanvas.width !== pxW) bgCanvas.width = pxW;
      if (bgCanvas.height !== pxH) bgCanvas.height = pxH;
      if (typeof bgCtx.setTransform === 'function') {
        bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      bgCtx.fillStyle = '#091318';
      bgCtx.fillRect(0, 0, bgW, bgH);

      var isMenuBg = state.mode === 'menu';
      var rawScale = isMenuBg
        ? (bgDisplayConfig && bgDisplayConfig.menuBgScale != null ? bgDisplayConfig.menuBgScale : 1)
        : (bgDisplayConfig && bgDisplayConfig.levelBgScale != null ? bgDisplayConfig.levelBgScale : 1);
      var bgScale = clampNum(Number(rawScale || 1), 0.75, 1.4);
      var bgFit = bgDisplayConfig && bgDisplayConfig.bgFit === 'soft-margin' ? 'soft-margin' : 'cover-bleed';

      var baseW = bgW;
      var baseH = bgH;
      if (bgFit === 'soft-margin') {
        var marginPct = clampNum(Number(bgDisplayConfig && bgDisplayConfig.edgeMarginPct != null ? bgDisplayConfig.edgeMarginPct : 2), 1, 5) / 100;
        var availW = Math.max(100, bgW * (1 - marginPct * 2));
        var availH = Math.max(100, bgH * (1 - marginPct * 2));
        var targetRatio = W / H;
        baseW = availW;
        baseH = availW / targetRatio;
        if (baseH > availH) {
          baseH = availH;
          baseW = availH * targetRatio;
        }
      }

      var drawW = baseW * bgScale;
      var drawH = baseH * bgScale;
      var drawX = (bgW - drawW) / 2;
      var drawY = (bgH - drawH) / 2;

      var entry = getImgEntry(bgRef);
      var bgImg = entry ? entry.img : null;
      var hasLoadedImg = Boolean(bgImg && bgImg.complete && bgImg.naturalWidth > 0 && entry.status !== 'error');

      if (hasLoadedImg && (bgFit === 'soft-margin' || drawX > 1 || drawY > 1)) {
        bgCtx.save();
        var ambCrop = computeCoverDrawRect(bgImg.naturalWidth, bgImg.naturalHeight, bgW, bgH);
        if ('filter' in bgCtx) bgCtx.filter = 'blur(22px)';
        bgCtx.globalAlpha = 0.55;
        bgCtx.drawImage(bgImg, ambCrop.sx, ambCrop.sy, ambCrop.sw, ambCrop.sh, -12, -12, bgW + 24, bgH + 24);
        if ('filter' in bgCtx) bgCtx.filter = 'none';
        bgCtx.globalAlpha = 1;
        bgCtx.fillStyle = 'rgba(9, 19, 24, 0.32)';
        bgCtx.fillRect(0, 0, bgW, bgH);
        bgCtx.restore();
      }

      bgCtx.save();
      bgCtx.beginPath();
      if (bgFit === 'soft-margin' && typeof bgCtx.roundRect === 'function') {
        bgCtx.roundRect(drawX, drawY, drawW, drawH, 10);
      } else {
        bgCtx.rect(drawX, drawY, drawW, drawH);
      }
      bgCtx.clip();

      if (hasLoadedImg) {
        bgCtx.imageSmoothingEnabled = true;
        if ('imageSmoothingQuality' in bgCtx) bgCtx.imageSmoothingQuality = 'high';
        var imgAspect = bgImg.naturalWidth / Math.max(1, bgImg.naturalHeight);
        var usePanoramaMode = cfgOpts.scrollMode === 'panorama' || (cfgOpts.scrollMode !== 'mirror' && imgAspect >= 2.0 && cfgOpts.mirrorScroll);
        var contrastVeil = cfgOpts.backgroundContrast
          ? resolveLevelContrastVeil(cfgOpts.backgroundContrast)
          : {
              alpha: cfgOpts.applyBrightness
                ? resolveBrightnessAlpha(projectConfig.startScreen && projectConfig.startScreen.backgroundBrightness)
                : 0,
              color: ''
            };
        var veilAlpha = contrastVeil.alpha;
        var veilCss = contrastVeil.color || ('rgba(255, 255, 255, ' + veilAlpha + ')');
        var veilKey = (cfgOpts.backgroundContrast || 'b') + ':' + veilAlpha.toFixed(3);

        if (usePanoramaMode) {
          var panoDrawW = Math.max(drawW, Math.round(drawH * imgAspect));
          var maxPanX = Math.max(0, panoDrawW - drawW);
          var maxLevelScroll = Math.max(1, (state.levelLength || W) - W);
          var panProg = clampNum((state.scrollX || 0) / maxLevelScroll, 0, 1);
          var panoX = drawX - (maxPanX > 0 ? panProg * maxPanX : 0);
          var devPanoW = Math.min(4096, Math.max(W, Math.round(panoDrawW * dpr)));
          var devPanoH = Math.round(drawH * dpr);
          var panoCache = getCachedBgSurface(
            bgImg,
            'extpano:' + devPanoW + 'x' + devPanoH + ':' + veilKey,
            0, 0, bgImg.naturalWidth, bgImg.naturalHeight,
            devPanoW, devPanoH, veilAlpha, veilCss
          );
          if (panoCache) {
            bgCtx.drawImage(panoCache, panoX, drawY, panoDrawW, drawH);
          } else {
            bgCtx.drawImage(bgImg, panoX, drawY, panoDrawW, drawH);
            if (veilAlpha > 0) {
              bgCtx.fillStyle = veilCss;
              bgCtx.fillRect(drawX, drawY, drawW, drawH);
            }
          }
        } else if (cfgOpts.mirrorScroll) {
          var tileW = Math.max(Math.round(drawW), Math.round(drawH * imgAspect));
          var scaledOffset = Math.max(0, (state.bgOffset || 0) * (drawH / H));
          var firstTileIdx = Math.floor(scaledOffset / tileW);
          var localOx = scaledOffset - firstTileIdx * tileW;
          var devTileW = Math.min(2560, Math.max(W, Math.round(tileW * dpr)));
          var devTileH = Math.max(1, Math.round(drawH * dpr));
          var tileCache = getCachedBgSurface(
            bgImg,
            'exttile:' + devTileW + 'x' + devTileH + ':' + veilKey,
            0, 0, bgImg.naturalWidth, bgImg.naturalHeight,
            devTileW, devTileH, veilAlpha, veilCss
          );
          var tileSrc = tileCache || bgImg;
          for (var ti = 0; ; ti++) {
            var tx = drawX + ti * tileW - localOx;
            if (tx >= drawX + drawW + 2) break;
            var tileIndex = firstTileIdx + ti;
            if (tileIndex % 2 === 1) {
              bgCtx.save();
              bgCtx.translate(tx + tileW + 1, drawY);
              bgCtx.scale(-1, 1);
              bgCtx.drawImage(tileSrc, 0, 0, tileW + 1, drawH);
              bgCtx.restore();
            } else {
              bgCtx.drawImage(tileSrc, tx, drawY, tileW + 1, drawH);
            }
          }
          if (!tileCache && veilAlpha > 0) {
            bgCtx.fillStyle = veilCss;
            bgCtx.fillRect(drawX, drawY, drawW, drawH);
          }
        } else {
          var crop = computeCoverDrawRect(bgImg.naturalWidth, bgImg.naturalHeight, drawW, drawH);
          var devCoverW = Math.max(1, Math.round(drawW * dpr));
          var devCoverH = Math.max(1, Math.round(drawH * dpr));
          var coverCache = getCachedBgSurface(
            bgImg,
            'extcover:' + devCoverW + 'x' + devCoverH + ':' + veilKey,
            crop.sx, crop.sy, crop.sw, crop.sh,
            devCoverW, devCoverH, veilAlpha, veilCss
          );
          if (coverCache) {
            bgCtx.drawImage(coverCache, drawX, drawY, drawW, drawH);
          } else {
            bgCtx.drawImage(bgImg, crop.sx, crop.sy, crop.sw, crop.sh, drawX, drawY, drawW, drawH);
            if (veilAlpha > 0) {
              bgCtx.fillStyle = veilCss;
              bgCtx.fillRect(drawX, drawY, drawW, drawH);
            }
          }
        }
        bgCtx.restore();
        if (bgFit === 'soft-margin') {
          bgCtx.save();
          bgCtx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
          bgCtx.lineWidth = 1;
          if (typeof bgCtx.roundRect === 'function') {
            bgCtx.beginPath();
            bgCtx.roundRect(drawX, drawY, drawW, drawH, 10);
            bgCtx.stroke();
          } else {
            bgCtx.strokeRect(drawX, drawY, drawW, drawH);
          }
          bgCtx.restore();
        }
        return true;
      }

      if (cfgOpts.strictArtwork) {
        bgCtx.fillStyle = '#1B2C33';
        bgCtx.fillRect(drawX, drawY, drawW, drawH);
        bgCtx.restore();
        return false;
      }
      var fgG = bgCtx.createLinearGradient(0, drawY, 0, drawY + drawH);
      fgG.addColorStop(0, '#EBF5F4');
      fgG.addColorStop(1, '#F8FBFA');
      bgCtx.fillStyle = fgG;
      bgCtx.fillRect(drawX, drawY, drawW, drawH);
      bgCtx.restore();
      return false;
    }

    function wrapCanvasLines(text, maxWidth) {
      var words = String(text || '').trim().split(/\\s+/).filter(Boolean);
      if (words.length === 0) return [''];
      var normalized = [];
      for (var w = 0; w < words.length; w++) {
        var word = words[w];
        if (ctx.measureText(word).width <= maxWidth) {
          normalized.push(word);
        } else {
          var chunk = '';
          for (var chIdx = 0; chIdx < word.length; chIdx++) {
            var ch = word.charAt(chIdx);
            if (chunk.length > 0 && ctx.measureText(chunk + ch).width > maxWidth) {
              normalized.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          if (chunk) normalized.push(chunk);
        }
      }
      var lines = [];
      var line = normalized[0];
      for (var i = 1; i < normalized.length; i++) {
        var candidate = line + ' ' + normalized[i];
        if (ctx.measureText(candidate).width <= maxWidth) {
          line = candidate;
        } else {
          lines.push(line);
          line = normalized[i];
        }
      }
      lines.push(line);
      return lines;
    }

    function fitCanvasTitleLines(text, maxWidth, maxHeight, baseFontSize, fontWeight, fontFamily) {
      var fontSize = Math.max(22, Math.round(baseFontSize));
      var lines = [text || 'Моя игра'];
      var lineHeight = Math.round(fontSize * 1.12);
      while (fontSize >= 22) {
        ctx.font = fontWeight + fontSize + 'px ' + fontFamily;
        lines = wrapCanvasLines(text || 'Моя игра', maxWidth);
        lineHeight = Math.round(fontSize * 1.12);
        var totalH = lines.length * lineHeight;
        var allFit = true;
        for (var i = 0; i < lines.length; i++) {
          if (ctx.measureText(lines[i]).width > maxWidth + 2) { allFit = false; break; }
        }
        if (totalH <= maxHeight && (lines.length <= 3 || totalH <= maxHeight) && allFit) break;
        if (fontSize === 22) break;
        fontSize = Math.max(22, fontSize - 2);
      }
      return { fontSize: fontSize, lineHeight: lineHeight, lines: lines };
    }

    function computeMenuZones(sc) {
      var preset = sc.layoutPreset || 'hero-right';
      var isTopCenter = preset === 'hero-center' || preset === 'hero-bottom';
      var defaultAlign = isTopCenter ? 'center' : (preset === 'hero-left' ? 'right' : 'left');
      var titleAlign = sc.titleAlign || defaultAlign;
      var maxTextW = isTopCenter ? 720 : 430;
      var maxTextH = isTopCenter ? 120 : 185;
      var baseFontSize = Math.round(44 * clampNum(sc.titleScale || 1, 0.7, 1.35));

      var tx = W / 2;
      if (sc.titlePos) {
        var clampedTpx = clampNum(sc.titlePos.x * W, SAFE_X + 70, SAFE_X + SAFE_W - 70);
        tx = titleAlign === 'left'
          ? clampNum(clampedTpx - 120, SAFE_X, SAFE_X + SAFE_W - 140)
          : titleAlign === 'right'
            ? clampNum(clampedTpx + 120, SAFE_X + 140, SAFE_X + SAFE_W)
            : clampedTpx;
      } else if (!isTopCenter) {
        if (preset === 'hero-right') {
          tx = titleAlign === 'center' ? 64 + maxTextW / 2 : titleAlign === 'right' ? 64 + maxTextW : 64;
        } else {
          tx = titleAlign === 'center' ? W - 64 - maxTextW / 2 : titleAlign === 'left' ? W - 64 - maxTextW : W - 64;
        }
      } else {
        tx = titleAlign === 'left' ? (W - maxTextW) / 2 : titleAlign === 'right' ? (W + maxTextW) / 2 : W / 2;
      }

      var defaultTy = preset === 'hero-bottom' ? 78 : preset === 'hero-center' ? 74 : 168;
      var ty = sc.titlePos
        ? Math.round(clampNum(sc.titlePos.y * H + baseFontSize * 0.35, SAFE_Y + baseFontSize * 0.85, SAFE_Y + SAFE_H - 40))
        : defaultTy;

      var hScale = clampNum(sc.heroScale || 1, 0.7, 1.4);
      var heroCenterX = preset === 'hero-left' ? 210 : isTopCenter ? W / 2 : W - 210;
      var heroGroundY = preset === 'hero-center' ? 492 : preset === 'hero-bottom' ? H - 22 : H - 42;
      return {
        titleAlign: titleAlign,
        titleX: tx,
        titleY: ty,
        maxTextWidth: maxTextW,
        maxTextHeight: maxTextH,
        baseFontSize: baseFontSize,
        heroCenterX: heroCenterX,
        heroGroundY: heroGroundY,
        heroMaxWidth: Math.round(210 * hScale),
        heroTargetHeight: Math.round((isTopCenter ? 205 : 225) * hScale)
      };
    }

    function resolveFontStr(fontId, titleStyle) {
      var resolved = fontId || (titleStyle === 'clean' ? 'onest' : 'rubik');
      if (resolved === 'nunito') return 'Nunito, Onest, sans-serif';
      if (resolved === 'onest') return 'Onest, sans-serif';
      if (resolved === 'manrope') return 'Manrope, Onest, sans-serif';
      if (resolved === 'jetbrains') return '"JetBrains Mono", monospace';
      return 'Rubik, Onest, sans-serif';
    }

    function drawStartMenuDecorativeEffects(sc, elapsedSec, zones) {
      var dec = sc && sc.decorativeEffects;
      var enabled = (dec && dec.enabledEffects) || [];
      if (!enabled.length) return;
      var intensity = clampNum(dec && typeof dec.intensity === 'number' ? dec.intensity : 0.55, 0.1, 1);
      var speed = clampNum(dec && typeof dec.speed === 'number' ? dec.speed : 1, 0.5, 2);
      var t = (elapsedSec || 0) * speed;

      ctx.save();
      if (enabled.indexOf('light-rays') !== -1) {
        for (var r = 0; r < 4; r++) {
          var sway = Math.sin(t * 0.45 + r * 1.4) * 32;
          var xTop = 110 + r * 225 + sway;
          var topW = 56 + (r % 2) * 26;
          var botW = 140 + (r % 2) * 40;
          var rGrad = ctx.createLinearGradient(xTop, 0, xTop + 70, H * 0.9);
          rGrad.addColorStop(0, 'rgba(255, 248, 214, ' + (0.18 * intensity).toFixed(3) + ')');
          rGrad.addColorStop(0.65, 'rgba(255, 244, 195, ' + (0.07 * intensity).toFixed(3) + ')');
          rGrad.addColorStop(1, 'rgba(255, 244, 195, 0)');
          ctx.fillStyle = rGrad;
          ctx.beginPath();
          ctx.moveTo(xTop, 0);
          ctx.lineTo(xTop + topW, 0);
          ctx.lineTo(xTop + botW + 90, H);
          ctx.lineTo(xTop + 20, H);
          ctx.closePath();
          ctx.fill();
        }
      }

      if (enabled.indexOf('portal-glow') !== -1) {
        var cx = zones.heroCenterX;
        var cy = Math.max(150, zones.heroGroundY - 120);
        var radius = 175 * (1 + Math.sin(t * 1.8) * 0.08);
        var pGrad = ctx.createRadialGradient(cx, cy, 12, cx, cy, radius);
        pGrad.addColorStop(0, 'rgba(122, 228, 217, ' + (0.42 * intensity).toFixed(3) + ')');
        pGrad.addColorStop(0.48, 'rgba(32, 181, 167, ' + (0.22 * intensity).toFixed(3) + ')');
        pGrad.addColorStop(1, 'rgba(32, 181, 167, 0)');
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (enabled.indexOf('glow-particles') !== -1) {
        var gpCount = Math.round(10 + intensity * 14);
        for (var gpi = 0; gpi < gpCount; gpi++) {
          var seed = gpi * 73.13;
          var baseX = ((seed * 19) % (W - 80)) + 40;
          var baseY = ((seed * 11) % (H - 80)) + 40;
          var px = baseX + Math.sin(t * 0.7 + gpi) * 26;
          var py = baseY + Math.cos(t * 0.55 + gpi * 1.3) * 18;
          var rad = 4 + (gpi % 4) * 2.2;
          var alpha = (0.32 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2 + gpi))) * intensity;
          var og = ctx.createRadialGradient(px, py, 0, px, py, rad * 3);
          og.addColorStop(0, 'rgba(255, 250, 210, ' + alpha.toFixed(3) + ')');
          og.addColorStop(0.5, 'rgba(122, 228, 217, ' + (alpha * 0.55).toFixed(3) + ')');
          og.addColorStop(1, 'rgba(122, 228, 217, 0)');
          ctx.fillStyle = og;
          ctx.beginPath();
          ctx.arc(px, py, rad * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (enabled.indexOf('sparks') !== -1) {
        var spCount = Math.round(14 + intensity * 18);
        for (var spi = 0; spi < spCount; spi++) {
          var spPhase = ((t * (0.16 + (spi % 5) * 0.03) + spi * 0.17) % 1);
          var spX = ((spi * 137 + 60) % (W - 60)) + 30 + Math.sin(t * 2.1 + spi) * 18;
          var spY = H - 24 - spPhase * (H - 48);
          var spFade = Math.sin(spPhase * Math.PI);
          ctx.fillStyle = spi % 3 === 0
            ? 'rgba(255, 224, 110, ' + (spFade * 0.9 * intensity).toFixed(3) + ')'
            : 'rgba(243, 197, 74, ' + (spFade * 0.85 * intensity).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(spX, spY, 2.2 + (spi % 3) * 1.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (enabled.indexOf('floating-elements') !== -1) {
        var flCount = Math.round(8 + intensity * 10);
        for (var fli = 0; fli < flCount; fli++) {
          var flPhase = ((t * (0.09 + (fli % 4) * 0.02) + fli * 0.23) % 1);
          var flX = ((fli * 163 + 80) % (W - 100)) + 50 + Math.sin(t * 0.9 + fli * 1.7) * 22;
          var flY = H - 30 - flPhase * (H - 60);
          var flFade = Math.sin(flPhase * Math.PI);
          var fSize = 5 + (fli % 3) * 2.5;
          ctx.save();
          ctx.translate(flX, flY);
          ctx.rotate(t * 0.6 + fli);
          ctx.fillStyle = fli % 2 === 0
            ? 'rgba(255, 255, 255, ' + (flFade * 0.55 * intensity).toFixed(3) + ')'
            : 'rgba(253, 224, 71, ' + (flFade * 0.55 * intensity).toFixed(3) + ')';
          ctx.beginPath();
          ctx.moveTo(0, -fSize);
          ctx.lineTo(fSize * 0.65, 0);
          ctx.lineTo(0, fSize);
          ctx.lineTo(-fSize * 0.65, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.restore();
    }

    function drawStartMenu() {
      var sc = projectConfig.startScreen;
      var hasArtworkRef = Boolean(sc.startScreenArtworkRef);
      var menuBgRef = hasArtworkRef ? sc.startScreenArtworkRef : (sc.backgroundRef || currentLevel().backgroundRef);
      var menuBgOpts = hasArtworkRef
        ? { mirrorScroll: false, applyBrightness: false, strictArtwork: true }
        : { mirrorScroll: false, applyBrightness: true };
      var hasAnyScene = hasActiveExternalBgCanvas()
        ? drawExternalBgCanvas(menuBgRef, menuBgOpts)
        : drawBackground(menuBgRef, menuBgOpts);

      notifyAssetStatus();
      var zones = computeMenuZones(sc);
      drawStartMenuDecorativeEffects(sc, state.menuAnimTimer || 0, zones);

      // CRITICAL: Never overlay separate heroSprite PNG when cohesive startScreenArtworkRef is used!
      if (!hasArtworkRef) {
        var idlePose = getImg(projectConfig.character.poses.idle);
        if (idlePose && idlePose.complete && idlePose.naturalWidth > 0) {
          var heroBounds = getSpriteContentBounds(idlePose);
          var heroRect = computeProportionalSpriteRect(
            idlePose.naturalWidth,
            idlePose.naturalHeight,
            heroBounds,
            zones.heroMaxWidth,
            zones.heroTargetHeight,
            zones.heroCenterX,
            zones.heroGroundY
          );
          ctx.save();
          ctx.shadowColor = 'rgba(15, 28, 34, 0.28)';
          ctx.shadowBlur = 16;
          ctx.shadowOffsetY = 6;
          drawCrispSubImage(idlePose, 0, 0, idlePose.naturalWidth, idlePose.naturalHeight, heroRect.x, heroRect.y, heroRect.w, heroRect.h);
          ctx.restore();
        }
      }

      ctx.save();
      ctx.textAlign = zones.titleAlign;
      var tStyle = sc.titleStyle || 'playful';
      var tFont = sc.titleFont || (tStyle === 'clean' ? 'onest' : 'rubik');
      var fontFamily = resolveFontStr(tFont, tStyle);
      var fontWeight = tFont === 'nunito' ? '900 ' : '800 ';
      var tEffect = sc.titleEffect || (tStyle === 'bold' ? 'outline' : 'shadow-3d');
      var titleStr = sc.title || 'Моя игра';

      var fitted = fitCanvasTitleLines(
        titleStr,
        zones.maxTextWidth,
        zones.maxTextHeight,
        zones.baseFontSize,
        fontWeight,
        fontFamily
      );
      var titleLines = fitted.lines;
      var lineHeight = fitted.lineHeight;
      var tSize = fitted.fontSize;

      ctx.font = fontWeight + tSize + 'px ' + fontFamily;
      var maxTitleW = 0;
      for (var li = 0; li < titleLines.length; li++) {
        maxTitleW = Math.max(maxTitleW, ctx.measureText(titleLines[li]).width);
      }

      var subSize = clampNum(sc.subtitleFontSize || 18, 12, 34);
      var subFamily = resolveFontStr(sc.subtitleFont || 'onest', 'clean');
      var subWeight = (sc.subtitleWeight || '600') + ' ';
      var subItalic = sc.subtitleItalic ? 'italic ' : '';
      var subEffect = sc.subtitleEffect || 'soft-shadow';
      var subLineHeight = Math.round(subSize * 1.28);
      var subGap = clampNum(typeof sc.subtitleGap === 'number' ? sc.subtitleGap : 10, 0, 40);

      var subLines = [];
      var maxSubW = 0;
      if (sc.subtitle && String(sc.subtitle).trim()) {
        ctx.font = subItalic + subWeight + subSize + 'px ' + subFamily;
        subLines = wrapCanvasLines(String(sc.subtitle).trim(), zones.maxTextWidth).slice(0, 2);
        for (var si = 0; si < subLines.length; si++) {
          maxSubW = Math.max(maxSubW, ctx.measureText(subLines[si]).width);
        }
      }

      var hasCustomTitlePos = Boolean(sc.titlePos);
      var hasCustomSubPos = Boolean(sc.subtitlePos);
      var hasBacking = tEffect === 'pill-backing' || Boolean(sc.titleBacking);
      if (hasBacking) {
        var padX = 24;
        var padTop = 14;
        var padBottom = 16;
        var titleBlockH = titleLines.length * lineHeight;
        var includeSubInBacking = !hasCustomTitlePos && !hasCustomSubPos && subLines.length > 0;
        var subBlockH = includeSubInBacking ? (subGap + subLines.length * subLineHeight) : 0;
        var boxH = padTop + titleBlockH + subBlockH + padBottom;
        var boxW = Math.min(W - 32, Math.max(maxTitleW, includeSubInBacking ? maxSubW : 0) + padX * 2);
        var boxX = ctx.textAlign === 'center'
          ? zones.titleX - boxW / 2
          : ctx.textAlign === 'right'
            ? zones.titleX - boxW + padX
            : zones.titleX - padX;
        boxX = Math.max(16, Math.min(W - boxW - 16, boxX));
        var boxY = Math.max(12, zones.titleY - tSize + 2 - padTop + 8);
        ctx.save();
        ctx.fillStyle = 'rgba(20, 34, 40, 0.58)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(boxX, boxY, boxW, boxH, 16);
        else ctx.rect(boxX, boxY, boxW, boxH);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.24)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      ctx.font = fontWeight + tSize + 'px ' + fontFamily;
      var rawTitleColor = sc.titleColor || '#FFFFFF';
      var titleColor = (!hasAnyScene && !hasBacking && !hasArtworkRef && isVeryLightHex(rawTitleColor))
        ? '#1E353D'
        : rawTitleColor;
      var textDarkBackdrop = hasAnyScene || hasBacking || hasArtworkRef;
      for (var tj = 0; tj < titleLines.length; tj++) {
        var lineY = zones.titleY + tj * lineHeight;
        if (tEffect === 'shadow-3d' && textDarkBackdrop) {
          ctx.fillStyle = 'rgba(20, 36, 44, 0.72)';
          ctx.fillText(titleLines[tj], zones.titleX, lineY + 4);
        }
        ctx.fillStyle = titleColor;
        ctx.shadowColor = textDarkBackdrop ? 'rgba(15, 28, 34, 0.74)' : 'transparent';
        ctx.shadowBlur = tEffect === 'outline' ? 0 : (textDarkBackdrop ? 12 : 0);
        if (tEffect === 'outline') {
          ctx.lineWidth = 6;
          ctx.lineJoin = 'round';
          ctx.strokeStyle = 'rgba(20, 36, 44, 0.9)';
          ctx.strokeText(titleLines[tj], zones.titleX, lineY);
        }
        ctx.fillText(titleLines[tj], zones.titleX, lineY);
      }

      if (subLines.length > 0) {
        var subX = sc.subtitlePos
          ? clampNum(sc.subtitlePos.x * W, SAFE_X + maxSubW / 2, SAFE_X + SAFE_W - maxSubW / 2)
          : zones.titleX;
        var subAlign = sc.subtitlePos ? 'center' : zones.titleAlign;
        var subStartY = sc.subtitlePos
          ? clampNum(sc.subtitlePos.y * H + subSize * 0.35, SAFE_Y + subSize, SAFE_Y + SAFE_H - subLines.length * subLineHeight + 16)
          : (zones.titleY + (titleLines.length - 1) * lineHeight + Math.round(subSize * 0.95) + subGap);

        ctx.textAlign = subAlign;
        ctx.font = subItalic + subWeight + subSize + 'px ' + subFamily;

        var rawSubColor = sc.subtitleColor || (textDarkBackdrop ? '#FFFFFF' : '#3E5A63');
        var subPillBacking = subEffect === 'pill-backing';
        var resolvedSubColor = (!textDarkBackdrop && !subPillBacking && isVeryLightHex(rawSubColor))
          ? '#3E5A63'
          : rawSubColor;

        if (subPillBacking) {
          var sPadX = 16;
          var sPadY = 6;
          var sBoxW = Math.min(W - 48, maxSubW + sPadX * 2);
          var sBoxH = subLines.length * subLineHeight + sPadY * 2;
          var sBx = subAlign === 'center' ? subX - sBoxW / 2 : subAlign === 'right' ? subX - sBoxW + sPadX : subX - sPadX;
          var sBy = subStartY - subSize + 2 - sPadY;
          ctx.save();
          ctx.fillStyle = 'rgba(20, 34, 40, 0.56)';
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(clampNum(sBx, 16, W - sBoxW - 16), sBy, sBoxW, sBoxH, 12);
          else ctx.rect(clampNum(sBx, 16, W - sBoxW - 16), sBy, sBoxW, sBoxH);
          ctx.fill();
          ctx.restore();
        }

        ctx.shadowBlur = (subEffect !== 'none' && subEffect !== 'outline' && textDarkBackdrop) ? 8 : 0;
        ctx.shadowColor = (subEffect !== 'none' && subEffect !== 'outline' && textDarkBackdrop) ? 'rgba(15, 28, 34, 0.8)' : 'transparent';

        for (var sj = 0; sj < subLines.length; sj++) {
          var sLy = subStartY + sj * subLineHeight;
          if (subEffect === 'outline') {
            ctx.lineWidth = 4;
            ctx.lineJoin = 'round';
            ctx.strokeStyle = 'rgba(20, 36, 44, 0.9)';
            ctx.strokeText(subLines[sj], subX, sLy);
          } else if (subEffect === 'shadow-3d' && textDarkBackdrop) {
            ctx.fillStyle = 'rgba(20, 36, 44, 0.72)';
            ctx.fillText(subLines[sj], subX, sLy + 3);
          }
          ctx.fillStyle = resolvedSubColor;
          ctx.fillText(subLines[sj], subX, sLy);
        }
      }
      ctx.restore();
    }

    function drawGameplay() {
      var lvl = currentLevel();
      var isPlat = isPlatformerLevel(lvl);
      var isNeutralTest = Boolean(isPlat && lvl.tilemap && lvl.tilemap.neutralTestMode);
      var objSettings = projectConfig.objectSettings || {};
      var vUnitScale = Math.max(20, state.tileSize || 45) / 96;
      var levelBgOpts = {
        mirrorScroll: true,
        scrollMode: lvl.backgroundScrollMode || 'auto',
        parallaxFactor: lvl.parallaxFactor,
        backgroundContrast: lvl.backgroundContrast || 'softer',
        applyBrightness: false,
        neutralTestMode: isNeutralTest
      };
      if (!isNeutralTest && hasActiveExternalBgCanvas()) {
        drawExternalBgCanvas(lvl.backgroundRef, levelBgOpts);
      } else {
        if (isNeutralTest) clearExternalBgCanvas();
        drawBackground(lvl.backgroundRef, levelBgOpts);
      }

      if (isPlat) {
        // Background decor pass (strictly behind solid platforms & gameplay)
        for (var diBg = 0; diBg < state.decorTiles.length; diBg++) {
          var dtileBg = state.decorTiles[diBg];
          var dPlaceBg = dtileBg.decorPlacement || (objSettings[dtileBg.ref] && objSettings[dtileBg.ref].decorPlacement) || inferRuntimeDecorPlacement(dtileBg.ref);
          if (dPlaceBg !== 'background') continue;
          var dxBg = dtileBg.x - state.scrollX;
          var bgCullPad = Math.max(dtileBg.w * 4.5, 280);
          if (dxBg < -bgCullPad || dxBg > W + bgCullPad) continue;
          var dImgBg = getImg(dtileBg.ref);
          if (dImgBg && dImgBg.complete && dImgBg.naturalWidth > 0) {
            ctx.save();
            ctx.globalAlpha = 0.88;
            drawObjectContain(dImgBg, dxBg, dtileBg.y, dtileBg.w, dtileBg.h, true, objSettings[dtileBg.ref], 6.0);
            ctx.restore();
          }
        }

        // Solid terrain & special platform tiles
        for (var ti = 0; ti < state.solidTiles.length; ti++) {
          var stile = state.solidTiles[ti];
          var spanAnchorTile = stile.isSpanPart ? state.solidMap[stile.anchorCol + ',' + stile.row] : null;
          if (
            stile.isSpanPart &&
            spanAnchorTile &&
            !spanAnchorTile.isSpanPart &&
            spanAnchorTile.spanCols > 1 &&
            spanAnchorTile.platformType === stile.platformType
          ) {
            continue;
          }
          var spanW = stile.w * (stile.spanCols > 1 ? stile.spanCols : 1);
          if (stile.isSpanPart) spanW = stile.w;
          var txBase = stile.x - state.scrollX;
          if (txBase < -spanW - 10 || txBase > W + 10) continue;

          if (stile.isSolidActive === false) {
            ctx.save();
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
            ctx.lineWidth = 1.5;
            if (typeof ctx.setLineDash === 'function') ctx.setLineDash([4, 4]);
            ctx.strokeRect(txBase + 2, stile.y + 2, spanW - 4, stile.h - 4);
            ctx.restore();
            continue;
          }

          var tx = txBase;
          var animDx = 0;
          var animDy = 0;
          var animScaleY = 1;
          if (stile.platformType === 'breakable' && stile.platState === 'triggered') {
            animDx = Math.sin(state.runTimer * 55 + stile.col * 2) * 2.5;
          }
          if (stile.platformType === 'bouncy' && stile.bounceAnimTimer > 0) {
            var bProg = Math.sin((stile.bounceAnimTimer / 0.28) * Math.PI);
            animDy = bProg * 5;
            animScaleY = Math.max(0.7, (stile.h - bProg * 5) / Math.max(1, stile.h));
          }

          ctx.save();
          if (animDx !== 0 || animDy !== 0) {
            ctx.translate(animDx, animDy);
          }
          if (animScaleY !== 1) {
            ctx.translate(0, stile.y);
            ctx.scale(1, animScaleY);
            ctx.translate(0, -stile.y);
          }
          if (stile.platformType === 'disappearing' && stile.platState === 'triggered') {
            ctx.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(state.runTimer * 12));
          }

          var pObjSet = objSettings[stile.ref] || {};
          var pVisScale = clampNum(Number(pObjSet.visualScale) || 1, 0.5, 1.8);
          var pOffX = (Number(pObjSet.visualOffsetX) || 0) * vUnitScale;
          var pOffY = ((Number(pObjSet.surfaceOffsetPx) || 0) + (Number(pObjSet.visualOffsetY) || 0)) * vUnitScale;

          var drawnSpecialTile = false;
          if (isNeutralTest || stile.ref.indexOf('neutral:') === 0) {
            ctx.fillStyle = stile.row === 10 ? '#DCE8E5' : '#CFDFDC';
            ctx.fillRect(tx, stile.y, spanW + 0.6, stile.h + 0.6);
            if (!isSolidCellActive(stile.col, stile.row - 1)) {
              ctx.fillStyle = '#20B5A7';
              ctx.fillRect(tx, stile.y, spanW + 0.6, 5);
              ctx.fillStyle = 'rgba(38, 61, 69, 0.14)';
              ctx.fillRect(tx, stile.y + 12, 2, 10);
            }
            drawnSpecialTile = true;
          } else if (!stile.isSpanPart && stile.spanCols > 1 && isCloudRef(stile.ref)) {
            var hasStaticCloudN = function(nc, nr) {
              var ntS = state.solidMap[nc + ',' + nr];
              return Boolean(ntS && ntS.isSolidActive !== false && isCloudRef(ntS.ref));
            };
            for (var scDraw = 0; scDraw < stile.spanCols; scDraw++) {
              var segCol = stile.col + scDraw;
              var segNb = {
                top: hasStaticCloudN(segCol, stile.row - 1),
                bottom: hasStaticCloudN(segCol, stile.row + 1),
                left: scDraw === 0 ? hasStaticCloudN(stile.col - 1, stile.row) : true,
                right: scDraw === stile.spanCols - 1 ? hasStaticCloudN(stile.col + stile.spanCols, stile.row) : true
              };
              drawModularSolidTile(tx + scDraw * stile.w, stile.y, stile.w, stile.h, stile.ref, segNb, segCol);
            }
            drawnSpecialTile = true;
          } else if (!stile.isSpanPart && stile.spanCols > 1) {
            var sImgWide = getImg(stile.ref);
            if (sImgWide && sImgWide.complete && sImgWide.naturalWidth > 0) {
              var sbW = getSpriteContentBounds(sImgWide);
              var srcX = sbW && sbW.w > 0 ? sbW.x : 0;
              var srcY = sbW && sbW.h > 0 ? sbW.y : 0;
              var srcW = sbW && sbW.w > 0 ? sbW.w : sImgWide.naturalWidth;
              var srcH = sbW && sbW.h > 0 ? sbW.h : sImgWide.naturalHeight;
              var fitScaleW = Math.min(spanW / Math.max(1, srcW), stile.h / Math.max(1, srcH));
              var drawSpanW = srcW * fitScaleW * pVisScale;
              var drawSpanH = srcH * fitScaleW * pVisScale;
              var drawSpanX = tx + (spanW - drawSpanW) * 0.5 + pOffX;
              var drawSpanY = stile.y + pOffY;
              if (drawSpanW >= spanW * 0.88 && Math.abs(pVisScale - 1) < 0.01 && Math.abs(pOffX) < 0.5) {
                ctx.drawImage(sImgWide, srcX, srcY, srcW, srcH, tx, drawSpanY, spanW + 0.6, drawSpanH);
              } else {
                ctx.drawImage(sImgWide, srcX, srcY, srcW, srcH, drawSpanX, drawSpanY, drawSpanW + 0.6, drawSpanH);
              }
            } else {
              ctx.fillStyle = stile.category === 'platform'
                ? (lvl.groundAccentColor || '#66B05E')
                : (lvl.groundColor || '#3E6B48');
              ctx.fillRect(tx, stile.y, spanW + 0.6, stile.h + 0.6);
              if (!isSolidCellActive(stile.col, stile.row - 1)) {
                ctx.fillStyle = lvl.groundAccentColor || '#66B05E';
                ctx.fillRect(tx, stile.y, spanW + 0.6, 6);
              }
            }
            drawnSpecialTile = true;
          } else {
            var isStileCloud = isCloudRef(stile.ref);
            var hasN = function(nc, nr) {
              var nt = state.solidMap[nc + ',' + nr];
              if (!nt || nt.isSolidActive === false) return false;
              return isStileCloud ? isCloudRef(nt.ref) : !isCloudRef(nt.ref);
            };
            var tileNeighbors = {
              top: hasN(stile.col, stile.row - 1),
              bottom: hasN(stile.col, stile.row + 1),
              left: hasN(stile.col - 1, stile.row),
              right: hasN(stile.col + 1, stile.row),
              topLeft: hasN(stile.col - 1, stile.row - 1),
              topRight: hasN(stile.col + 1, stile.row - 1),
              bottomLeft: hasN(stile.col - 1, stile.row + 1),
              bottomRight: hasN(stile.col + 1, stile.row + 1)
            };
            if (drawModularSolidTile(tx, stile.y, stile.w, stile.h, stile.ref, tileNeighbors, stile.col)) {
              drawnSpecialTile = true;
            } else {
              var sImg = getImg(stile.ref);
              if (sImg && sImg.complete && sImg.naturalWidth > 0) {
                var sb = getSpriteContentBounds(sImg);
                if (sb && sb.w > 0 && sb.h > 0) {
                  var fit1Scale = Math.min(stile.w / Math.max(1, sb.w), stile.h / Math.max(1, sb.h));
                  var fit1W = sb.w * fit1Scale * pVisScale;
                  var fit1H = sb.h * fit1Scale * pVisScale;
                  var fit1X = tx + (stile.w - fit1W) * 0.5 + pOffX;
                  var fit1Y = stile.y + pOffY;
                  if (fit1W >= stile.w * 0.85 && fit1H >= stile.h * 0.85 && Math.abs(pVisScale - 1) < 0.01 && Math.abs(pOffX) < 0.5 && Math.abs(pOffY) < 0.5) {
                    ctx.drawImage(sImg, sb.x, sb.y, sb.w, sb.h, tx, stile.y, stile.w + 0.6, stile.h + 0.6);
                  } else if (fit1W >= stile.w * 0.85 && Math.abs(pVisScale - 1) < 0.01 && Math.abs(pOffX) < 0.5) {
                    ctx.drawImage(sImg, sb.x, sb.y, sb.w, sb.h, tx, fit1Y, stile.w + 0.6, fit1H);
                  } else {
                    ctx.drawImage(sImg, sb.x, sb.y, sb.w, sb.h, fit1X, fit1Y, fit1W, fit1H);
                  }
                } else {
                  ctx.drawImage(sImg, tx + pOffX, stile.y + pOffY, (stile.w + 0.6) * pVisScale, (stile.h + 0.6) * pVisScale);
                }
              } else {
                ctx.fillStyle = stile.category === 'platform'
                  ? (lvl.groundAccentColor || '#66B05E')
                  : (lvl.groundColor || '#3E6B48');
                ctx.fillRect(tx, stile.y, stile.w + 0.6, stile.h + 0.6);
                if (!isSolidCellActive(stile.col, stile.row - 1)) {
                  ctx.fillStyle = lvl.groundAccentColor || '#66B05E';
                  ctx.fillRect(tx, stile.y, stile.w + 0.6, 6);
                }
              }
              drawnSpecialTile = true;
            }
          }

          // Visual overlays for special platform types
          if (drawnSpecialTile && stile.platformType && stile.platformType !== 'normal') {
            if (stile.platformType === 'slippery') {
              ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
              ctx.fillRect(tx, stile.y, spanW + 0.6, 6);
              ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
              ctx.fillRect(tx + 6, stile.y + 2, Math.max(8, spanW * 0.42), 2);
            } else if (stile.platformType === 'sticky') {
              ctx.fillStyle = '#A855F7';
              ctx.fillRect(tx, stile.y, spanW + 0.6, 6);
              ctx.beginPath();
              ctx.arc(tx + spanW * 0.28, stile.y + 7, 3.5, 0, Math.PI * 2);
              ctx.arc(tx + spanW * 0.72, stile.y + 8, 3, 0, Math.PI * 2);
              ctx.fill();
            } else if (stile.platformType === 'bouncy') {
              ctx.fillStyle = '#2DD4BF';
              ctx.fillRect(tx + 2, stile.y, spanW - 4, 6);
              ctx.strokeStyle = '#0F766E';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(tx + spanW * 0.35, stile.y + 14);
              ctx.lineTo(tx + spanW * 0.5, stile.y + 8);
              ctx.lineTo(tx + spanW * 0.65, stile.y + 14);
              ctx.stroke();
            } else if (stile.platformType === 'breakable') {
              ctx.strokeStyle = stile.platState === 'triggered' ? '#DC2626' : 'rgba(69, 26, 3, 0.62)';
              ctx.lineWidth = stile.platState === 'triggered' ? 2.4 : 1.6;
              ctx.beginPath();
              ctx.moveTo(tx + spanW * 0.25, stile.y + 4);
              ctx.lineTo(tx + spanW * 0.48, stile.y + stile.h * 0.45);
              ctx.lineTo(tx + spanW * 0.36, stile.y + stile.h * 0.8);
              ctx.moveTo(tx + spanW * 0.48, stile.y + stile.h * 0.45);
              ctx.lineTo(tx + spanW * 0.74, stile.y + stile.h * 0.68);
              ctx.stroke();
            } else if (stile.platformType === 'disappearing') {
              ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
              ctx.lineWidth = 2;
              if (typeof ctx.setLineDash === 'function') ctx.setLineDash([5, 4]);
              ctx.strokeRect(tx + 2, stile.y + 2, spanW - 4, stile.h - 4);
            }
          }
          ctx.restore();
        }

        // Moving platforms (render connected cells or multi-cell spans as one cohesive group)
        for (var mpiDraw = 0; mpiDraw < state.movingPlatforms.length; mpiDraw++) {
          var mpD = state.movingPlatforms[mpiDraw];
          var mpx = mpD.x - state.scrollX;
          if (mpx < -mpD.w - 20 || mpx > W + 20) continue;
          var mpDrawCells = (mpD.cells && mpD.cells.length)
            ? mpD.cells
            : [{ ox: 0, oy: 0, w: mpD.w, h: mpD.h, spanCols: 1, isSpanPart: false, ref: mpD.ref, neighbors: { top: false, bottom: false, left: false, right: false } }];
          for (var mdci = 0; mdci < mpDrawCells.length; mdci++) {
            var mCellD = mpDrawCells[mdci];
            if (mCellD.isSpanPart) continue;
            var mCellSpan = Math.max(1, mCellD.spanCols || 1);
            var mCellX = mpx + (mCellD.ox || 0);
            var mCellY = mpD.y + (mCellD.oy || 0);
            var mCellUnitW = mCellD.w || state.tileSize;
            var mCellW = mCellUnitW * mCellSpan;
            var mCellH = mCellD.h || state.tileSize;
            var mCellRef = mCellD.ref || mpD.ref;
            var mCellNb = mCellD.neighbors || { top: false, bottom: false, left: false, right: false };
            var drewMovingTile = false;
            if (mCellSpan > 1 && isCloudRef(mCellRef)) {
              for (var msc = 0; msc < mCellSpan; msc++) {
                var mSegNb = {
                  top: Boolean(mCellNb.top),
                  bottom: Boolean(mCellNb.bottom),
                  left: msc === 0 ? Boolean(mCellNb.left) : true,
                  right: msc === mCellSpan - 1 ? Boolean(mCellNb.spanRight) : true
                };
                var mSegCol = typeof mCellD.col === 'number' ? mCellD.col + msc : undefined;
                if (drawModularSolidTile(mCellX + msc * mCellUnitW, mCellY, mCellUnitW, mCellH, mCellRef, mSegNb, mSegCol)) {
                  drewMovingTile = true;
                }
              }
            } else if (mCellSpan === 1) {
              drewMovingTile = drawModularSolidTile(mCellX, mCellY, mCellW, mCellH, mCellRef, mCellNb, mCellD.col);
            }
            if (!drewMovingTile) {
              var mpImg = getImg(mCellRef);
              var mpObjSet = objSettings[mCellRef] || {};
              var mpVisScale = clampNum(Number(mpObjSet.visualScale) || 1, 0.5, 1.8);
              var mpOffX = (Number(mpObjSet.visualOffsetX) || 0) * vUnitScale;
              var mpOffY = ((Number(mpObjSet.surfaceOffsetPx) || 0) + (Number(mpObjSet.visualOffsetY) || 0)) * vUnitScale;
              if (mpImg && mpImg.complete && mpImg.naturalWidth > 0) {
                var sbMp = getSpriteContentBounds(mpImg);
                if (sbMp && sbMp.w > 0 && sbMp.h > 0) {
                  var fitMpScale = Math.min(mCellW / Math.max(1, sbMp.w), mCellH / Math.max(1, sbMp.h)) * mpVisScale;
                  var drawMpW = sbMp.w * fitMpScale;
                  var drawMpH = sbMp.h * fitMpScale;
                  var drawMpX = mCellX + (mCellW - drawMpW) * 0.5 + mpOffX;
                  ctx.drawImage(mpImg, sbMp.x, sbMp.y, sbMp.w, sbMp.h, drawMpX, mCellY + mpOffY, drawMpW, drawMpH);
                } else {
                  ctx.drawImage(mpImg, mCellX + mpOffX, mCellY + mpOffY, mCellW * mpVisScale, mCellH * mpVisScale);
                }
              } else {
                ctx.fillStyle = '#E0F2FE';
                ctx.fillRect(mCellX, mCellY, mCellW, mCellH);
              }
            }
          }
          ctx.save();
          ctx.fillStyle = 'rgba(15, 23, 42, 0.5)';
          ctx.font = '800 12px Onest, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(mpD.direction === 'horizontal' ? '↔' : '↕', mpx + mpD.w * 0.5, mpD.y + mpD.h * 0.56);
          ctx.restore();
        }

        // Ground, Platform & Floating Decor pass (respects decorPlacement & visual transforms)
        for (var di = 0; di < state.decorTiles.length; di++) {
          var dtile = state.decorTiles[di];
          var dPlace = dtile.decorPlacement || (objSettings[dtile.ref] && objSettings[dtile.ref].decorPlacement) || inferRuntimeDecorPlacement(dtile.ref);
          if (dPlace === 'background') continue;
          var dx = dtile.x - state.scrollX;
          var dCullPad = Math.max(dtile.w * 4.5, 280);
          if (dx < -dCullPad || dx > W + dCullPad) continue;
          var dImg = getImg(dtile.ref);
          if (dImg && dImg.complete && dImg.naturalWidth > 0) {
            drawObjectContain(dImg, dx, dtile.y, dtile.w, dtile.h, dPlace !== 'floating', objSettings[dtile.ref], 6.0);
          }
        }

        // Springs
        for (var spi = 0; spi < state.springs.length; spi++) {
          var sp = state.springs[spi];
          var spx = sp.x - state.scrollX;
          if (spx < -60 || spx > W + 60) continue;
          var spImg = getImg(sp.ref);
          var squash = sp.bounceTimer > 0 ? 1 + Math.sin((sp.bounceTimer / 0.28) * Math.PI) * 0.25 : 1;
          var drawH = sp.drawH * squash;
          var drawY = sp.drawY + (sp.drawH - drawH);
          if (spImg && spImg.complete && spImg.naturalWidth > 0) {
            drawObjectContain(spImg, spx, drawY, sp.w, drawH, true);
          } else {
            ctx.fillStyle = '#F28C69';
            ctx.fillRect(spx + 4, drawY + drawH - 16, sp.w - 8, 16);
          }
        }

        // Checkpoints
        for (var cpi = 0; cpi < state.checkpoints.length; cpi++) {
          var cp = state.checkpoints[cpi];
          var cpx = cp.x - state.scrollX;
          if (cpx < -60 || cpx > W + 60) continue;
          if (cp.activated) {
            ctx.save();
            var cpPulse = 32 + Math.sin(state.runTimer * 4) * 5;
            var cg = ctx.createRadialGradient(cpx + cp.w / 2, cp.y + cp.h * 0.5, 4, cpx + cp.w / 2, cp.y + cp.h * 0.5, cpPulse);
            cg.addColorStop(0, 'rgba(32, 181, 167, 0.55)');
            cg.addColorStop(1, 'rgba(32, 181, 167, 0)');
            ctx.fillStyle = cg;
            ctx.beginPath();
            ctx.arc(cpx + cp.w / 2, cp.y + cp.h * 0.5, cpPulse, 0, Math.PI * 2);
            ctx.fill();
            if (cp.activateAnimTimer > 0) {
              var ringProg = 1 - clampNum(cp.activateAnimTimer / 0.85, 0, 1);
              ctx.globalAlpha = clampNum(1 - ringProg, 0, 1);
              ctx.strokeStyle = '#FACC15';
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(cpx + cp.w / 2, cp.y + cp.h * 0.45, 16 + ringProg * 36, 0, Math.PI * 2);
              ctx.stroke();
            }
            ctx.restore();
          }
          var cpImg = getImg(cp.ref);
          if (cpImg && cpImg.complete && cpImg.naturalWidth > 0) {
            drawObjectContain(cpImg, cpx, cp.y, cp.w, cp.h, true);
          } else {
            ctx.fillStyle = cp.activated ? '#20B5A7' : '#F3C54A';
            ctx.fillRect(cpx + cp.w * 0.4, cp.y + 8, 6, cp.h - 8);
            ctx.fillRect(cpx + cp.w * 0.4 + 6, cp.y + 8, 18, 14);
          }
          if (cp.activated) {
            ctx.save();
            ctx.fillStyle = '#20B5A7';
            ctx.beginPath();
            ctx.arc(cpx + cp.w * 0.5, cp.y - 6, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }

        function drawExpressivePortal(centerX, centerY, portalW, portalH, imgObj) {
          var isTrans = Boolean(state.portalTransition && state.portalTransition.active);
          var transProg = isTrans
            ? clampNum(state.portalTransition.timer / Math.max(0.1, state.portalTransition.duration), 0, 1)
            : 0;
          var breath = Math.sin(state.runTimer * 3.4);
          var auraR = (isTrans ? 76 + transProg * 54 : 62 + breath * 7);
          ctx.save();
          var pAuraG = ctx.createRadialGradient(centerX, centerY, 8, centerX, centerY, auraR);
          pAuraG.addColorStop(0, isTrans ? 'rgba(254, 240, 138, 0.92)' : 'rgba(253, 224, 71, 0.52)');
          pAuraG.addColorStop(0.55, isTrans ? 'rgba(32, 181, 167, 0.58)' : 'rgba(32, 181, 167, 0.28)');
          pAuraG.addColorStop(1, 'rgba(32, 181, 167, 0)');
          ctx.fillStyle = pAuraG;
          ctx.beginPath();
          ctx.arc(centerX, centerY, auraR, 0, Math.PI * 2);
          ctx.fill();

          // Shimmering rotating outer energy ring
          ctx.save();
          ctx.translate(centerX, centerY);
          ctx.rotate(state.runTimer * (isTrans ? 4.2 : 1.15));
          ctx.strokeStyle = isTrans ? 'rgba(254, 240, 138, 0.92)' : 'rgba(250, 204, 21, 0.72)';
          ctx.lineWidth = isTrans ? 3.5 : 2.2;
          if (typeof ctx.setLineDash === 'function') ctx.setLineDash([12, 10]);
          ctx.beginPath();
          ctx.ellipse(0, 0, portalW * 0.44, portalH * 0.46, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Counter-rotating teal inner halo
          ctx.save();
          ctx.translate(centerX, centerY);
          ctx.rotate(-state.runTimer * (isTrans ? 3.6 : 0.85));
          ctx.strokeStyle = 'rgba(45, 212, 191, 0.65)';
          ctx.lineWidth = 1.8;
          if (typeof ctx.setLineDash === 'function') ctx.setLineDash([8, 14]);
          ctx.beginPath();
          ctx.ellipse(0, 0, portalW * 0.36, portalH * 0.38, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          // Draw custom PNG or preset portal sprite cleanly inside animated frame
          if (imgObj && imgObj.complete && imgObj.naturalWidth > 0) {
            drawObjectContain(imgObj, centerX - portalW * 0.5, centerY - portalH * 0.5, portalW, portalH, true);
          } else {
            ctx.fillStyle = '#F3C54A';
            ctx.beginPath();
            ctx.ellipse(centerX, centerY, portalW * 0.3, portalH * 0.46, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#20B5A7';
            ctx.beginPath();
            ctx.ellipse(centerX, centerY, portalW * 0.18, portalH * 0.34, 0, 0, Math.PI * 2);
            ctx.fill();
          }

          // Orbiting & rising portal sparks (always visible in idle & boosted in transition)
          var sparkCount = isTrans ? 10 : 6;
          for (var spk = 0; spk < sparkCount; spk++) {
            var ang = state.runTimer * (isTrans ? 4.8 : 2.1) + (Math.PI * 2 * spk) / sparkCount;
            var rx = portalW * 0.46 + Math.sin(state.runTimer * 3 + spk) * 5;
            var ry = portalH * 0.46;
            var sxPt = centerX + Math.cos(ang) * rx;
            var syPt = centerY + Math.sin(ang) * ry - ((state.runTimer * 18 + spk * 7) % 14);
            ctx.fillStyle = spk % 2 === 0 ? '#FEF08A' : '#5EEAD4';
            ctx.globalAlpha = 0.6 + Math.sin(state.runTimer * 5 + spk) * 0.35;
            ctx.beginPath();
            ctx.arc(sxPt, syPt, isTrans ? 3.5 : 2.4, 0, Math.PI * 2);
            ctx.fill();
          }

          var portalNeedKey = Boolean((state.keysRequiredCount || 0) > 0 && (state.keysCollectedCount || 0) < (state.keysRequiredCount || 1));
          if (portalNeedKey) {
            ctx.save();
            ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
            ctx.beginPath();
            ctx.ellipse(centerX, centerY, portalW * 0.34, portalH * 0.42, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            var lockY = centerY - portalH * 0.54 + Math.sin(state.runTimer * 3.5) * 3;
            ctx.fillStyle = '#FFFBEB';
            ctx.strokeStyle = '#D97706';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(centerX, lockY, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#B45309';
            ctx.font = '800 12px Onest, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('КЛЮЧ', centerX, lockY - 22);
            // Simple crisp padlock glyph
            ctx.strokeStyle = '#B45309';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(centerX, lockY - 2, 4, Math.PI, 0);
            ctx.stroke();
            ctx.fillStyle = '#D97706';
            ctx.fillRect(centerX - 6, lockY - 1, 12, 9);
            ctx.restore();
          }

          if (isTrans) {
            ctx.globalAlpha = clampNum(0.85 - transProg * 0.5, 0.2, 0.9);
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(centerX, centerY, 22 + transProg * 72, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Platformer portal
        if (state.portalBox) {
          var finishPx = state.portalBox.drawX - state.scrollX;
          var pFootY = state.portalBox.footY;
          if (finishPx > -160 && finishPx < W + 160) {
            var platPortalImg = lvl.portalRef ? getImg(lvl.portalRef) : null;
            drawExpressivePortal(finishPx + state.tileSize * 0.5, pFootY - 63, 102, 126, platPortalImg);
          }
        }
      } else {
        // Ground strip (auto-runner seamless tiles)
        var groundH = H - GROUND_Y;
        ctx.fillStyle = lvl.groundColor || '#3E6B48';
        ctx.fillRect(0, GROUND_Y, W, groundH);
        var groundImg = lvl.groundRef ? getImg(lvl.groundRef) : null;
        if (groundImg && groundImg.complete && groundImg.naturalWidth > 0 && groundImg.naturalHeight > 0) {
          var tileW = Math.max(96, Math.round((groundImg.naturalWidth / groundImg.naturalHeight) * groundH));
          var gOff = Math.floor(state.scrollX % tileW);
          for (var tx = -gOff; tx < W + tileW; tx += tileW) {
            ctx.drawImage(groundImg, tx, GROUND_Y, tileW + 1, groundH);
          }
        } else {
          ctx.fillStyle = lvl.groundAccentColor || '#66B05E';
          ctx.fillRect(0, GROUND_Y, W, 12);
          ctx.fillStyle = 'rgba(255,255,255,0.16)';
          var stepOff = Math.floor(state.scrollX % 80);
          for (var gx = -stepOff; gx < W; gx += 80) {
            ctx.fillRect(gx, GROUND_Y + 24, 34, 8);
          }
        }

        // Auto-runner Finish portal
        var finishX = PLAYER_X + (state.levelLength - state.scrollX);
        if (finishX < W + 160) {
          var portalImg = lvl.portalRef ? getImg(lvl.portalRef) : null;
          ctx.save();
          var auraR = 72 + Math.sin(state.runTimer * 4) * 6;
          var auraG = ctx.createRadialGradient(finishX + 40, GROUND_Y - 72, 10, finishX + 40, GROUND_Y - 72, auraR);
          auraG.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
          auraG.addColorStop(1, 'rgba(32, 181, 167, 0)');
          ctx.fillStyle = auraG;
          ctx.beginPath();
          ctx.arc(finishX + 40, GROUND_Y - 72, auraR, 0, Math.PI * 2);
          ctx.fill();
          if (portalImg && portalImg.complete && portalImg.naturalWidth > 0) {
            drawObjectContain(portalImg, finishX - 24, GROUND_Y - 148, 132, 148, true);
          } else {
            ctx.fillStyle = '#F3C54A';
            ctx.beginPath();
            ctx.ellipse(finishX + 36, GROUND_Y - 76, 36, 76, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#20B5A7';
            ctx.beginPath();
            ctx.ellipse(finishX + 36, GROUND_Y - 76, 22, 54, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // Collectibles (bob + coin spin + effect aura + proportional contain)
      for (var i = 0; i < state.items.length; i++) {
        var it = state.items[i];
        if (it.collected) continue;
        var sx = worldToScreenX(it.x);
        if (sx < -60 || sx > W + 60) continue;
        var bob = Math.sin(state.runTimer * 4.5 + i) * 5;
        var img = getImg(it.ref);
        var isCoinItem = isCoinCollectible(it);
        var cxItem = sx + it.w * 0.5;
        var cyItem = it.y + it.h * 0.5 + bob;
        ctx.save();
        // Subtle effect-specific aura
        if (it.effect === 'energy' || it.effect === 'life' || it.effect === 'unlock_door' || it.effect === 'bonus') {
          var auraPulse = 0.85 + Math.sin(state.runTimer * 5.2 + i) * 0.15;
          var colAuraR = Math.max(it.w, it.h) * 0.58 * auraPulse;
          var colAuraG = ctx.createRadialGradient(cxItem, cyItem, 4, cxItem, cyItem, colAuraR);
          if (it.effect === 'energy') {
            colAuraG.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
            colAuraG.addColorStop(1, 'rgba(56, 189, 248, 0)');
          } else if (it.effect === 'life') {
            colAuraG.addColorStop(0, 'rgba(251, 113, 133, 0.36)');
            colAuraG.addColorStop(1, 'rgba(52, 211, 153, 0)');
          } else if (it.effect === 'unlock_door') {
            colAuraG.addColorStop(0, 'rgba(45, 212, 191, 0.42)');
            colAuraG.addColorStop(1, 'rgba(250, 204, 21, 0)');
          } else {
            colAuraG.addColorStop(0, 'rgba(250, 204, 21, 0.42)');
            colAuraG.addColorStop(1, 'rgba(168, 85, 247, 0)');
          }
          ctx.fillStyle = colAuraG;
          ctx.beginPath();
          ctx.arc(cxItem, cyItem, colAuraR, 0, Math.PI * 2);
          ctx.fill();
        }
        if (isCoinItem) {
          var spinCos = Math.cos(state.runTimer * 4.4 + i * 0.9);
          var spinScaleX = (spinCos >= 0 ? 1 : -1) * Math.max(0.2, Math.abs(spinCos));
          ctx.translate(cxItem, cyItem);
          ctx.scale(spinScaleX, 1);
          ctx.translate(-cxItem, -cyItem);
        } else if (it.effect === 'life') {
          var heartBeat = 1 + Math.sin(state.runTimer * 5.5 + i) * 0.05;
          ctx.translate(cxItem, cyItem);
          ctx.scale(heartBeat, heartBeat);
          ctx.translate(-cxItem, -cyItem);
        }
        var colVisScale = 0.82;
        var colDrawW = it.w * colVisScale;
        var colDrawH = it.h * colVisScale;
        var colDrawX = sx + (it.w - colDrawW) * 0.5;
        var colDrawY = it.y + bob + (it.h - colDrawH) * 0.5;
        if (img && img.complete && img.naturalWidth > 0) {
          drawObjectContain(img, colDrawX, colDrawY, colDrawW, colDrawH, false, objSettings[it.ref]);
        } else {
          ctx.fillStyle = '#F3C54A';
          ctx.beginPath();
          ctx.arc(cxItem, cyItem, Math.round(18 * colVisScale), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Obstacles & Dynamic Hazards
      for (var j = 0; j < state.obstacles.length; j++) {
        var ob = state.obstacles[j];
        var ox = worldToScreenX(ob.x);
        var oImg = getImg(ob.ref);

        if (ob.hazardType === 'bomb') {
          var bScreenCx = ox + ob.w * 0.5;
          var bScreenCy = ob.y + ob.h * 0.5;
          if (ob.bombState === 'exploded') {
            if (ob.explosionTimer > 0) {
              var expProg = 1 - clampNum(ob.explosionTimer / 0.45, 0, 1);
              var expR = Math.max(16, ob.blastRadiusPx * (0.35 + expProg * 0.72));
              ctx.save();
              ctx.globalAlpha = clampNum(1 - expProg, 0.05, 0.92);
              var expGrad = ctx.createRadialGradient(bScreenCx, bScreenCy, 6, bScreenCx, bScreenCy, expR);
              expGrad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
              expGrad.addColorStop(0.5, 'rgba(249, 115, 22, 0.78)');
              expGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
              ctx.fillStyle = expGrad;
              ctx.beginPath();
              ctx.arc(bScreenCx, bScreenCy, expR, 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            }
            continue;
          }
          if (ox < -80 || ox > W + 80) continue;
          ctx.save();
          if (ob.bombState === 'warning') {
            var pulseRate = clampNum(8 + (1 - ob.fuseTimer / Math.max(0.2, ob.fuseSec)) * 18, 8, 26);
            var pulse = 1 + Math.sin(state.runTimer * pulseRate) * 0.14;
            ctx.globalAlpha = 0.24 + Math.abs(Math.sin(state.runTimer * pulseRate)) * 0.25;
            ctx.strokeStyle = '#EF4444';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(bScreenCx, bScreenCy, ob.blastRadiusPx, 0, Math.PI * 2);
            ctx.stroke();
            ctx.globalAlpha = 1;
            ctx.translate(bScreenCx, bScreenCy);
            ctx.scale(pulse, pulse);
            ctx.translate(-bScreenCx, -bScreenCy);
          }
          if (oImg && oImg.complete && oImg.naturalWidth > 0) {
            drawObjectContain(oImg, ox, ob.y, ob.w, ob.h, true, objSettings[ob.ref]);
          } else {
            ctx.fillStyle = ob.bombState === 'warning' ? '#EF4444' : '#334155';
            ctx.beginPath();
            ctx.arc(bScreenCx, bScreenCy, ob.w * 0.38, 0, Math.PI * 2);
            ctx.fill();
          }
          if (ob.bombState === 'warning') {
            var fuseBlink = Math.floor(state.runTimer * 18) % 2 === 0;
            ctx.fillStyle = fuseBlink ? '#FEF08A' : '#F97316';
            ctx.beginPath();
            ctx.arc(bScreenCx + ob.w * 0.14, ob.y + 4, fuseBlink ? 6 : 4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          continue;
        }

        if (ob.hazardType === 'falling_meteor') {
          var mBaseScreenX = worldToScreenX(ob.baseX);
          if (ob.meteorState === 'warning') {
            if (mBaseScreenX > -80 && mBaseScreenX < W + 80) {
              ctx.save();
              var warnPulse = 0.45 + Math.abs(Math.sin(state.runTimer * 14)) * 0.45;
              ctx.globalAlpha = warnPulse;
              ctx.strokeStyle = '#F97316';
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.arc(mBaseScreenX + ob.w * 0.5, ob.baseY + ob.h * 0.5, ob.w * 0.45, 0, Math.PI * 2);
              ctx.stroke();
              ctx.fillStyle = '#EF4444';
              ctx.font = '900 18px Onest, sans-serif';
              ctx.textAlign = 'center';
              ctx.fillText('!', mBaseScreenX + ob.w * 0.5, 36);
              ctx.restore();
            }
            continue;
          }
          if (ob.meteorState !== 'falling') continue;
          if (ox < -80 || ox > W + 80) continue;
          if (oImg && oImg.complete && oImg.naturalWidth > 0) {
            drawObjectContain(oImg, ox, ob.y, ob.w, ob.h, true, objSettings[ob.ref]);
          } else {
            ctx.fillStyle = '#F97316';
            ctx.beginPath();
            ctx.arc(ox + ob.w * 0.5, ob.y + ob.h * 0.5, ob.w * 0.42, 0, Math.PI * 2);
            ctx.fill();
          }
          continue;
        }

        if (ob.hazardType === 'rolling_boulder') {
          if (ob.boulderState === 'removed') continue;
          if (ox < -80 || ox > W + 80) continue;
          var rCx = ox + ob.w * 0.5;
          var rCy = ob.y + ob.h * 0.5;
          ctx.save();
          ctx.translate(rCx, rCy);
          ctx.rotate(ob.rotation || 0);
          ctx.translate(-rCx, -rCy);
          if (oImg && oImg.complete && oImg.naturalWidth > 0) {
            drawObjectContain(oImg, ox, ob.y, ob.w, ob.h, true, objSettings[ob.ref]);
          } else {
            ctx.fillStyle = '#78716C';
            ctx.beginPath();
            ctx.arc(rCx, rCy, ob.w * 0.44, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          continue;
        }

        if (ox < -80 || ox > W + 80) continue;
        if (oImg && oImg.complete && oImg.naturalWidth > 0) {
          drawObjectContain(oImg, ox, ob.y, ob.w, ob.h, true, objSettings[ob.ref]);
        } else {
          ctx.fillStyle = '#F28C69';
          ctx.fillRect(ox, ob.y, ob.w, ob.h);
        }
        if (showHitboxes) {
          var dbgObsBox = getObstacleHitbox(ob, ox);
          ctx.strokeStyle = 'rgba(242, 92, 84, 0.9)';
          ctx.lineWidth = 2;
          ctx.strokeRect(dbgObsBox.x, dbgObsBox.y, dbgObsBox.w, dbgObsBox.h);
        }
      }

      // Particles (coins, bomb explosion, enemy hits, melee sparks, bonus pickup rings/hearts/stars)
      for (var pti = 0; pti < state.particles.length; pti++) {
        var ptDraw = state.particles[pti];
        var ptx = worldToScreenX(ptDraw.x);
        if (ptx < -80 || ptx > W + 80) continue;
        ctx.save();
        var ptAlpha = clampNum(ptDraw.life / Math.max(0.05, ptDraw.maxLife || 0.4), 0, 1);
        ctx.globalAlpha = ptAlpha;
        if (ptDraw.kind === 'ring') {
          ctx.strokeStyle = ptDraw.color || '#38BDF8';
          ctx.lineWidth = ptDraw.lineWidth || 3;
          ctx.beginPath();
          ctx.arc(ptx, ptDraw.y, Math.max(4, ptDraw.r || 12), 0, Math.PI * 2);
          ctx.stroke();
        } else if (ptDraw.kind === 'heart') {
          var hs = ptDraw.r || 6;
          ctx.fillStyle = ptDraw.color || '#FB7185';
          ctx.beginPath();
          ctx.moveTo(ptx, ptDraw.y + hs * 0.6);
          ctx.bezierCurveTo(ptx - hs, ptDraw.y - hs * 0.15, ptx - hs * 0.55, ptDraw.y - hs, ptx, ptDraw.y - hs * 0.32);
          ctx.bezierCurveTo(ptx + hs * 0.55, ptDraw.y - hs, ptx + hs, ptDraw.y - hs * 0.15, ptx, ptDraw.y + hs * 0.6);
          ctx.fill();
        } else if (ptDraw.kind === 'star') {
          var sr = ptDraw.r || 5;
          ctx.fillStyle = ptDraw.color || '#FACC15';
          ctx.beginPath();
          ctx.moveTo(ptx, ptDraw.y - sr);
          ctx.lineTo(ptx + sr * 0.35, ptDraw.y - sr * 0.35);
          ctx.lineTo(ptx + sr, ptDraw.y);
          ctx.lineTo(ptx + sr * 0.35, ptDraw.y + sr * 0.35);
          ctx.lineTo(ptx, ptDraw.y + sr);
          ctx.lineTo(ptx - sr * 0.35, ptDraw.y + sr * 0.35);
          ctx.lineTo(ptx - sr, ptDraw.y);
          ctx.lineTo(ptx - sr * 0.35, ptDraw.y - sr * 0.35);
          ctx.closePath();
          ctx.fill();
        } else if (ptDraw.kind === 'spark') {
          var spCol = ptDraw.color || '#FACC15';
          var spMag = Math.max(1, Math.sqrt((ptDraw.vx || 0) * (ptDraw.vx || 0) + (ptDraw.vy || 0) * (ptDraw.vy || 0)));
          var spLen = Math.min(18, Math.max(6, spMag * 0.045));
          var spDx = (ptDraw.vx || 0) / spMag;
          var spDy = (ptDraw.vy || 0) / spMag;
          ctx.shadowColor = spCol;
          ctx.shadowBlur = 8;
          ctx.strokeStyle = spCol;
          ctx.lineWidth = ptDraw.r || 2.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(ptx - spDx * spLen, ptDraw.y - spDy * spLen);
          ctx.lineTo(ptx, ptDraw.y);
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(ptx, ptDraw.y, Math.max(1.2, (ptDraw.r || 2.5) * 0.55), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = ptDraw.color || '#FACC15';
          ctx.beginPath();
          ctx.arc(ptx, ptDraw.y, ptDraw.r || 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Enemies (crisp PNG multi-state frames: idle, 3-frame move ping-pong at 4 FPS, event-driven attack, hit, death)
      for (var k = 0; k < state.enemies.length; k++) {
        var en = state.enemies[k];
        if (en.dead) continue;
        var ex = worldToScreenX(en.x);
        if (ex < -140 || ex > W + 140) continue;

        var isFlyEnemy = Boolean(en.canFly || en.behavior === 'fly');
        var isMovingEn = !en.dying && (Math.abs(en.lastDx || 0) > 0.05 || Math.abs(en.lastDy || 0) > 0.05);
        var isAttackingEn = !en.dying && ((en.windupTimer || 0) > 0 || (en.attackAnimTimer || 0) > 0);
        var activeEnRef = en.ref;
        var activeFrames = en.customFrames || en.presetFrames;
        var enStateMode = 'idle';
        if (activeFrames) {
          var frameList = null;
          if (en.dying && activeFrames.death && activeFrames.death.length) {
            frameList = activeFrames.death;
            enStateMode = 'death';
          } else if (en.hitFlashTimer > 0 && activeFrames.hit && activeFrames.hit.length) {
            frameList = activeFrames.hit;
            enStateMode = 'hit';
          } else if (isAttackingEn && activeFrames.attack && activeFrames.attack.length) {
            frameList = activeFrames.attack;
            enStateMode = 'attack';
          } else if (
            activeFrames.run &&
            activeFrames.run.length &&
            (isMovingEn || isFlyEnemy)
          ) {
            frameList = activeFrames.run;
            enStateMode = 'run';
          } else if (activeFrames.idle && activeFrames.idle.length) {
            frameList = activeFrames.idle;
            enStateMode = 'idle';
          }
          if (frameList && frameList.length) {
            var frameClock = enStateMode === 'run'
              ? (typeof en.moveAnimTime === 'number' ? en.moveAnimTime : state.runTimer)
              : (typeof en.idleAnimTime === 'number' ? en.idleAnimTime : state.runTimer);
            var frameRate = enStateMode === 'run' ? 4 : 3;
            activeEnRef = frameList[Math.floor(frameClock * frameRate) % frameList.length] || en.ref;
          }
        }

        if (!en.dying && isAttackingEn) {
          ctx.save();
          ctx.fillStyle = en.attackType === 'ranged' ? 'rgba(56, 189, 248, 0.24)' : 'rgba(244, 63, 94, 0.22)';
          ctx.beginPath();
          ctx.arc(ex + en.w * 0.5, en.y + en.h * 0.5, en.w * 0.56, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        var eImg = getImg(activeEnRef) || getImg(en.ref);
        var animOy = 0;
        var animScaleX = 1;
        var animScaleY = 1;
        var animRot = 0;
        if (en.dying) {
          var deathProgress = clampNum(1 - ((en.deathTimer || 0) / 0.42), 0, 1);
          animScaleX = 1 - deathProgress * 0.25;
          animScaleY = 1 - deathProgress * 0.25;
          animOy = deathProgress * 6;
        } else if (isAttackingEn) {
          animScaleX = 1.03;
          animScaleY = 0.98;
          animRot = (en.facing || 1) * 0.045;
        } else if (isFlyEnemy) {
          var flyClock = typeof en.moveAnimTime === 'number' ? en.moveAnimTime : state.runTimer;
          animOy = Math.sin(flyClock * 2.6 + k) * 2.0;
          animRot = (en.facing || 1) * (en.nearHero ? 0.045 : 0.02);
        } else if (isMovingEn) {
          // Ground multi-frame stride sprites convey leg/body motion cleanly without artificial vertical hopping
          animOy = 0;
          animRot = 0;
        } else {
          // Calm stationary idle with ultra-subtle gentle breathing anchored at feet
          var idleClock = typeof en.idleAnimTime === 'number' ? en.idleAnimTime : state.runTimer;
          animScaleY = 1 + Math.sin(idleClock * 2.1 + k) * 0.012;
        }
        ctx.save();
        if (en.dying) {
          ctx.globalAlpha = clampNum((en.deathTimer || 0) / 0.42, 0.12, 1);
        } else if (en.hitFlashTimer > 0) {
          ctx.globalAlpha = Math.floor(en.hitFlashTimer * 24) % 2 === 0 ? 0.65 : 0.95;
        }
        var ePivotX = ex + en.w * 0.5;
        var ePivotY = isFlyEnemy ? (en.y + en.h * 0.5 + animOy) : (en.y + en.h + animOy);
        ctx.translate(ePivotX, ePivotY);
        if (animRot !== 0) ctx.rotate(animRot);
        ctx.scale((en.facing === -1 ? -1 : 1) * animScaleX, animScaleY);
        ctx.translate(-ePivotX, -(isFlyEnemy ? (en.y + en.h * 0.5) : (en.y + en.h)));
        if (eImg && eImg.complete && eImg.naturalWidth > 0) {
          drawEnemySpriteFrame(eImg, activeFrames, ex, en.y, en.w, en.h, !isFlyEnemy, objSettings[en.ref]);
        } else {
          ctx.fillStyle = '#9679DD';
          ctx.beginPath();
          ctx.arc(ex + en.w / 2, en.y + en.h / 2, en.w / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Compact HP bar above enemy when damaged or multi-HP or hero nearby
        var showHpBar = !en.dying && (en.maxHp > 1 || en.hp < en.maxHp || en.nearHero) && (en.hp > 0);
        if (showHpBar) {
          var barW = Math.max(34, Math.min(54, en.w));
          var barX = ex + (en.w - barW) * 0.5;
          var barY = en.y - 10;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.fillRect(barX - 1, barY - 1, barW + 2, 7);
          ctx.fillStyle = en.hp <= 1 ? '#F43F5E' : '#22C55E';
          ctx.fillRect(barX, barY, barW * clampNum((en.hp || 1) / Math.max(1, en.maxHp || 1), 0, 1), 5);
        }

        // Subtle enemy name label when hero approaches
        if (en.nearHero && en.name) {
          ctx.save();
          ctx.font = '700 11px Onest, sans-serif';
          ctx.textAlign = 'center';
          var nmW = Math.min(130, Math.max(48, ctx.measureText(en.name).width + 12));
          ctx.fillStyle = 'rgba(11, 18, 24, 0.74)';
          ctx.fillRect(ex + en.w * 0.5 - nmW * 0.5, en.y - 26, nmW, 14);
          ctx.fillStyle = '#F8FAFC';
          ctx.fillText(en.name, ex + en.w * 0.5, en.y - 15);
          ctx.restore();
        }

        if (showHitboxes) {
          var dbgEnBox = getEnemyHitbox(en, ex);
          ctx.strokeStyle = 'rgba(150, 121, 221, 0.95)';
          ctx.lineWidth = 2;
          ctx.strokeRect(dbgEnBox.x, dbgEnBox.y, dbgEnBox.w, dbgEnBox.h);
        }
      }

      // Hero Melee Visual Effects & Projectiles
      if (state.heroSlashBox && state.heroSlashTimer > 0 && state.heroSlashBox.effectType !== 'none') {
        var sDraw = state.heroSlashBox;
        var sxSlash = worldToScreenX(sDraw.x);
        var sCx = sxSlash + sDraw.w * 0.5;
        var sCy = sDraw.y + sDraw.h * 0.5;
        var sDir = sDraw.facing === -1 ? -1 : 1;
        var sCol = sDraw.effectColor || '#FACC15';
        var sTotal = Math.max(0.05, sDraw.totalTimer || 0.25);
        var sProg = clampNum(1 - state.heroSlashTimer / sTotal, 0, 1);
        var sAlpha = clampNum(1 - sProg * 0.72, 0.14, 1);
        ctx.save();
        ctx.globalAlpha = sAlpha;
        ctx.shadowColor = sCol;
        ctx.shadowBlur = 14;
        if (sDraw.effectType === 'sparks') {
          var sparkOriginX = sxSlash + (sDir >= 0 ? sDraw.w * 0.35 : sDraw.w * 0.65);
          ctx.fillStyle = sCol;
          ctx.beginPath();
          ctx.arc(sparkOriginX, sCy, Math.max(4, 14 * (1 - sProg * 0.65)), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(sparkOriginX, sCy, Math.max(2, 7 * (1 - sProg * 0.7)), 0, Math.PI * 2);
          ctx.fill();
          var sparkAngles = [-0.78, -0.46, -0.18, 0.05, 0.28, 0.56, 0.84];
          for (var spIdx = 0; spIdx < sparkAngles.length; spIdx++) {
            var spAng = (sDir >= 0 ? 0 : Math.PI) + sparkAngles[spIdx];
            var innerR = 6 + sProg * 16;
            var outerR = innerR + (16 + (spIdx % 3) * 8) * (1 - sProg * 0.35);
            ctx.strokeStyle = spIdx % 2 === 0 ? sCol : '#FFFFFF';
            ctx.lineWidth = spIdx % 2 === 0 ? 3 : 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(sparkOriginX + Math.cos(spAng) * innerR, sCy + Math.sin(spAng) * innerR);
            ctx.lineTo(sparkOriginX + Math.cos(spAng) * outerR, sCy + Math.sin(spAng) * outerR);
            ctx.stroke();
          }
        } else if (sDraw.effectType === 'slashes') {
          var slOff = sProg * 6 * sDir;
          var x1 = sxSlash + sDraw.w * 0.14 + slOff;
          var x2 = sxSlash + sDraw.w * 0.88 + slOff;
          var y1 = sDraw.y + sDraw.h * 0.14;
          var y2 = sDraw.y + sDraw.h * 0.86;
          ctx.lineCap = 'round';
          ctx.strokeStyle = sCol;
          ctx.lineWidth = Math.max(2, 7 * (1 - sProg * 0.45));
          ctx.beginPath();
          ctx.moveTo(sDir >= 0 ? x1 : x2, y1);
          ctx.lineTo(sDir >= 0 ? x2 : x1, y2);
          ctx.moveTo(sDir >= 0 ? x1 + 6 : x2 - 6, y2 - 6);
          ctx.lineTo(sDir >= 0 ? x2 - 4 : x1 + 4, y1 + 4);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = Math.max(1.2, 3 * (1 - sProg * 0.5));
          ctx.beginPath();
          ctx.moveTo(sDir >= 0 ? x1 : x2, y1);
          ctx.lineTo(sDir >= 0 ? x2 : x1, y2);
          ctx.moveTo(sDir >= 0 ? x1 + 6 : x2 - 6, y2 - 6);
          ctx.lineTo(sDir >= 0 ? x2 - 4 : x1 + 4, y1 + 4);
          ctx.stroke();
        } else if (sDraw.effectType === 'shockwave') {
          var waveR = Math.max(10, Math.min(sDraw.w, sDraw.h) * (0.32 + sProg * 0.58));
          ctx.strokeStyle = sCol;
          ctx.lineWidth = Math.max(2, 6 * (1 - sProg * 0.55));
          ctx.beginPath();
          ctx.ellipse(sCx + sDir * sProg * 8, sCy, waveR * 0.78, waveR, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = Math.max(1, 2.5 * (1 - sProg * 0.6));
          ctx.beginPath();
          ctx.ellipse(sCx + sDir * sProg * 8, sCy, waveR * 0.56, waveR * 0.72, 0, sDir >= 0 ? -1.1 : Math.PI - 1.1, sDir >= 0 ? 1.1 : Math.PI + 1.1);
          ctx.stroke();
        } else if (sDraw.effectType === 'starburst') {
          var pts = 8;
          var outerStar = Math.min(sDraw.w, sDraw.h) * (0.42 + sProg * 0.25);
          var innerStar = outerStar * 0.42;
          var rotBase = sProg * 0.45 * sDir;
          ctx.fillStyle = sCol;
          ctx.beginPath();
          for (var st = 0; st < pts * 2; st++) {
            var rSt = st % 2 === 0 ? outerStar : innerStar;
            var aSt = rotBase + (st * Math.PI) / pts;
            var pxSt = sCx + Math.cos(aSt) * rSt;
            var pySt = sCy + Math.sin(aSt) * rSt;
            if (st === 0) ctx.moveTo(pxSt, pySt);
            else ctx.lineTo(pxSt, pySt);
          }
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          for (var stIn = 0; stIn < pts * 2; stIn++) {
            var rStIn = (stIn % 2 === 0 ? outerStar : innerStar) * 0.52;
            var aStIn = rotBase + (stIn * Math.PI) / pts;
            var pxIn = sCx + Math.cos(aStIn) * rStIn;
            var pyIn = sCy + Math.sin(aStIn) * rStIn;
            if (stIn === 0) ctx.moveTo(pxIn, pyIn);
            else ctx.lineTo(pxIn, pyIn);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          // Classic crescent arc ('arc')
          var arcRx = sDraw.w * 0.46;
          var arcRy = sDraw.h * 0.44;
          var startA = sDir >= 0 ? -1.15 : Math.PI - 1.15;
          var endA = sDir >= 0 ? 1.15 : Math.PI + 1.15;
          ctx.strokeStyle = sCol;
          ctx.lineWidth = Math.max(4, 11 * (1 - sProg * 0.4));
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.ellipse(sCx - sDir * 4, sCy, arcRx, arcRy, 0, startA, endA);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = Math.max(1.5, 4 * (1 - sProg * 0.5));
          ctx.beginPath();
          ctx.ellipse(sCx - sDir * 2, sCy, arcRx * 0.88, arcRy * 0.88, 0, startA + 0.15, endA - 0.15);
          ctx.stroke();
        }
        ctx.restore();
      }
      for (var hpDrawIdx = 0; hpDrawIdx < state.heroProjectiles.length; hpDrawIdx++) {
        var hpD = state.heroProjectiles[hpDrawIdx];
        var hpx = worldToScreenX(hpD.x);
        if (hpx < -80 || hpx > W + 80) continue;
        var pSprImg = hpD.spriteRef ? getImg(hpD.spriteRef) : null;
        var pScale = hpD.sizeScale || 1;
        var prSize = Math.max(16, Math.round(30 * pScale));
        var pGlowOn = hpD.glow !== false;
        var pGlowCol = hpD.glowColor || hpD.color || '#38BDF8';
        var glowPulse = 1 + 0.14 * Math.sin((state.clock || 0) * 14 + hpDrawIdx);

        if (pGlowOn) {
          var auraR = Math.max(prSize * 0.85, (hpD.r || 9) * 2.3) * glowPulse;
          ctx.save();
          var auraGrad = ctx.createRadialGradient(hpx, hpD.y, 1, hpx, hpD.y, auraR);
          auraGrad.addColorStop(0, pGlowCol);
          auraGrad.addColorStop(0.45, pGlowCol);
          auraGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = 0.42;
          ctx.fillStyle = auraGrad;
          ctx.beginPath();
          ctx.arc(hpx, hpD.y, auraR, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (pSprImg && pSprImg.complete && pSprImg.naturalWidth > 0) {
          ctx.save();
          if (pGlowOn) {
            ctx.shadowColor = pGlowCol;
            ctx.shadowBlur = Math.round(14 * pScale);
          }
          if (hpD.facing === -1) {
            ctx.translate(hpx, hpD.y);
            ctx.scale(-1, 1);
            drawObjectContain(pSprImg, -prSize * 0.5, -prSize * 0.5, prSize, prSize, true);
          } else {
            drawObjectContain(pSprImg, hpx - prSize * 0.5, hpD.y - prSize * 0.5, prSize, prSize, true);
          }
          ctx.restore();
        } else {
          ctx.save();
          if (pGlowOn) {
            ctx.shadowColor = pGlowCol;
            ctx.shadowBlur = Math.round(14 * pScale);
          }
          ctx.fillStyle = pGlowOn ? pGlowCol : (hpD.color || '#38BDF8');
          ctx.beginPath();
          ctx.arc(hpx, hpD.y, hpD.r + 3 * pScale, 0, Math.PI * 2);
          ctx.globalAlpha = 0.35;
          ctx.fill();
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(hpx, hpD.y, hpD.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(hpx - 1, hpD.y - 1, hpD.r * 0.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Enemy Projectiles
      for (var pj = 0; pj < state.projectiles.length; pj++) {
        var prjDraw = state.projectiles[pj];
        var pxDraw = worldToScreenX(prjDraw.x);
        if (pxDraw < -40 || pxDraw > W + 40) continue;
        ctx.save();
        ctx.fillStyle = prjDraw.color || '#38BDF8';
        ctx.beginPath();
        ctx.arc(pxDraw, prjDraw.y, prjDraw.r + 3, 0, Math.PI * 2);
        ctx.globalAlpha = 0.35;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(pxDraw, prjDraw.y, prjDraw.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(pxDraw - 1.5, prjDraw.y - 1.5, prjDraw.r * 0.42, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating combat popups
      for (var pp = 0; pp < state.popups.length; pp++) {
        var popDraw = state.popups[pp];
        var popScreenX = worldToScreenX(popDraw.x);
        ctx.save();
        ctx.globalAlpha = clampNum(popDraw.life / 0.9, 0, 1);
        ctx.font = '800 14px Onest, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#0F172A';
        ctx.fillText(popDraw.text, popScreenX + 1, popDraw.y + 1);
        ctx.fillStyle = popDraw.color || '#FACC15';
        ctx.fillText(popDraw.text, popScreenX, popDraw.y);
        ctx.restore();
      }

      // Character animation state machine (Death > Hit > Attack > Jump/Fall > Run/Land/Idle) + unified virtual container + bottom-center anchor + horizontal flip
      var charCfg = projectConfig.character || {};
      var charPoses = charCfg.poses || {};
      var motionMeta = charCfg.motionVideoMeta || {};
      var spriteCfg = getHeroSpriteSettings();
      var idleFrames = (charCfg.idleFrames && charCfg.idleFrames.length) ? charCfg.idleFrames : null;
      var runFrames = (charCfg.runFrames && charCfg.runFrames.length) ? charCfg.runFrames : null;
      var jumpFrames = (charCfg.jumpFrames && charCfg.jumpFrames.length) ? charCfg.jumpFrames : null;
      var fallFrames = (charCfg.fallFrames && charCfg.fallFrames.length) ? charCfg.fallFrames : null;
      var attackFrames = (charCfg.attackFrames && charCfg.attackFrames.length) ? charCfg.attackFrames : null;
      var hitFramesRaw = (charCfg.hitFrames && charCfg.hitFrames.length)
        ? charCfg.hitFrames
        : ((charCfg.hurtFrames && charCfg.hurtFrames.length) ? charCfg.hurtFrames : null);
      var deathFrames = (charCfg.deathFrames && charCfg.deathFrames.length) ? charCfg.deathFrames : null;
      var metrics = getActiveSpriteMetrics(lvl);
      var pMaxW = metrics.pMaxW;
      var pTargetH = metrics.pTargetH;
      var charScale = charCfg.scale || 1;
      var animClock = isPlat ? state.moveAnimTimer : state.runTimer;
      var airClock = state.airAnimTimer || 0;
      var animState = resolveHeroAnimState(isPlat);
      state.animState = animState;

      function pickLoadedSequenceFrame(frames, clockSec, fpsVal, clampToEnd) {
        if (!frames || !frames.length) return { ref: '', img: null, sequence: null, index: 0 };
        var safeFps = clampNum(fpsVal || 9, 3, 24);
        var rawIdx = Math.floor(Math.max(0, clockSec) * safeFps);
        var idx = clampToEnd ? Math.min(frames.length - 1, rawIdx) : (rawIdx % frames.length);
        var ref = frames[idx];
        var img = getImg(ref);
        if (isImgReady(img)) {
          return { ref: ref, img: img, sequence: frames.length >= 2 ? frames : null, index: idx };
        }
        var nearestReady = null;
        var bestDist = 999999;
        for (var pf = 0; pf < frames.length; pf++) {
          var fRef = frames[pf];
          var fImg = getImg(fRef);
          if (isImgReady(fImg)) {
            var dist = Math.abs(pf - idx);
            if (!nearestReady || dist < bestDist) {
              bestDist = dist;
              nearestReady = { ref: fRef, img: fImg, sequence: frames.length >= 2 ? frames : null, index: pf };
            }
          }
        }
        return nearestReady || { ref: '', img: null, sequence: null, index: 0 };
      }

      function pickFirstReadyPose(candidateRefs) {
        for (var ci = 0; ci < candidateRefs.length; ci++) {
          var cRef = candidateRefs[ci];
          if (!cRef) continue;
          var cImg = getImg(cRef);
          if (isImgReady(cImg)) {
            return { ref: cRef, img: cImg };
          }
        }
        return null;
      }

      var poseKey = 'idle';
      var poseRef = '';
      var pImg = null;
      var activeSequence = null;
      var multiRunActive = false;
      var poseFrameIdx = 0;
      var frameMetaStateKey = '';

      if (animState === 'death') {
        poseKey = 'death';
        var deathPick = pickLoadedSequenceFrame(deathFrames, state.deathAnimClock || 0, Math.min(12, spriteCfg.animFps), true);
        if (deathPick.img) {
          poseRef = deathPick.ref;
          pImg = deathPick.img;
          activeSequence = deathPick.sequence;
          poseFrameIdx = deathPick.index;
          frameMetaStateKey = 'death';
        } else {
          var deathFallback = pickFirstReadyPose([charPoses.death, charPoses.hit, charPoses.hurt, charPoses.fall, charPoses.idle]);
          if (deathFallback) {
            poseRef = deathFallback.ref;
            pImg = deathFallback.img;
            frameMetaStateKey = deathFallback.ref === charPoses.death ? 'death' : '';
          }
        }
      } else if (animState === 'hit') {
        poseKey = 'hit';
        var hitPick = pickLoadedSequenceFrame(hitFramesRaw, state.hitAnimClock || 0, Math.min(14, spriteCfg.animFps), true);
        if (hitPick.img) {
          poseRef = hitPick.ref;
          pImg = hitPick.img;
          activeSequence = hitPick.sequence;
          poseFrameIdx = hitPick.index;
          frameMetaStateKey = 'hit';
        } else {
          var hitFallback = pickFirstReadyPose([charPoses.hit, charPoses.hurt, charPoses.fall, charPoses.idle]);
          if (hitFallback) {
            poseRef = hitFallback.ref;
            pImg = hitFallback.img;
            frameMetaStateKey = (hitFallback.ref === charPoses.hit || hitFallback.ref === charPoses.hurt) ? 'hit' : '';
          }
        }
      } else if (animState === 'attack') {
        poseKey = 'attack';
        var attackFps = Math.max(8, spriteCfg.animFps);
        var attackPick = pickLoadedSequenceFrame(attackFrames, state.attackAnimClock || 0, attackFps, true);
        if (attackPick.img) {
          poseRef = attackPick.ref;
          pImg = attackPick.img;
          activeSequence = attackPick.sequence;
          poseFrameIdx = attackPick.index;
          frameMetaStateKey = 'attack';
        } else {
          var attackFallback = pickFirstReadyPose([charPoses.attack, charPoses.runA, charPoses.idle, charPoses.jump]);
          if (attackFallback) {
            poseRef = attackFallback.ref;
            pImg = attackFallback.img;
            frameMetaStateKey = attackFallback.ref === charPoses.attack ? 'attack' : '';
          }
        }
      } else if (animState === 'jump') {
        poseKey = 'jump';
        var jumpFps = (motionMeta.jump && motionMeta.jump.fps) || 9;
        var jumpClampToEnd = Boolean(jumpFrames && jumpFrames.length > 2);
        var jumpPick = pickLoadedSequenceFrame(jumpFrames, airClock, jumpFps, jumpClampToEnd);
        if (jumpPick.img) {
          poseRef = jumpPick.ref;
          pImg = jumpPick.img;
          activeSequence = jumpPick.sequence;
          poseFrameIdx = jumpPick.index;
          frameMetaStateKey = 'jump';
        } else {
          var jumpFallback = pickFirstReadyPose([charPoses.jump, charPoses.idle, charPoses.runA, charPoses.runB]);
          if (jumpFallback) {
            poseRef = jumpFallback.ref;
            pImg = jumpFallback.img;
            frameMetaStateKey = jumpFallback.ref === charPoses.jump ? 'jump' : (jumpFallback.ref === charPoses.idle ? 'idle' : '');
          }
        }
      } else if (animState === 'fall') {
        poseKey = 'fall';
        var fallFps = (motionMeta.fall && motionMeta.fall.fps) || 8;
        var fallPick = pickLoadedSequenceFrame(fallFrames, airClock, fallFps, false);
        if (fallPick.img) {
          poseRef = fallPick.ref;
          pImg = fallPick.img;
          activeSequence = fallPick.sequence;
          poseFrameIdx = fallPick.index;
          frameMetaStateKey = 'fall';
        } else {
          var fallPoseReady = pickFirstReadyPose([charPoses.fall]);
          if (fallPoseReady) {
            poseRef = fallPoseReady.ref;
            pImg = fallPoseReady.img;
            poseFrameIdx = 0;
            frameMetaStateKey = 'fall';
          } else {
            var fallbackJumpPick = pickLoadedSequenceFrame(jumpFrames, airClock, 8, Boolean(jumpFrames && jumpFrames.length > 2));
            if (fallbackJumpPick.img) {
              poseRef = fallbackJumpPick.ref;
              pImg = fallbackJumpPick.img;
              activeSequence = fallbackJumpPick.sequence;
              poseFrameIdx = fallbackJumpPick.index;
              frameMetaStateKey = 'jump';
            } else {
              var fallFallback = pickFirstReadyPose([charPoses.jump, charPoses.idle, charPoses.runA, charPoses.runB]);
              if (fallFallback) {
                poseRef = fallFallback.ref;
                pImg = fallFallback.img;
                frameMetaStateKey = fallFallback.ref === charPoses.jump ? 'jump' : (fallFallback.ref === charPoses.idle ? 'idle' : '');
              }
            }
          }
        }
      } else if (animState === 'land') {
        poseKey = 'land';
        if (fallFrames && fallFrames.length) {
          var lastFallRef = fallFrames[fallFrames.length - 1];
          var lastFallImg = getImg(lastFallRef);
          if (isImgReady(lastFallImg)) {
            poseRef = lastFallRef;
            pImg = lastFallImg;
            activeSequence = fallFrames.length >= 2 ? fallFrames : null;
            poseFrameIdx = fallFrames.length - 1;
            frameMetaStateKey = 'fall';
          }
        }
        if (!pImg) {
          var idleLandPick = pickLoadedSequenceFrame(idleFrames, state.runTimer, (motionMeta.idle && motionMeta.idle.fps) || 6, false);
          if (idleLandPick.img) {
            poseRef = idleLandPick.ref;
            pImg = idleLandPick.img;
            activeSequence = idleLandPick.sequence;
            poseFrameIdx = idleLandPick.index;
            frameMetaStateKey = 'idle';
          } else {
            var landFallback = pickFirstReadyPose([charPoses.fall, charPoses.idle, charPoses.runA, charPoses.runB]);
            if (landFallback) {
              poseRef = landFallback.ref;
              pImg = landFallback.img;
              frameMetaStateKey = landFallback.ref === charPoses.fall ? 'fall' : (landFallback.ref === charPoses.idle ? 'idle' : '');
            }
          }
        }
      } else if (animState === 'idle') {
        poseKey = 'idle';
        var idleFps = (motionMeta.idle && motionMeta.idle.fps) || 6;
        var idlePick = pickLoadedSequenceFrame(idleFrames, state.runTimer, idleFps, false);
        if (idlePick.img) {
          poseRef = idlePick.ref;
          pImg = idlePick.img;
          activeSequence = idlePick.sequence;
          poseFrameIdx = idlePick.index;
          frameMetaStateKey = 'idle';
        } else {
          var idleFallback = pickFirstReadyPose([charPoses.idle, charPoses.runA, charPoses.runB, charPoses.jump, charPoses.fall]);
          if (idleFallback) {
            poseRef = idleFallback.ref;
            pImg = idleFallback.img;
            frameMetaStateKey = idleFallback.ref === charPoses.idle ? 'idle' : '';
          }
        }
      } else {
        poseKey = 'run';
        var configuredRunFps = (isPlat && lvl.tilemap && lvl.tilemap.animFps)
          || spriteCfg.animFps
          || (motionMeta.run && motionMeta.run.fps)
          || (charCfg.runVideoMeta && charCfg.runVideoMeta.fps)
          || 10;
        var runPick = pickLoadedSequenceFrame(runFrames, animClock, configuredRunFps, false);
        if (runPick.img && runFrames && runFrames.length >= 1) {
          poseRef = runPick.ref;
          pImg = runPick.img;
          activeSequence = runFrames.length >= 2 ? runFrames : null;
          multiRunActive = runFrames.length >= 2;
          poseFrameIdx = runPick.index;
          frameMetaStateKey = 'run';
        } else {
          var pairFps = clampNum(configuredRunFps * 0.7, 3, 18);
          poseKey = Math.floor(animClock * pairFps) % 2 === 0 ? 'runA' : 'runB';
          var altRunKey = poseKey === 'runA' ? 'runB' : 'runA';
          var runFallback = pickFirstReadyPose([
            charPoses[poseKey],
            charPoses[altRunKey],
            charPoses.idle,
            charPoses.jump,
            charPoses.fall
          ]);
          if (runFallback) {
            poseRef = runFallback.ref;
            pImg = runFallback.img;
            frameMetaStateKey = runFallback.ref === charPoses.idle ? 'idle' : '';
          }
        }
      }

      if (!isImgReady(pImg)) {
        var anyHeroSeq = pickLoadedSequenceFrame(
          (idleFrames && idleFrames.length ? idleFrames : null) ||
          (runFrames && runFrames.length ? runFrames : null) ||
          (jumpFrames && jumpFrames.length ? jumpFrames : null) ||
          fallFrames,
          animClock,
          8,
          false
        );
        if (isImgReady(anyHeroSeq.img)) {
          poseRef = anyHeroSeq.ref;
          pImg = anyHeroSeq.img;
          activeSequence = anyHeroSeq.sequence;
          poseFrameIdx = anyHeroSeq.index;
          frameMetaStateKey = (idleFrames && idleFrames.length)
            ? 'idle'
            : ((runFrames && runFrames.length) ? 'run' : ((jumpFrames && jumpFrames.length) ? 'jump' : 'fall'));
        } else if (
          lastValidHeroSprite &&
          isImgReady(lastValidHeroSprite.img) &&
          collectHeroAssetRefs().indexOf(lastValidHeroSprite.ref) !== -1 &&
          resolveImgSrc(lastValidHeroSprite.ref) === lastValidHeroSprite.src
        ) {
          poseRef = lastValidHeroSprite.ref;
          pImg = lastValidHeroSprite.img;
          activeSequence = lastValidHeroSprite.sequence;
          poseFrameIdx = lastValidHeroSprite.frameIdx || 0;
          frameMetaStateKey = lastValidHeroSprite.metaStateKey || '';
        }
      }

      if (isImgReady(pImg)) {
        state.heroAssetWaitSec = 0;
        lastValidHeroSprite = {
          ref: poseRef,
          src: resolveImgSrc(poseRef),
          img: pImg,
          sequence: activeSequence,
          frameIdx: poseFrameIdx,
          metaStateKey: frameMetaStateKey
        };
      }

      var heroScreenX = isPlat ? worldToScreenX(state.playerX) : PLAYER_X;
      var portalTrans = state.portalTransition && state.portalTransition.active ? state.portalTransition : null;
      var portalTransProg = portalTrans ? clampNum(portalTrans.timer / Math.max(0.1, portalTrans.duration), 0, 1) : 0;
      var blinkSkip = !portalTrans && !state.isDead && (state.hitAnimTimer || 0) <= 0 && state.invulnTimer > 0 && Math.floor(state.invulnTimer * 14) % 2 === 0;
      if (!blinkSkip) {
        ctx.save();
        var isSingleRunPose = animState === 'run' && !multiRunActive && charPoses.runA === charPoses.runB;
        var fallbackBob = (animState === 'run' && isSingleRunPose) ? Math.abs(Math.sin(animClock * 10)) * 4 : 0;
        var activeMotionKey = (animState === 'jump' || animState === 'fall' || animState === 'idle')
          ? animState
          : (animState === 'land' ? 'fall' : 'run');
        var activeMotionMeta = motionMeta[activeMotionKey] || (activeMotionKey === 'run' ? charCfg.runVideoMeta : null);
        var savedGlobalDy = activeMotionMeta
          ? ((Number(activeMotionMeta.globalVerticalOffset) || 0) + (Number(activeMotionMeta.appliedGlobalVerticalOffset) || 0))
          : 0;
        var metaLookupKey = frameMetaStateKey || animState;
        var perFrameArr = (spriteCfg.perStateFrameMeta && (spriteCfg.perStateFrameMeta[metaLookupKey] || spriteCfg.perStateFrameMeta[poseKey])) || null;
        var hasPerFrameMetaArr = Array.isArray(perFrameArr) && perFrameArr.length > 0;
        var resolvedPerFrameMeta = (hasPerFrameMetaArr && poseFrameIdx >= 0 && poseFrameIdx < perFrameArr.length && perFrameArr[poseFrameIdx])
          ? perFrameArr[poseFrameIdx]
          : null;
        var isMultiFrameMotion = metaLookupKey === 'run' || metaLookupKey === 'jump';
        var stateMeta = resolvedPerFrameMeta || ((hasPerFrameMetaArr && isMultiFrameMotion)
          ? null
          : ((spriteCfg.perStateMeta && (spriteCfg.perStateMeta[metaLookupKey] || spriteCfg.perStateMeta[animState] || spriteCfg.perStateMeta[poseKey])) || null));
        var rawHeroBaseY = (typeof charCfg.baselineOffset === 'number' && charCfg.baselineOffset !== 0)
          ? charCfg.baselineOffset
          : (spriteCfg.offsetY || 0);
        var heroUnitScale = isPlat ? (Math.max(20, state.tileSize || 45) / 96) : (pTargetH / 152);
        var playerFootY = state.playerY + rawHeroBaseY * heroUnitScale - fallbackBob;
        var tiltAngle = 0;
        if (!state.isGrounded && poseRef === charPoses.idle && animState !== 'attack' && animState !== 'hit' && animState !== 'death') {
          tiltAngle = animState === 'jump' ? -0.09 : 0.08;
        } else if (animState === 'hit' && !(charPoses.hit || charPoses.hurt || hitFramesRaw)) {
          tiltAngle = -0.14 * state.facing;
        } else if (animState === 'death' && !(charPoses.death || deathFrames)) {
          tiltAngle = -0.45 * state.facing;
        }
        var landSquashY = animState === 'land' ? 0.94 : 1;

        if (portalTrans) {
          var shrinkScale = Math.max(0.06, 1 - portalTransProg * 0.9);
          ctx.globalAlpha = clampNum(1 - portalTransProg * 1.12, 0, 1);
          ctx.translate(heroScreenX, playerFootY - pTargetH * 0.45);
          ctx.scale(shrinkScale, shrinkScale);
          ctx.translate(-heroScreenX, -(playerFootY - pTargetH * 0.45));
        } else if (animState === 'hit') {
          ctx.globalAlpha = 0.85;
        }

        if ((state.energyBoostTimer || 0) > 0) {
          var eGlowR = Math.max(36, pTargetH * 0.56) + Math.sin(state.runTimer * 12) * 4;
          var eGlow = ctx.createRadialGradient(heroScreenX, playerFootY - pTargetH * 0.48, 4, heroScreenX, playerFootY - pTargetH * 0.48, eGlowR);
          eGlow.addColorStop(0, 'rgba(250, 204, 21, 0.36)');
          eGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
          ctx.fillStyle = eGlow;
          ctx.beginPath();
          ctx.arc(heroScreenX, playerFootY - pTargetH * 0.48, eGlowR, 0, Math.PI * 2);
          ctx.fill();
        }

        if (state.facing === -1) {
          ctx.translate(heroScreenX, 0);
          ctx.scale(-1, 1);
          ctx.translate(-heroScreenX, 0);
        }

        if (isImgReady(pImg)) {
          var pBounds = activeSequence
            ? (getRunFramesUnifiedBounds(activeSequence, pImg.naturalWidth, pImg.naturalHeight) || getSpriteContentBounds(pImg))
            : getSpriteContentBounds(pImg);
          var totalOffsetX = (stateMeta && Number(stateMeta.offsetX)) || 0;
          var totalOffsetY = (stateMeta && Number(stateMeta.offsetY)) || 0;
          var stateScaleVal = (stateMeta && Number(stateMeta.scale)) || 1;
          var pRect = computeProportionalSpriteRect(
            pImg.naturalWidth,
            pImg.naturalHeight,
            pBounds,
            pMaxW,
            pTargetH,
            heroScreenX,
            playerFootY,
            {
              animState: animState,
              virtualSize: spriteCfg.virtualSize,
              rawOffsetX: (spriteCfg.offsetX || 0) * heroUnitScale,
              offsetX: totalOffsetX,
              offsetY: totalOffsetY,
              stateScale: stateScaleVal
            }
          );
          if (savedGlobalDy !== 0) {
            var globalScaleY = pRect.h / Math.max(1, pImg.naturalHeight || pRect.h);
            pRect.y += savedGlobalDy * globalScaleY;
          }
          if (landSquashY !== 1) {
            ctx.translate(heroScreenX, playerFootY);
            ctx.scale(1.04, landSquashY);
            ctx.translate(-heroScreenX, -playerFootY);
          }
          if (tiltAngle !== 0) {
            ctx.translate(heroScreenX, pRect.y + pRect.h * 0.55);
            ctx.rotate(tiltAngle);
            ctx.translate(-heroScreenX, -(pRect.y + pRect.h * 0.55));
          }
          if (state.facing === -1) {
            var mirroredSpriteScreenX = 2 * heroScreenX - (pRect.x + pRect.w);
            state.lastHeroSpriteRect = { x: (isPlat ? mirroredSpriteScreenX + state.scrollX : mirroredSpriteScreenX), y: pRect.y, w: pRect.w, h: pRect.h };
          } else {
            state.lastHeroSpriteRect = { x: (isPlat ? pRect.x + state.scrollX : pRect.x), y: pRect.y, w: pRect.w, h: pRect.h };
          }
          drawCrispSubImage(pImg, 0, 0, pImg.naturalWidth, pImg.naturalHeight, pRect.x, pRect.y, pRect.w, pRect.h);
        } else if (hasPendingHeroAsset() && (state.heroAssetWaitSec || 0) < 2.5) {
          // Configured hero sprite is still resolving/decoding: render only a soft ground shadow
          // instead of flashing a solid #20B5A7 rectangle on the opening frames.
          state.lastHeroSpriteRect = null;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
          ctx.beginPath();
          ctx.ellipse(heroScreenX, playerFootY - 4, 20 * charScale, 6 * charScale, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          var drawY = playerFootY - pTargetH;
          var pW = 92 * charScale;
          if (tiltAngle !== 0) {
            ctx.translate(heroScreenX, drawY + pTargetH * 0.55);
            ctx.rotate(tiltAngle);
            ctx.translate(-heroScreenX, -(drawY + pTargetH * 0.55));
          }
          state.lastHeroSpriteRect = { x: (isPlat ? heroScreenX - pW * 0.3 + state.scrollX : heroScreenX - pW * 0.3), y: drawY + 12, w: pW * 0.6, h: pTargetH - 12 };
          ctx.fillStyle = animState === 'hit' ? '#F97316' : animState === 'death' ? '#64748B' : '#20B5A7';
          ctx.fillRect(heroScreenX - pW * 0.3, drawY + 12, pW * 0.6, pTargetH - 12);
        }
        ctx.restore();
      }

      if (showHitboxes && allowPhysicsDiagnostics) {
        var dbgPlayerBox = getPlayerHitbox();
        var dbgPx = isPlat ? (dbgPlayerBox.x - state.scrollX) : dbgPlayerBox.x;
        ctx.strokeStyle = 'rgba(32, 181, 167, 0.95)';
        ctx.lineWidth = 2;
        ctx.strokeRect(dbgPx, dbgPlayerBox.y, dbgPlayerBox.w, dbgPlayerBox.h);

        var dbgFootBox = getPlayerFootSupportBox();
        var dbgFootPx = isPlat ? (dbgFootBox.x - state.scrollX) : dbgFootBox.x;
        ctx.save();
        if (state.lastHeroSpriteRect) {
          var dbgSpX = isPlat ? (state.lastHeroSpriteRect.x - state.scrollX) : state.lastHeroSpriteRect.x;
          ctx.strokeStyle = 'rgba(59, 130, 246, 0.85)';
          ctx.lineWidth = 1.5;
          if (typeof ctx.setLineDash === 'function') ctx.setLineDash([4, 3]);
          ctx.strokeRect(dbgSpX, state.lastHeroSpriteRect.y, state.lastHeroSpriteRect.w, state.lastHeroSpriteRect.h);
          if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
        }
        if (isPlat) {
          for (var dti = 0; dti < state.solidTiles.length; dti++) {
            var dTile = state.solidTiles[dti];
            if (!dTile || dTile.isSolidActive === false) continue;
            var dTx = dTile.x - state.scrollX;
            if (dTx < -dTile.w - 4 || dTx > W + 4) continue;
            if (!isSolidCellActive(dTile.col, dTile.row - 1)) {
              ctx.strokeStyle = 'rgba(34, 197, 94, 0.95)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(dTx, dTile.y);
              ctx.lineTo(dTx + dTile.w, dTile.y);
              ctx.stroke();
              ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
              ctx.fillRect(dTx + 2, dTile.y + 2, 30, 11);
              ctx.fillStyle = '#A7F3D0';
              ctx.font = '700 8px monospace';
              ctx.fillText(dTile.col + ',' + dTile.row, dTx + 4, dTile.y + 10);
            }
          }
          for (var dmi = 0; dmi < state.movingPlatforms.length; dmi++) {
            var dMp = state.movingPlatforms[dmi];
            var dMpX = dMp.x - state.scrollX;
            if (dMpX < -dMp.w - 4 || dMpX > W + 4) continue;
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.95)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(dMpX, dMp.y);
            ctx.lineTo(dMpX + dMp.w, dMp.y);
            ctx.stroke();
          }
        }
        ctx.fillStyle = 'rgba(236, 72, 153, 0.38)';
        ctx.fillRect(dbgFootPx, dbgFootBox.y, dbgFootBox.w, dbgFootBox.h);
        ctx.strokeStyle = 'rgba(236, 72, 153, 0.98)';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(dbgFootPx, dbgFootBox.y, dbgFootBox.w, dbgFootBox.h);
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(heroScreenX, state.playerY, 3, 0, Math.PI * 2);
        ctx.fill();

        // Compact dev-only physics telemetry panel
        var lossTxt = state.lastSupportLossEvent
          ? (state.lastSupportLossEvent.reason + ' @ ' + state.lastSupportLossEvent.x + ',' + state.lastSupportLossEvent.y)
          : 'none';
        var dbgLines = [
          'POS: ' + state.playerX.toFixed(1) + ', ' + state.playerY.toFixed(1) + ' | VEL: ' + state.playerVx.toFixed(0) + ', ' + state.playerVy.toFixed(0),
          'GND: ' + String(state.isGrounded) + ' | ANIM: ' + state.animState + ' | PLAT: ' + (state.standingPlatformId || '-'),
          'SPRITE(blue) HITBOX(teal) FOOT(pink) | LOSS: ' + lossTxt
        ];
        ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
        ctx.fillRect(10, H - 56, 470, 48);
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '600 10px monospace';
        for (var dl = 0; dl < dbgLines.length; dl++) {
          ctx.fillText(dbgLines[dl], 16, H - 41 + dl * 14);
        }
        ctx.restore();
      }

      // Top HUD inside canvas (minimal state badge in neutralTestMode, full HUD in real levels)
      if (isNeutralTest) {
        var stateLabel = animState === 'death'
          ? 'Поражение (Death)'
          : animState === 'hit'
            ? 'Урон (Hit)'
            : animState === 'attack'
              ? 'Атака (Attack)'
              : animState === 'run'
                ? 'Бег (Run)'
                : animState === 'jump'
                  ? 'Прыжок (Jump)'
                  : animState === 'fall'
                    ? 'Падение (Fall)'
                    : 'Поза покоя (Idle)';
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(16, 14, 260, 36);
        ctx.strokeStyle = 'rgba(32, 181, 167, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(16, 14, 260, 36);
        ctx.fillStyle = '#1F373F';
        ctx.font = '800 14px Onest, sans-serif';
        ctx.fillText('Состояние: ' + stateLabel, 28, 37);
        ctx.restore();
        return;
      }

      // Skip legacy canvas HUD boxes when external themed DOM/SVG HUD is active
      if (options.useExternalThemedHud || projectConfig.uiConfig) {
        if (state.portalTransition && state.portalTransition.active) {
          var fProgOnly = clampNum(state.portalTransition.timer / Math.max(0.1, state.portalTransition.duration), 0, 1);
          if (fProgOnly > 0.5) {
            ctx.save();
            ctx.fillStyle = 'rgba(254, 249, 195, ' + clampNum((fProgOnly - 0.5) * 1.15, 0, 0.6) + ')';
            ctx.fillRect(0, 0, W, H);
            ctx.restore();
          }
        }
        return;
      }

      var pgHud = getLevelPrimaryGoal(lvl, getRules());
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(16, 14, 240, 40);
      ctx.fillStyle = '#263D45';
      ctx.font = '800 16px Onest, sans-serif';
      ctx.fillText('Очки: ' + state.score + '  |  Жизни: ' + state.lives, 28, 40);

      if (pgHud.type === 'collect_n' || pgHud.type === 'collect_and_portal') {
        var reqCount = Math.max(1, Number(pgHud.targetCount) || 5);
        var doneGoal = state.collectedCount >= reqCount;
        ctx.fillStyle = doneGoal ? 'rgba(32, 181, 167, 0.92)' : 'rgba(255,255,255,0.9)';
        ctx.fillRect(16, 60, 240, 28);
        ctx.fillStyle = doneGoal ? '#FFFFFF' : '#263D45';
        ctx.font = '700 12px Onest, sans-serif';
        var goalHudText = 'Цель: ' + state.collectedCount + ' / ' + reqCount + (pgHud.type === 'collect_and_portal' ? (doneGoal ? ' → иди в портал!' : ' + портал') : ' предметов');
        ctx.fillText(goalHudText, 24, 78);
      } else if (pgHud.type === 'defeat_boss') {
        ctx.fillStyle = 'rgba(127, 29, 29, 0.92)';
        ctx.fillRect(16, 60, 240, 28);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '700 12px Onest, sans-serif';
        ctx.fillText('Цель: Победить босса уровня!', 24, 78);
      } else {
        var simpleGoalLabel = pgHud.label || (pgHud.type === 'timed' ? 'Успеть до финиша' : 'Добраться до финиша');
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fillRect(16, 60, 256, 28);
        ctx.fillStyle = '#263D45';
        ctx.font = '700 12px Onest, sans-serif';
        ctx.fillText('Цель: ' + simpleGoalLabel.slice(0, 32), 24, 78);
      }

      // Boss HP Bar anchored at bottom-center so upper sky stays clear for jumping
      var hudBoss = null;
      for (var hbIdx = 0; hbIdx < state.enemies.length; hbIdx++) {
        if (!state.enemies[hbIdx].dead && !state.enemies[hbIdx].dying && state.enemies[hbIdx].tier === 'boss') {
          hudBoss = state.enemies[hbIdx];
          break;
        }
      }
      if (hudBoss) {
        var bossBarW = 300;
        var bossBarX = (W - bossBarW) * 0.5;
        var bossBarY = H - 46;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
        ctx.fillRect(bossBarX, bossBarY, bossBarW, 32);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '800 11px Onest, sans-serif';
        ctx.fillText('БОСС: ' + (hudBoss.name || 'Босс') + ' (' + hudBoss.hp + '/' + hudBoss.maxHp + ')', bossBarX + 10, bossBarY + 13);
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.fillRect(bossBarX + 10, bossBarY + 19, bossBarW - 20, 7);
        ctx.fillStyle = hudBoss.hp <= Math.ceil(hudBoss.maxHp * 0.5) ? '#F97316' : '#EF4444';
        ctx.fillRect(bossBarX + 10, bossBarY + 19, (bossBarW - 20) * clampNum(hudBoss.hp / Math.max(1, hudBoss.maxHp), 0, 1), 7);
      }

      if (state.portalHintTimer > 0) {
        ctx.fillStyle = 'rgba(243, 197, 74, 0.95)';
        ctx.fillRect(W / 2 - 205, 62, 410, 34);
        ctx.fillStyle = '#263D45';
        ctx.font = '800 13px Onest, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(state.portalHintText || 'Собери нужные предметы для портала!', W / 2, 84);
        ctx.textAlign = 'left';
      } else if (state.missionToastTimer > 0 && state.missionToastText) {
        ctx.save();
        ctx.globalAlpha = clampNum(Math.min(1, state.missionToastTimer * 1.8), 0, 1);
        ctx.fillStyle = 'rgba(17, 110, 103, 0.94)';
        ctx.fillRect(W / 2 - 210, 62, 420, 34);
        ctx.strokeStyle = '#5EEAD4';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(W / 2 - 210, 62, 420, 34);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 13px Onest, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(state.missionToastText, W / 2, 84);
        ctx.restore();
      }

      if (state.checkpointToastTimer > 0 && state.checkpointToastText) {
        ctx.save();
        ctx.globalAlpha = clampNum(Math.min(1, state.checkpointToastTimer * 1.8), 0, 1);
        ctx.fillStyle = 'rgba(17, 110, 103, 0.94)';
        ctx.fillRect(W / 2 - 150, 98, 300, 32);
        ctx.strokeStyle = '#5EEAD4';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(W / 2 - 150, 98, 300, 32);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 13px Onest, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✓ ' + state.checkpointToastText, W / 2, 119);
        ctx.restore();
      }

      if (state.timeRemaining !== null) {
        var secs = Math.ceil(state.timeRemaining);
        ctx.fillStyle = secs <= 10 ? 'rgba(242, 92, 84, 0.94)' : 'rgba(255,255,255,0.92)';
        ctx.fillRect(W / 2 - 58, 14, 116, 40);
        ctx.fillStyle = secs <= 10 ? '#FFFFFF' : '#263D45';
        ctx.textAlign = 'center';
        ctx.font = '800 16px Onest, sans-serif';
        ctx.fillText('Время: ' + secs + 'с', W / 2, 40);
        ctx.textAlign = 'left';
      }

      // Level progress bar
      var pct = isPlat
        ? Math.min(1, state.playerX / Math.max(1, state.levelLength))
        : Math.min(1, state.scrollX / Math.max(1, state.levelLength));
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(W - 250, 18, 232, 30);
      ctx.fillStyle = '#20B5A7';
      ctx.fillRect(W - 246, 22, Math.round(224 * pct), 22);
      ctx.fillStyle = '#263D45';
      ctx.font = '700 12px Onest, sans-serif';
      ctx.fillText(lvl.name + ' (' + (state.levelIndex + 1) + '/' + projectConfig.levels.length + ')', W - 240, 38);

      // Final portal transition flash right before Victory screen
      if (state.portalTransition && state.portalTransition.active) {
        var fProg = clampNum(state.portalTransition.timer / Math.max(0.1, state.portalTransition.duration), 0, 1);
        if (fProg > 0.5) {
          ctx.fillStyle = 'rgba(254, 249, 195, ' + clampNum((fProg - 0.5) * 1.15, 0, 0.6) + ')';
          ctx.fillRect(0, 0, W, H);
        }
      }
      ctx.restore();
    }

    function drawPrototypeGrid(scrollX) {
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(0, 0, W, H);
      var step = 45;
      var ox = -((scrollX || 0) % step);
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var gx = ox; gx < W; gx += step) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
      }
      for (var gy = 0; gy < H; gy += step) {
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
      }
      ctx.stroke();
    }

    function drawPrototypeStartMenu() {
      ctx.save();
      drawPrototypeGrid(0);
      var sc = projectConfig.startScreen || {};
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.fillRect(W / 2 - 260, H / 2 - 125, 520, 250);
      ctx.strokeRect(W / 2 - 260, H / 2 - 125, 520, 250);

      ctx.fillStyle = '#475569';
      ctx.font = '700 13px Onest, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('РЕЖИМ БЕЗ ДИЗАЙНА · ПРОСТЫЕ ЦВЕТНЫЕ БЛОКИ', W / 2, H / 2 - 80);

      ctx.fillStyle = '#0F172A';
      ctx.font = '800 32px Onest, sans-serif';
      ctx.fillText(String(sc.title || 'Моя игра').slice(0, 32), W / 2, H / 2 - 26);

      // Neutral hero block preview
      ctx.fillStyle = '#14B8A6';
      ctx.strokeStyle = '#0F766E';
      ctx.lineWidth = 2;
      ctx.fillRect(W / 2 - 22, H / 2 + 2, 44, 54);
      ctx.strokeRect(W / 2 - 22, H / 2 + 2, 44, 54);

      ctx.fillStyle = '#64748B';
      ctx.font = '600 13px Onest, sans-serif';
      ctx.fillText('Нет картинок, фона, музыки и эффектов — только механика', W / 2, H / 2 + 88);
      ctx.restore();
    }

    function drawPrototypeGameplay() {
      var lvl = currentLevel();
      var isPlat = isPlatformerLevel(lvl);
      ctx.save();
      drawPrototypeGrid(isPlat ? state.scrollX : 0);

      if (isPlat) {
        // Solid terrain & platforms
        for (var pti = 0; pti < state.solidTiles.length; pti++) {
          var pst = state.solidTiles[pti];
          var ptx = pst.x - state.scrollX;
          if (ptx < -pst.w - 10 || ptx > W + 10) continue;
          if (pst.isSolidActive === false) {
            ctx.save();
            ctx.strokeStyle = '#94A3B8';
            ctx.lineWidth = 1.5;
            if (typeof ctx.setLineDash === 'function') ctx.setLineDash([4, 4]);
            ctx.strokeRect(ptx + 1, pst.y + 1, pst.w - 2, pst.h - 2);
            ctx.restore();
            continue;
          }
          ctx.fillStyle = pst.platformType === 'fragile' ? '#94A3B8' : '#78716C';
          ctx.strokeStyle = '#57534E';
          ctx.lineWidth = 1.5;
          ctx.fillRect(ptx, pst.y, pst.w, pst.h);
          ctx.strokeRect(ptx, pst.y, pst.w, pst.h);
        }

        // Moving platforms
        if (state.movingPlatforms) {
          for (var pmi = 0; pmi < state.movingPlatforms.length; pmi++) {
            var pmp = state.movingPlatforms[pmi];
            var pmx = pmp.x - state.scrollX;
            if (pmx < -pmp.w - 10 || pmx > W + 10) continue;
            ctx.fillStyle = '#475569';
            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 1.5;
            ctx.fillRect(pmx, pmp.y, pmp.w, pmp.h);
            ctx.strokeRect(pmx, pmp.y, pmp.w, pmp.h);
          }
        }

        // Springs
        for (var pspi = 0; pspi < state.springs.length; pspi++) {
          var psp = state.springs[pspi];
          var pspx = psp.x - state.scrollX;
          if (pspx < -60 || pspx > W + 60) continue;
          ctx.fillStyle = '#10B981';
          ctx.strokeStyle = '#047857';
          ctx.lineWidth = 1.5;
          ctx.fillRect(pspx, psp.y + psp.h * 0.55, psp.w, psp.h * 0.45);
          ctx.strokeRect(pspx, psp.y + psp.h * 0.55, psp.w, psp.h * 0.45);
        }

        // Checkpoints
        for (var pcpi = 0; pcpi < state.checkpoints.length; pcpi++) {
          var pcp = state.checkpoints[pcpi];
          var pcpx = pcp.x - state.scrollX;
          if (pcpx < -60 || pcpx > W + 60) continue;
          ctx.fillStyle = '#475569';
          ctx.fillRect(pcpx + pcp.w * 0.45, pcp.y + 4, 4, pcp.h - 4);
          ctx.fillStyle = pcp.activated ? '#14B8A6' : '#94A3B8';
          ctx.fillRect(pcpx + pcp.w * 0.45 + 4, pcp.y + 6, 18, 12);
        }

        // Finish portal
        if (state.portalBox) {
          var pfpx = state.portalBox.drawX - state.scrollX;
          var pw = Math.max(42, state.portalBox.w || 46);
          var ph = Math.max(76, state.portalBox.h || 84);
          var pfy = state.portalBox.footY - ph;
          ctx.fillStyle = '#8B5CF6';
          ctx.strokeStyle = '#6D28D9';
          ctx.lineWidth = 2;
          ctx.fillRect(pfpx, pfy, pw, ph);
          ctx.strokeRect(pfpx, pfy, pw, ph);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 10px Onest, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('ФИНИШ', pfpx + pw / 2, pfy + ph / 2 + 3);
        }
      } else {
        // Runner flat ground plane
        ctx.fillStyle = '#78716C';
        ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
        ctx.strokeStyle = '#57534E';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, GROUND_Y);
        ctx.lineTo(W, GROUND_Y);
        ctx.stroke();

        // Runner finish portal
        var pFinX = PLAYER_X + (state.levelLength - state.scrollX);
        if (pFinX < W + 120) {
          ctx.fillStyle = '#8B5CF6';
          ctx.strokeStyle = '#6D28D9';
          ctx.lineWidth = 2;
          ctx.fillRect(pFinX, GROUND_Y - 120, 56, 120);
          ctx.strokeRect(pFinX, GROUND_Y - 120, 56, 120);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '700 10px Onest, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('ФИНИШ', pFinX + 28, GROUND_Y - 56);
        }
      }

      // Collectibles (yellow diamonds/circles)
      for (var piCol = 0; piCol < state.items.length; piCol++) {
        var pit = state.items[piCol];
        if (pit.collected) continue;
        var pisx = worldToScreenX(pit.x);
        if (pisx < -60 || pisx > W + 60) continue;
        var pcx = pisx + pit.w * 0.5;
        var pcy = pit.y + pit.h * 0.5;
        var pr = Math.max(8, Math.min(pit.w, pit.h) * 0.34);
        ctx.fillStyle = '#FACC15';
        ctx.strokeStyle = '#CA8A04';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pcx, pcy - pr);
        ctx.lineTo(pcx + pr, pcy);
        ctx.lineTo(pcx, pcy + pr);
        ctx.lineTo(pcx - pr, pcy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Obstacles / hazards (orange-red triangles / blocks)
      for (var pjObs = 0; pjObs < state.obstacles.length; pjObs++) {
        var pob = state.obstacles[pjObs];
        if (pob.hazardType === 'bomb' && pob.bombState === 'exploded') continue;
        var pox = worldToScreenX(pob.x);
        if (pox < -80 || pox > W + 80) continue;
        ctx.fillStyle = '#F97316';
        ctx.strokeStyle = '#C2410C';
        ctx.lineWidth = 2;
        if (pob.hazardType === 'bomb') {
          ctx.beginPath();
          ctx.arc(pox + pob.w * 0.5, pob.y + pob.h * 0.5, Math.min(pob.w, pob.h) * 0.42, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(pox + pob.w * 0.5, pob.y + 4);
          ctx.lineTo(pox + pob.w - 3, pob.y + pob.h);
          ctx.lineTo(pox + 3, pob.y + pob.h);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Enemies (solid red blocks)
      for (var pkEn = 0; pkEn < state.enemies.length; pkEn++) {
        var pen = state.enemies[pkEn];
        if (pen.dead || pen.dying) continue;
        var pex = worldToScreenX(pen.x);
        if (pex < -140 || pex > W + 140) continue;
        ctx.fillStyle = pen.tier === 'boss' ? '#DC2626' : '#EF4444';
        ctx.strokeStyle = '#991B1B';
        ctx.lineWidth = 2;
        ctx.fillRect(pex, pen.y, pen.w, pen.h);
        ctx.strokeRect(pex, pen.y, pen.w, pen.h);
        if (pen.tier === 'boss' && pen.maxHp > 0) {
          var bhpRatio = clampNum(pen.hp / pen.maxHp, 0, 1);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(pex, pen.y - 12, pen.w, 6);
          ctx.fillStyle = '#DC2626';
          ctx.fillRect(pex, pen.y - 12, pen.w * bhpRatio, 6);
        }
      }

      // Hero projectiles
      if (state.heroProjectiles) {
        for (var php = 0; php < state.heroProjectiles.length; php++) {
          var phpr = state.heroProjectiles[php];
          var phpx = worldToScreenX(phpr.x);
          ctx.fillStyle = '#0EA5E9';
          ctx.strokeStyle = '#0369A1';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(phpx, phpr.y, Math.max(5, phpr.r || 6), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Enemy projectiles
      for (var pep = 0; pep < state.projectiles.length; pep++) {
        var pepr = state.projectiles[pep];
        var pepx = worldToScreenX(pepr.x);
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.arc(pepx, pepr.y, Math.max(5, pepr.r || 6), 0, Math.PI * 2);
        ctx.fill();
      }

      // Player hitbox block (teal)
      var phb = getPlayerHitbox();
      var phbScreenX = isPlat ? (phb.x - state.scrollX) : phb.x;
      ctx.fillStyle = (state.hitAnimTimer || 0) > 0 ? '#FCA5A5' : '#14B8A6';
      ctx.strokeStyle = '#0F766E';
      ctx.lineWidth = 2;
      ctx.fillRect(phbScreenX, phb.y, phb.w, phb.h);
      ctx.strokeRect(phbScreenX, phb.y, phb.w, phb.h);
      // Facing notch
      var dirFace = state.facing === -1 ? -1 : 1;
      ctx.fillStyle = '#0F766E';
      ctx.fillRect(
        dirFace > 0 ? phbScreenX + phb.w - 10 : phbScreenX + 4,
        phb.y + 10,
        6,
        6
      );

      // Attack reach block when attacking
      if ((state.attackAnimTimer || 0) > 0) {
        ctx.fillStyle = 'rgba(14, 165, 233, 0.55)';
        ctx.strokeStyle = '#0369A1';
        ctx.lineWidth = 1.5;
        var atkX = dirFace > 0 ? phbScreenX + phb.w : phbScreenX - 38;
        ctx.fillRect(atkX, phb.y + 8, 38, phb.h - 16);
        ctx.strokeRect(atkX, phb.y + 8, 38, phb.h - 16);
      }

      // Minimal neutral HUD banner
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.5;
      ctx.fillRect(W / 2 - 140, 12, 280, 26);
      ctx.strokeRect(W / 2 - 140, 12, 280, 26);
      ctx.fillStyle = '#334155';
      ctx.font = '700 11px Onest, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('БЕЗ ДИЗАЙНА · ТОЛЬКО МЕХАНИКА', W / 2, 29);

      // Simple top-left stats
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(14, 12, 168, 28);
      ctx.strokeRect(14, 12, 168, 28);
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 12px Onest, sans-serif';
      ctx.fillText('Жизни: ' + state.lives + '  ·  Счёт: ' + state.score, 22, 30);

      // Simple progress bar
      var pPct = isPlat
        ? Math.min(1, state.playerX / Math.max(1, state.levelLength))
        : Math.min(1, state.scrollX / Math.max(1, state.levelLength));
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fillRect(W - 194, 12, 180, 26);
      ctx.strokeRect(W - 194, 12, 180, 26);
      ctx.fillStyle = '#64748B';
      ctx.fillRect(W - 190, 16, Math.round(172 * pPct), 18);
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 11px Onest, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Уровень ' + (state.levelIndex + 1) + '/' + projectConfig.levels.length, W - 104, 29);

      ctx.restore();
    }

    function render(now) {
      if (destroyed) return;
      var rawDt = (now - lastTime) / 1000;
      lastTime = now;
      var dt = Math.min(rawDt, 0.05);
      if (state.mode === 'gameOver' && (state.deathAnimTimer || 0) > 0) {
        state.deathAnimTimer = Math.max(0, state.deathAnimTimer - dt);
        state.deathAnimClock = (state.deathAnimClock || 0) + dt;
      }
      update(dt);

      syncCanvasBackingResolution();
      ctx.clearRect(0, 0, W, H);
      if (prototypeMode) {
        if (state.mode === 'menu') drawPrototypeStartMenu();
        else drawPrototypeGameplay();
      } else {
        if (state.mode === 'menu') drawStartMenu();
        else drawGameplay();
      }

      rafId = requestAnimationFrame(render);
    }

    prewarmHeroAssets();
    notifyState();
    notifyAssetStatus();
    if (startMode === 'playing') {
      startGameplayMusic();
    } else if (autoStartMenuAudio) {
      tryStartMenuAudio();
    }
    rafId = requestAnimationFrame(render);

    return {
      startGame: startGame,
      restartCurrentLevel: restartCurrentLevel,
      returnToMenu: returnToMenu,
      nextLevel: nextLevel,
      jump: triggerJump,
      attack: triggerAttack,
      setControl: setControl,
      respawnAtCheckpoint: respawnAtCheckpoint,
      togglePause: togglePause,
      pauseGame: pauseGame,
      unlockAudio: unlockAudio,
      setMusicDucked: function(val) {
        if (audio.setMusicDucked) audio.setMusicDucked(val);
      },
      setShowHitboxes: function(val) {
        showHitboxes = allowPhysicsDiagnostics ? Boolean(val) : false;
      },
      setBgDisplayConfig: function(nextBgCfg) {
        if (destroyed || !nextBgCfg) return;
        bgDisplayConfig = nextBgCfg;
      },
      setPrototypeMode: function(val) {
        if (destroyed) return;
        var next = Boolean(val);
        if (prototypeMode === next) return;
        prototypeMode = next;
        if (prototypeMode) {
          clearExternalBgCanvas();
          state.particles = [];
          if (audio.setMuted) audio.setMuted(true);
        } else {
          if (audio.setMuted) audio.setMuted(false);
          if (state.mode === 'playing') {
            startGameplayMusic();
          } else {
            startNonLevelMusic(false);
          }
        }
      },
      getPhysicsDiagnostics: function() {
        return {
          active: Boolean(allowPhysicsDiagnostics && showHitboxes),
          standingPlatformId: state.standingPlatformId || '',
          isGrounded: Boolean(state.isGrounded),
          playerX: state.playerX,
          playerY: state.playerY,
          playerVx: state.playerVx,
          playerVy: state.playerVy,
          animState: state.animState,
          hitbox: getPlayerHitbox(),
          footSupportBox: getPlayerFootSupportBox(),
          spriteRect: state.lastHeroSpriteRect,
          lastSupportLossEvent: state.lastSupportLossEvent,
          lastFallFramesSnapshot: state.lastFallFramesSnapshot,
          recentFrames: state.physicsDebugLog ? state.physicsDebugLog.slice(-30) : []
        };
      },
      updateConfig: function(nextCfg, nextAssetUrls, nextCustomAudio) {
        if (destroyed) return;
        var prevLevelCount = projectConfig.levels.length;
        projectConfig = nextCfg;
        if (nextAssetUrls) {
          assetUrls = nextAssetUrls;
        }
        // Invalidate cached entries whose resolved src changed or failed before blob/preset URL arrived
        var keys = Object.keys(imageCache);
        for (var ki = 0; ki < keys.length; ki++) {
          var key = keys[ki];
          var cached = imageCache[key];
          var nextSrc = resolveImgSrc(key);
          if (!cached || cached.src !== nextSrc || cached.status === 'error') {
            delete imageCache[key];
          }
        }
        state.heroAssetWaitSec = 0;
        prewarmHeroAssets();
        audio.setConfig(nextCfg.audio, nextCustomAudio);
        if (!prototypeMode && projectConfig.audio && projectConfig.audio.enabled) {
          if (state.mode === 'playing') {
            var desiredGameMusic = resolveGameplayMusicId();
            if (!audio.getActiveMusicId || audio.getActiveMusicId() !== desiredGameMusic) {
              audio.startMusic(desiredGameMusic);
            }
          } else if (audioSessionUnlocked) {
            var desiredMenuMusic = resolveMenuMusicId();
            if (!audio.getActiveMusicId || audio.getActiveMusicId() !== desiredMenuMusic) {
              audio.startMusic(desiredMenuMusic);
            }
          }
        }
        if (state.levelIndex >= projectConfig.levels.length) {
          state.levelIndex = Math.max(0, projectConfig.levels.length - 1);
        }
        if (state.mode !== 'playing' || prevLevelCount !== projectConfig.levels.length) {
          buildLevelEntities(currentLevel());
        } else {
          var liveLvl = currentLevel();
          var liveTm = liveLvl && liveLvl.tilemap;
          var liveObjSet = projectConfig.objectSettings || {};
          if (liveTm) {
            var liveTs = liveTm.tileSize || state.tileSize || 45;
            var liveCols = liveTm.cols || 40;
            var liveRows = liveTm.rows || 12;
            var nextDecor = [];
            if (Array.isArray(liveTm.cells)) {
              for (var lci = 0; lci < liveTm.cells.length; lci++) {
                var lc = liveTm.cells[lci];
                if (!lc || !lc.ref || lc.kind !== 'decor') continue;
                var lCol = Math.floor(Number(lc.col));
                var lRow = Math.floor(Number(lc.row));
                if (lCol < 0 || lCol >= liveCols || lRow < 0 || lRow >= liveRows) continue;
                var lSet = liveObjSet[lc.ref] || {};
                nextDecor.push({
                  col: lCol,
                  row: lRow,
                  x: lCol * liveTs,
                  y: lRow * liveTs,
                  w: liveTs,
                  h: liveTs,
                  ref: lc.ref,
                  decorPlacement: lc.decorPlacement || lSet.decorPlacement || inferRuntimeDecorPlacement(lc.ref)
                });
              }
            }
            if (Array.isArray(liveTm.decorCells)) {
              for (var ldci = 0; ldci < liveTm.decorCells.length; ldci++) {
                var ldc = liveTm.decorCells[ldci];
                if (!ldc || !ldc.ref) continue;
                var ldCol = Math.floor(Number(ldc.col));
                var ldRow = Math.floor(Number(ldc.row));
                if (ldCol < 0 || ldCol >= liveCols || ldRow < 0 || ldRow >= liveRows) continue;
                var ldSet = liveObjSet[ldc.ref] || {};
                nextDecor.push({
                  col: ldCol,
                  row: ldRow,
                  x: ldCol * liveTs,
                  y: ldRow * liveTs,
                  w: liveTs,
                  h: liveTs,
                  ref: ldc.ref,
                  decorPlacement: ldc.decorPlacement || ldSet.decorPlacement || inferRuntimeDecorPlacement(ldc.ref)
                });
              }
            }
            state.decorTiles = nextDecor;
          }
        }
        notifyState();
        notifyAssetStatus();
      },
      reloadAssets: function() {
        if (destroyed) return;
        imageCache = {};
        lastValidHeroSprite = null;
        state.heroAssetWaitSec = 0;
        lastAssetStatusJson = '';
        prewarmHeroAssets();
        notifyAssetStatus();
      },
      getAssetStatus: function() {
        return computeAssetStatus();
      },
      selectLevelPreview: function(idx) {
        if (destroyed) return;
        state.levelIndex = Math.max(0, Math.min(idx, projectConfig.levels.length - 1));
        buildLevelEntities(currentLevel());
        notifyState();
      },
      getState: function() { return state; },
      destroy: function() {
        destroyed = true;
        clearExternalBgCanvas();
        if (rafId !== null) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (audio.dispose) audio.dispose();
        else {
          audio.stopMusic();
          audio.stopAtmosphere();
        }
        global.removeEventListener('keydown', handleKeyDown);
        global.removeEventListener('keyup', handleKeyUp);
        global.removeEventListener('blur', handleBlur);
        if (canvas && canvas.removeEventListener) {
          canvas.removeEventListener('pointerdown', handleCanvasPointerDown);
        }
      }
    };
  }

  global.RenderiaRunnerEngine = {
    createRunnerEngine: createRunnerEngine
  };
})(typeof window !== 'undefined' ? window : globalThis);
`;
