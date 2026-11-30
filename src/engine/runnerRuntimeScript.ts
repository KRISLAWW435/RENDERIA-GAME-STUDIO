export const STANDALONE_RUNNER_JS = `
(function(global) {
  function createAudioController(audioConfig, customAudioData) {
    var ctx = null;
    var bgmTimer = null;
    var bgmStep = 0;
    var activeMusicId = null;
    var customEl = null;

    var MUSIC_MAP = {
      adventure: { bpm: 124, notes: [523.25, 659.25, 783.99, 659.25, 587.33, 698.46, 880, 783.99] },
      mystery: { bpm: 102, notes: [440, 523.25, 659.25, 523.25, 493.88, 587.33, 783.99, 659.25] },
      space: { bpm: 132, notes: [392, 587.33, 659.25, 783.99, 440, 659.25, 783.99, 987.77] },
      calm: { bpm: 92, notes: [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 392] }
    };

    function ensureCtx() {
      if (!audioConfig || !audioConfig.enabled) return null;
      if (!ctx) {
        var Ctor = global.AudioContext || global.webkitAudioContext;
        if (!Ctor) return null;
        ctx = new Ctor();
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(function(){});
      }
      return ctx;
    }

    function playTone(freq, dur, delay, vol, type, endFreq) {
      var c = ensureCtx();
      if (!c) return;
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
    }

    function playSfx(eventName) {
      if (!audioConfig || !audioConfig.enabled) return;
      var sv = typeof audioConfig.sfxVolume === 'number' ? audioConfig.sfxVolume : 0.7;
      if (sv <= 0.01) return;
      var preset = (audioConfig.sfxPresets && audioConfig.sfxPresets[eventName]) || '';
      if (preset && customAudioData && customAudioData[preset]) {
        try {
          var a = new Audio(customAudioData[preset]);
          a.volume = sv;
          a.play().catch(function(){});
          return;
        } catch(e) {}
      }
      var v = 0.16 * sv;
      if (eventName === 'ui_click') playTone(preset === 'click-wood' ? 340 : 580, 0.06, 0, v * 0.8, 'triangle', preset === 'click-wood' ? 220 : 740);
      else if (eventName === 'game_start') { playTone(440, 0.1, 0, v); playTone(554, 0.1, 0.07, v); playTone(659, 0.18, 0.14, v); }
      else if (eventName === 'jump') playTone(preset === 'jump-retro' ? 260 : preset === 'jump-air' ? 380 : 300, 0.16, 0, v, preset === 'jump-retro' ? 'square' : 'triangle', preset === 'jump-air' ? 820 : 660);
      else if (eventName === 'collect') {
        if (preset === 'collect-crystal') { playTone(880, 0.09, 0, v, 'sine'); playTone(1318, 0.14, 0.06, v, 'sine'); }
        else if (preset === 'collect-berry') { playTone(520, 0.08, 0, v, 'triangle', 780); }
        else { playTone(740, 0.07, 0, v, 'triangle'); playTone(1046, 0.14, 0.06, v, 'triangle'); }
      }
      else if (eventName === 'obstacle_hit' || eventName === 'life_lost') playTone(190, 0.18, 0, v * 1.1, 'sawtooth', 95);
      else if (eventName === 'level_complete') { playTone(523, 0.11, 0, v); playTone(659, 0.11, 0.09, v); playTone(784, 0.22, 0.18, v); }
      else if (eventName === 'victory') { playTone(523, 0.11, 0, v); playTone(659, 0.11, 0.09, v); playTone(784, 0.11, 0.18, v); playTone(1046, 0.3, 0.27, v * 1.1, 'sine'); }
      else if (eventName === 'game_over') { playTone(392, 0.16, 0, v, 'sine'); playTone(330, 0.16, 0.14, v, 'sine'); playTone(261, 0.28, 0.28, v, 'sine'); }
    }

    function stopMusic() {
      if (bgmTimer !== null) { clearInterval(bgmTimer); bgmTimer = null; }
      if (customEl) { customEl.pause(); customEl.currentTime = 0; customEl = null; }
      activeMusicId = null;
    }

    function startMusic(musicId) {
      if (!audioConfig || !audioConfig.enabled) return;
      if (activeMusicId === musicId && (bgmTimer !== null || customEl)) return;
      stopMusic();
      activeMusicId = musicId;
      if (musicId && customAudioData && customAudioData[musicId]) {
        customEl = new Audio(customAudioData[musicId]);
        customEl.loop = true;
        customEl.volume = Math.max(0, Math.min(1, audioConfig.musicVolume || 0.45));
        customEl.play().catch(function(){});
        return;
      }
      var preset = MUSIC_MAP[musicId] || MUSIC_MAP.adventure;
      var stepMs = Math.round((60 / preset.bpm) * 500);
      bgmStep = 0;
      function tick() {
        if (!audioConfig.enabled || activeMusicId !== musicId) return;
        var mv = typeof audioConfig.musicVolume === 'number' ? audioConfig.musicVolume : 0.45;
        if (mv > 0.01) {
          var n = preset.notes[bgmStep % preset.notes.length];
          playTone(n, (stepMs / 1000) * 0.85, 0, 0.055 * mv, 'sine');
          if (bgmStep % 2 === 0) playTone(n * 0.5, (stepMs / 1000) * 1.4, 0, 0.038 * mv, 'triangle');
        }
        bgmStep += 1;
      }
      tick();
      bgmTimer = setInterval(tick, stepMs);
    }

    return {
      playSfx: playSfx,
      startMusic: startMusic,
      stopMusic: stopMusic,
      setConfig: function(nextCfg, nextCustom) {
        audioConfig = nextCfg;
        if (nextCustom) customAudioData = nextCustom;
        if (!audioConfig.enabled) stopMusic();
        else if (customEl) customEl.volume = Math.max(0, Math.min(1, audioConfig.musicVolume || 0.45));
      }
    };
  }

  function createRunnerEngine(options) {
    var canvas = options.canvas;
    var ctx = canvas.getContext('2d');
    var projectConfig = options.config;
    var assetUrls = options.assetUrls || {};
    var onStateChange = options.onStateChange || function(){};
    var showHitboxes = Boolean(options.showHitboxes);
    var startMode = options.initialState || 'menu';
    var initialLevelIndex = options.initialLevelIndex || 0;

    var W = 960;
    var H = 540;
    var GROUND_Y = 442;
    var PLAYER_X = 190;

    var imageCache = {};
    function getImg(ref) {
      if (!ref) return null;
      if (imageCache[ref]) return imageCache[ref];
      var src = assetUrls[ref] || ref;
      if (!src || (!src.startsWith('data:') && !src.startsWith('blob:') && !src.startsWith('/') && !src.startsWith('http'))) return null;
      var img = new Image();
      img.src = src;
      imageCache[ref] = img;
      return img;
    }

    var audio = createAudioController(projectConfig.audio, options.customAudioData || {});

    var state = {
      mode: startMode,
      levelIndex: Math.min(initialLevelIndex, Math.max(0, projectConfig.levels.length - 1)),
      score: 0,
      lives: projectConfig.lives || 3,
      maxLives: projectConfig.lives || 3,
      scrollX: 0,
      bgOffset: 0,
      playerY: GROUND_Y,
      playerVy: 0,
      isGrounded: true,
      runTimer: 0,
      invulnTimer: 0,
      collectFlash: 0,
      items: [],
      obstacles: [],
      enemies: [],
      levelLength: 3600,
      jumpHeld: false,
      collectedCount: 0,
      damageTaken: 0,
      bonusPoints: 0,
      earnedStar: false,
      timeRemaining: null,
      timeElapsed: 0,
      timeUp: false,
      levelCompleteReason: ''
    };

    var SPEED_MAP = { calm: 265, normal: 340, fast: 425 };
    var JUMP_MAP = { low: -610, standard: -710, high: -810 };
    var GRAVITY = 1850;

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

    function inferCollectibleEffect(ref, lvlEffect) {
      if (ref && ref.indexOf('heart') !== -1) return 'life';
      if (ref && (ref.indexOf('chest') !== -1 || ref.indexOf('crystal') !== -1 || ref.indexOf('star') !== -1 || ref.indexOf('relic') !== -1)) {
        return lvlEffect === 'life' ? 'life' : 'bonus';
      }
      return lvlEffect || 'points';
    }

    function inferHazardEffect(ref, lvlEffect) {
      if (ref && ref.indexOf('trap') !== -1) return lvlEffect || 'lose_points';
      return lvlEffect || 'lose_life';
    }

    function buildLevelEntities(lvl) {
      var speed = SPEED_MAP[lvl.speedPreset] || 340;
      var duration = lvl.durationSeconds || 26;
      var totalDist = Math.round(speed * duration);
      state.levelLength = Math.max(2400, totalDist);
      state.scrollX = 0;
      state.bgOffset = 0;
      state.playerY = GROUND_Y;
      state.playerVy = 0;
      state.isGrounded = true;
      state.invulnTimer = 0;
      state.collectedCount = 0;
      state.damageTaken = 0;
      state.bonusPoints = 0;
      state.earnedStar = false;
      state.timeElapsed = 0;
      state.timeUp = false;
      state.levelCompleteReason = '';
      var rules = getRules();
      state.timeRemaining = (rules.timerMode && rules.timerMode !== 'off') ? Math.max(10, Number(rules.timerSeconds) || 45) : null;

      var obsRefs = (lvl.obstacleRefs && lvl.obstacleRefs.length) ? lvl.obstacleRefs : ['preset:obs:forest-roots'];
      var colRefs = (lvl.collectibleRefs && lvl.collectibleRefs.length) ? lvl.collectibleRefs : ['preset:col:forest-berry'];
      var enemyRefs = (lvl.enemyRefs && lvl.enemyRefs.length) ? lvl.enemyRefs : [];

      // Guaranteed safe spacing based on jump air time and speed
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
            items.push({
              x: cursor + a * 68,
              y: GROUND_Y - 72 - (a === 1 ? 44 : 0),
              w: 44,
              h: 44,
              ref: colRef,
              collected: false,
              effect: inferCollectibleEffect(colRef, lvl.collectibleEffect),
              points: lvl.collectiblePoints || 1
            });
          }
          cursor += minSafeGap * 0.85;
        } else {
          obstacles.push({
            x: cursor,
            y: GROUND_Y - 58,
            w: 58,
            h: 58,
            ref: obsRef,
            effect: inferHazardEffect(obsRef, lvl.hazardEffect),
            hit: false
          });
          if (patternStep % 2 === 0) {
            items.push({
              x: cursor + 2,
              y: GROUND_Y - 148,
              w: 44,
              h: 44,
              ref: colRef,
              collected: false,
              effect: inferCollectibleEffect(colRef, lvl.collectibleEffect),
              points: lvl.collectiblePoints || 1
            });
          } else {
            items.push({
              x: cursor - 135,
              y: GROUND_Y - 54,
              w: 44,
              h: 44,
              ref: colRef,
              collected: false,
              effect: inferCollectibleEffect(colRef, lvl.collectibleEffect),
              points: lvl.collectiblePoints || 1
            });
          }
          cursor += minSafeGap + ((patternStep % 3) * 45);
        }
        patternStep += 1;
      }

      // Guarantee enough collectibles for goalTargetCount if level has fewer
      var minNeeded = Math.max(5, Number(rules.goalTargetCount) || 5);
      var extraCursor = 420;
      while (items.length < minNeeded && extraCursor < state.levelLength - 320) {
        var extraCol = colRefs[items.length % colRefs.length];
        items.push({
          x: extraCursor,
          y: GROUND_Y - 96,
          w: 44,
          h: 44,
          ref: extraCol,
          collected: false,
          effect: inferCollectibleEffect(extraCol, lvl.collectibleEffect),
          points: lvl.collectiblePoints || 1
        });
        extraCursor += 280;
      }

      // Spawn 1-2 animated enemies if configured for level
      if (enemyRefs.length > 0) {
        var enemyCount = lvl.density === 'low' ? 1 : Math.min(2, Math.max(1, enemyRefs.length));
        for (var eIdx = 0; eIdx < enemyCount; eIdx++) {
          var eRef = enemyRefs[eIdx % enemyRefs.length];
          var eX = Math.round(state.levelLength * (enemyCount === 1 ? 0.54 : (0.36 + eIdx * 0.34)));
          var behavior = lvl.enemyBehavior || (eRef.indexOf('drone') !== -1 || eRef.indexOf('ghost') !== -1 ? 'fly' : eRef.indexOf('crab') !== -1 ? 'guard' : 'patrol');
          enemies.push({
            baseX: eX,
            x: eX,
            y: behavior === 'fly' ? GROUND_Y - 120 : GROUND_Y - 62,
            w: 60,
            h: 60,
            ref: eRef,
            behavior: behavior
          });
        }
      }

      state.obstacles = obstacles;
      state.items = items;
      state.enemies = enemies;
    }

    function currentLevel() {
      return projectConfig.levels[state.levelIndex] || projectConfig.levels[0];
    }

    buildLevelEntities(currentLevel());

    function notifyState() {
      onStateChange({
        mode: state.mode,
        levelIndex: state.levelIndex,
        totalLevels: projectConfig.levels.length,
        levelName: currentLevel().name,
        score: state.score,
        lives: state.lives,
        maxLives: state.maxLives,
        progress: Math.min(1, state.scrollX / Math.max(1, state.levelLength)),
        collectedCount: state.collectedCount,
        bonusPoints: state.bonusPoints,
        earnedStar: state.earnedStar,
        timeRemaining: state.timeRemaining,
        timeElapsed: Math.round(state.timeElapsed),
        timeUp: state.timeUp,
        levelCompleteReason: state.levelCompleteReason
      });
    }

    function triggerJump() {
      if (state.mode !== 'playing') return;
      if (!state.isGrounded) return;
      var lvl = currentLevel();
      state.playerVy = JUMP_MAP[lvl.jumpPreset] || -710;
      state.isGrounded = false;
      audio.playSfx('jump');
    }

    function startGame(fromLevelIdx) {
      state.levelIndex = typeof fromLevelIdx === 'number' ? fromLevelIdx : 0;
      state.score = 0;
      state.lives = projectConfig.lives || 3;
      state.maxLives = projectConfig.lives || 3;
      buildLevelEntities(currentLevel());
      state.mode = 'playing';
      audio.playSfx('game_start');
      audio.startMusic(projectConfig.audio.gameplayMusicId || 'adventure');
      notifyState();
    }

    function nextLevel() {
      if (state.levelIndex + 1 < projectConfig.levels.length) {
        state.levelIndex += 1;
        buildLevelEntities(currentLevel());
        state.mode = 'playing';
        audio.startMusic(projectConfig.audio.gameplayMusicId || 'adventure');
        notifyState();
      } else {
        state.mode = 'victory';
        audio.playSfx('victory');
        notifyState();
      }
    }

    function togglePause() {
      if (state.mode === 'playing') {
        state.mode = 'paused';
        audio.stopMusic();
        notifyState();
      } else if (state.mode === 'paused') {
        state.mode = 'playing';
        audio.startMusic(projectConfig.audio.gameplayMusicId || 'adventure');
        notifyState();
      }
    }

    function handleKeyDown(e) {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        if (state.mode === 'playing') {
          e.preventDefault();
          if (!state.jumpHeld) {
            state.jumpHeld = true;
            triggerJump();
          }
        }
      } else if (e.code === 'Escape') {
        if (state.mode === 'playing' || state.mode === 'paused') {
          togglePause();
        }
      }
    }

    function handleKeyUp(e) {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        state.jumpHeld = false;
      }
    }

    function handleBlur() {
      state.jumpHeld = false;
      if (state.mode === 'playing') {
        state.mode = 'paused';
        audio.stopMusic();
        notifyState();
      }
    }

    global.addEventListener('keydown', handleKeyDown);
    global.addEventListener('keyup', handleKeyUp);
    global.addEventListener('blur', handleBlur);

    var rafId = null;
    var lastTime = performance.now();
    var destroyed = false;

    function applyLevelCompleteRewards(reasonText) {
      var rules = getRules();
      var clearBonus = Number(rules.levelClearBonusPoints) || 0;
      var starEarned = false;
      if (rules.bonusRuleId === 'collect_5') starEarned = state.collectedCount >= 5;
      else if (rules.bonusRuleId === 'collect_10') starEarned = state.collectedCount >= 10;
      else if (rules.bonusRuleId === 'score_50') starEarned = state.score >= 50;
      else if (rules.bonusRuleId === 'no_damage') starEarned = state.damageTaken === 0;
      else if (rules.bonusRuleId === 'beat_timer') starEarned = state.timeRemaining === null ? state.timeElapsed <= 30 : state.timeRemaining > 0;

      state.earnedStar = starEarned;
      state.bonusPoints = clearBonus + (starEarned ? 25 : 0);
      state.score += state.bonusPoints;
      state.levelCompleteReason = reasonText || 'Финиш пройден!';
    }

    function update(dt) {
      if (state.mode !== 'playing') return;
      var lvl = currentLevel();
      var rules = getRules();
      var speed = SPEED_MAP[lvl.speedPreset] || 340;
      state.scrollX += speed * dt;
      state.bgOffset = (state.bgOffset + speed * 0.25 * dt) % W;
      state.runTimer += dt;
      state.timeElapsed += dt;
      if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
      if (state.collectFlash > 0) state.collectFlash = Math.max(0, state.collectFlash - dt);

      if (state.timeRemaining !== null) {
        var prevSec = Math.ceil(state.timeRemaining);
        state.timeRemaining = Math.max(0, state.timeRemaining - dt);
        if (Math.ceil(state.timeRemaining) !== prevSec) {
          notifyState();
        }
        if (state.timeRemaining <= 0) {
          state.timeUp = true;
          if (rules.timeUpOutcome === 'finish') {
            applyLevelCompleteRewards('Время вышло — уровень завершён!');
            if (state.levelIndex + 1 < projectConfig.levels.length) {
              state.mode = 'levelComplete';
              audio.playSfx('level_complete');
            } else {
              state.mode = 'victory';
              audio.stopMusic();
              audio.playSfx('victory');
            }
          } else {
            state.mode = 'gameOver';
            audio.stopMusic();
            audio.playSfx('game_over');
          }
          notifyState();
          return;
        }
      }

      if (!state.isGrounded) {
        state.playerVy += GRAVITY * dt;
        state.playerY += state.playerVy * dt;
        if (state.playerY >= GROUND_Y) {
          state.playerY = GROUND_Y;
          state.playerVy = 0;
          state.isGrounded = true;
        }
      }

      var charScale = (projectConfig.character && projectConfig.character.scale) || 1;
      var pW = 68 * charScale;
      var pH = 92 * charScale;
      var playerBox = {
        x: PLAYER_X - pW * 0.32,
        y: state.playerY - pH * 0.88,
        w: pW * 0.64,
        h: pH * 0.82
      };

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
          if (it.effect === 'life') {
            state.lives = Math.min((state.maxLives || 3) + 1, state.lives + 1);
            state.score += it.points;
          } else if (it.effect === 'bonus') {
            state.score += it.points * 2;
          } else {
            state.score += it.points;
          }
          state.collectFlash = 0.25;
          audio.playSfx('collect');
          if (rules.goalTemplateId === 'collect_n' && state.collectedCount >= (rules.goalTargetCount || 5)) {
            applyLevelCompleteRewards('Собрано нужное число предметов!');
            if (state.levelIndex + 1 < projectConfig.levels.length) {
              state.mode = 'levelComplete';
              audio.playSfx('level_complete');
            } else {
              state.mode = 'victory';
              audio.stopMusic();
              audio.playSfx('victory');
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
          var hitBox = { x: ox + 10, y: ob.y + 10, w: ob.w - 20, h: ob.h - 12 };
          if (
            playerBox.x < hitBox.x + hitBox.w &&
            playerBox.x + playerBox.w > hitBox.x &&
            playerBox.y < hitBox.y + hitBox.h &&
            playerBox.y + playerBox.h > hitBox.y
          ) {
            state.damageTaken += 1;
            state.invulnTimer = 1.1;
            audio.playSfx('obstacle_hit');
            if (ob.effect === 'lose_points') {
              state.score = Math.max(0, state.score - 5);
            } else {
              state.lives -= 1;
              if (state.lives <= 0) {
                state.lives = 0;
                state.mode = 'gameOver';
                audio.stopMusic();
                audio.playSfx('game_over');
              }
            }
            notifyState();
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
            var eBox = { x: ex + 8, y: en.y + 8, w: en.w - 16, h: en.h - 12 };
            if (
              playerBox.x < eBox.x + eBox.w &&
              playerBox.x + playerBox.w > eBox.x &&
              playerBox.y < eBox.y + eBox.h &&
              playerBox.y + playerBox.h > eBox.y
            ) {
              state.lives -= 1;
              state.damageTaken += 1;
              state.invulnTimer = 1.1;
              audio.playSfx('obstacle_hit');
              if (state.lives <= 0) {
                state.lives = 0;
                state.mode = 'gameOver';
                audio.stopMusic();
                audio.playSfx('game_over');
              }
              notifyState();
              break;
            }
          }
        }
      }

      // Finish line check
      if (state.scrollX >= state.levelLength && state.mode === 'playing') {
        applyLevelCompleteRewards('Портал достигнут!');
        if (state.levelIndex + 1 < projectConfig.levels.length) {
          state.mode = 'levelComplete';
          audio.playSfx('level_complete');
        } else {
          state.mode = 'victory';
          audio.stopMusic();
          audio.playSfx('victory');
        }
        notifyState();
      }
    }

    function drawBackground(bgRef) {
      var bgImg = getImg(bgRef);
      if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
        var ox = Math.floor(state.bgOffset % W);
        ctx.drawImage(bgImg, -ox, 0, W, H);
        ctx.drawImage(bgImg, W - ox, 0, W, H);
      } else {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#C7EFE9');
        g.addColorStop(1, '#F4F8F7');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
    }

    function drawStartMenu() {
      var sc = projectConfig.startScreen;
      drawBackground(sc.backgroundRef || currentLevel().backgroundRef);

      var idlePose = getImg(projectConfig.character.poses.idle);
      var hScale = sc.heroScale || 1;
      var hw = 180 * hScale;
      var hh = 225 * hScale;
      var heroX = sc.layoutPreset === 'hero-left'
        ? 110
        : (sc.layoutPreset === 'hero-center' || sc.layoutPreset === 'hero-bottom')
          ? W / 2 - hw / 2
          : W - hw - 100;
      var heroY = sc.layoutPreset === 'hero-center'
        ? 175
        : sc.layoutPreset === 'hero-bottom'
          ? H - hh - 24
          : H - hh - 40;

      if (idlePose && idlePose.complete && idlePose.naturalWidth > 0) {
        ctx.drawImage(idlePose, heroX, heroY, hw, hh);
      }

      ctx.save();
      var isTopCenter = sc.layoutPreset === 'hero-center' || sc.layoutPreset === 'hero-bottom';
      ctx.textAlign = isTopCenter ? 'center' : sc.layoutPreset === 'hero-left' ? 'right' : 'left';
      var tx = isTopCenter ? W / 2 : sc.layoutPreset === 'hero-left' ? W - 80 : 80;
      var ty = sc.layoutPreset === 'hero-bottom' ? 86 : sc.layoutPreset === 'hero-center' ? 96 : 185;
      var tSize = Math.round(42 * (sc.titleScale || 1));
      var tStyle = sc.titleStyle || 'playful';
      var fontFamily = tStyle === 'clean' ? 'Onest, sans-serif' : 'Rubik, Onest, sans-serif';
      var fontWeight = tStyle === 'clean' ? '700 ' : '800 ';

      ctx.fillStyle = sc.titleColor || '#FFFFFF';
      ctx.shadowColor = 'rgba(15, 28, 34, 0.72)';
      ctx.shadowBlur = tStyle === 'bold' ? 0 : 12;
      ctx.font = fontWeight + tSize + 'px ' + fontFamily;
      if (tStyle === 'bold') {
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(20, 36, 44, 0.88)';
        ctx.strokeText(sc.title || 'Моя игра', tx, ty);
      }
      ctx.fillText(sc.title || 'Моя игра', tx, ty);

      if (sc.subtitle) {
        ctx.shadowBlur = 8;
        ctx.shadowColor = 'rgba(15, 28, 34, 0.78)';
        ctx.font = '600 18px Onest, sans-serif';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(sc.subtitle, tx, ty + 36);
      }
      ctx.restore();
    }

    function drawGameplay() {
      var lvl = currentLevel();
      drawBackground(lvl.backgroundRef);

      // Ground strip
      ctx.fillStyle = lvl.groundColor || '#3E6B48';
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      ctx.fillStyle = lvl.groundAccentColor || '#66B05E';
      ctx.fillRect(0, GROUND_Y, W, 12);

      // Track ticks
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      var stepOff = Math.floor(state.scrollX % 80);
      for (var gx = -stepOff; gx < W; gx += 80) {
        ctx.fillRect(gx, GROUND_Y + 24, 34, 8);
      }

      // Finish portal
      var finishX = PLAYER_X + (state.levelLength - state.scrollX);
      if (finishX < W + 120) {
        ctx.save();
        ctx.fillStyle = '#F3C54A';
        ctx.beginPath();
        ctx.ellipse(finishX + 36, GROUND_Y - 76, 36, 76, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#20B5A7';
        ctx.beginPath();
        ctx.ellipse(finishX + 36, GROUND_Y - 76, 22, 54, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Collectibles
      for (var i = 0; i < state.items.length; i++) {
        var it = state.items[i];
        if (it.collected) continue;
        var sx = PLAYER_X + (it.x - state.scrollX);
        if (sx < -60 || sx > W + 60) continue;
        var bob = Math.sin(state.runTimer * 5 + i) * 5;
        var img = getImg(it.ref);
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, sx, it.y + bob, it.w, it.h);
        } else {
          ctx.fillStyle = '#F3C54A';
          ctx.beginPath();
          ctx.arc(sx + it.w / 2, it.y + it.h / 2 + bob, 18, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Obstacles
      for (var j = 0; j < state.obstacles.length; j++) {
        var ob = state.obstacles[j];
        var ox = PLAYER_X + (ob.x - state.scrollX);
        if (ox < -80 || ox > W + 80) continue;
        var oImg = getImg(ob.ref);
        if (oImg && oImg.complete && oImg.naturalWidth > 0) {
          ctx.drawImage(oImg, ox, ob.y, ob.w, ob.h);
        } else {
          ctx.fillStyle = '#F28C69';
          ctx.fillRect(ox, ob.y, ob.w, ob.h);
        }
        if (showHitboxes) {
          ctx.strokeStyle = 'rgba(242, 92, 84, 0.9)';
          ctx.lineWidth = 2;
          ctx.strokeRect(ox + 10, ob.y + 10, ob.w - 20, ob.h - 12);
        }
      }

      // Enemies
      for (var k = 0; k < state.enemies.length; k++) {
        var en = state.enemies[k];
        var ex = PLAYER_X + (en.x - state.scrollX);
        if (ex < -90 || ex > W + 90) continue;
        var eImg = getImg(en.ref);
        if (eImg && eImg.complete && eImg.naturalWidth > 0) {
          ctx.drawImage(eImg, ex, en.y, en.w, en.h);
        } else {
          ctx.fillStyle = '#9679DD';
          ctx.beginPath();
          ctx.arc(ex + en.w / 2, en.y + en.h / 2, en.w / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        if (showHitboxes) {
          ctx.strokeStyle = 'rgba(150, 121, 221, 0.95)';
          ctx.lineWidth = 2;
          ctx.strokeRect(ex + 8, en.y + 8, en.w - 16, en.h - 12);
        }
      }

      // Character pose selection
      var poseKey = 'runA';
      if (!state.isGrounded) {
        poseKey = state.playerVy < 0 ? 'jump' : 'fall';
      } else {
        poseKey = Math.floor(state.runTimer * 7) % 2 === 0 ? 'runA' : 'runB';
      }
      var charScale = (projectConfig.character && projectConfig.character.scale) || 1;
      var pW = 92 * charScale;
      var pH = 115 * charScale;
      var poseRef = projectConfig.character.poses[poseKey] || projectConfig.character.poses.idle;
      var pImg = getImg(poseRef);

      var blinkSkip = state.invulnTimer > 0 && Math.floor(state.invulnTimer * 14) % 2 === 0;
      if (!blinkSkip) {
        ctx.save();
        var fallbackBob = (state.isGrounded && projectConfig.character.poses.runA === projectConfig.character.poses.runB) ? Math.abs(Math.sin(state.runTimer * 10)) * 5 : 0;
        var drawY = state.playerY - pH + (projectConfig.character.baselineOffset || 0) - fallbackBob;
        if (pImg && pImg.complete && pImg.naturalWidth > 0) {
          ctx.drawImage(pImg, PLAYER_X - pW / 2, drawY, pW, pH);
        } else {
          ctx.fillStyle = '#20B5A7';
          ctx.fillRect(PLAYER_X - pW * 0.3, drawY + 12, pW * 0.6, pH - 12);
        }
        ctx.restore();
      }

      if (showHitboxes) {
        ctx.strokeStyle = 'rgba(32, 181, 167, 0.95)';
        ctx.lineWidth = 2;
        ctx.strokeRect(PLAYER_X - (68 * charScale) * 0.32, state.playerY - (92 * charScale) * 0.88, (68 * charScale) * 0.64, (92 * charScale) * 0.82);
      }

      // Top HUD inside canvas
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillRect(16, 14, 240, 40);
      ctx.fillStyle = '#263D45';
      ctx.font = '800 16px Onest, sans-serif';
      ctx.fillText('Очки: ' + state.score + '  |  Жизни: ' + state.lives, 28, 40);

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
      var pct = Math.min(1, state.scrollX / Math.max(1, state.levelLength));
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(W - 250, 18, 232, 30);
      ctx.fillStyle = '#20B5A7';
      ctx.fillRect(W - 246, 22, Math.round(224 * pct), 22);
      ctx.fillStyle = '#263D45';
      ctx.font = '700 12px Onest, sans-serif';
      ctx.fillText(lvl.name + ' (' + (state.levelIndex + 1) + '/' + projectConfig.levels.length + ')', W - 240, 38);
      ctx.restore();
    }

    function render(now) {
      if (destroyed) return;
      var rawDt = (now - lastTime) / 1000;
      lastTime = now;
      var dt = Math.min(rawDt, 0.05);
      update(dt);

      ctx.clearRect(0, 0, W, H);
      if (state.mode === 'menu') drawStartMenu();
      else drawGameplay();

      rafId = requestAnimationFrame(render);
    }

    notifyState();
    rafId = requestAnimationFrame(render);

    return {
      startGame: startGame,
      nextLevel: nextLevel,
      jump: triggerJump,
      togglePause: togglePause,
      setShowHitboxes: function(val) { showHitboxes = val; },
      updateConfig: function(nextCfg, nextAssetUrls, nextCustomAudio) {
        var prevLevelCount = projectConfig.levels.length;
        projectConfig = nextCfg;
        if (nextAssetUrls) assetUrls = nextAssetUrls;
        audio.setConfig(nextCfg.audio, nextCustomAudio);
        if (state.levelIndex >= projectConfig.levels.length) {
          state.levelIndex = Math.max(0, projectConfig.levels.length - 1);
        }
        if (state.mode === 'menu' || prevLevelCount !== projectConfig.levels.length) {
          buildLevelEntities(currentLevel());
        }
        notifyState();
      },
      selectLevelPreview: function(idx) {
        state.levelIndex = Math.max(0, Math.min(idx, projectConfig.levels.length - 1));
        buildLevelEntities(currentLevel());
        notifyState();
      },
      getState: function() { return state; },
      destroy: function() {
        destroyed = true;
        if (rafId !== null) cancelAnimationFrame(rafId);
        audio.stopMusic();
        global.removeEventListener('keydown', handleKeyDown);
        global.removeEventListener('keyup', handleKeyUp);
        global.removeEventListener('blur', handleBlur);
      }
    };
  }

  global.RenderiaRunnerEngine = {
    createRunnerEngine: createRunnerEngine
  };
})(typeof window !== 'undefined' ? window : globalThis);
`;
