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
    var onAssetStatusChange = options.onAssetStatusChange || function(){};
    var showHitboxes = Boolean(options.showHitboxes);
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
      }
      notifyAssetStatus();
      return entry;
    }

    function getImg(ref) {
      var entry = getImgEntry(ref);
      return entry && entry.status !== 'error' ? entry.img : null;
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

    var audio = createAudioController(projectConfig.audio, options.customAudioData || {});

    var state = {
      mode: startMode,
      gameplayMode: 'auto-runner',
      levelIndex: Math.min(initialLevelIndex, Math.max(0, projectConfig.levels.length - 1)),
      score: 0,
      lives: projectConfig.lives || 3,
      maxLives: projectConfig.lives || 3,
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
      runTimer: 0,
      moveAnimTimer: 0,
      menuAnimTimer: 0,
      invulnTimer: 0,
      collectFlash: 0,
      portalHintTimer: 0,
      items: [],
      obstacles: [],
      enemies: [],
      solidTiles: [],
      decorTiles: [],
      springs: [],
      checkpoints: [],
      solidMap: {},
      tileSize: 45,
      tileCols: 48,
      tileRows: 12,
      spawnX: 112,
      spawnY: 450,
      checkpointX: 112,
      checkpointY: 450,
      portalBox: null,
      levelLength: 3600,
      jumpHeld: false,
      heldLeft: false,
      heldRight: false,
      touchLeft: false,
      touchRight: false,
      collectedCount: 0,
      rareCollectedCount: 0,
      collectedByRef: {},
      damageTaken: 0,
      bonusPoints: 0,
      earnedStar: false,
      bonusGoalsResults: [],
      timeRemaining: null,
      timeElapsed: 0,
      timeUp: false,
      levelCompleteReason: ''
    };

    var SPEED_MAP = { calm: 265, normal: 340, fast: 425 };
    var JUMP_MAP = { low: -610, standard: -710, high: -810 };
    var GRAVITY = 1850;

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
      if (tpl === 'custom') {
        return { type: 'custom', label: (rules && rules.customGoalNote) || 'Особая цель уровня' };
      }
      return { type: 'portal', label: 'Добежать до портала' };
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

    function inferHazardEffect(ref, lvlEffect) {
      if (ref && ref.indexOf('trap') !== -1) return lvlEffect || 'lose_points';
      return lvlEffect || 'lose_life';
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
      state.heldLeft = false;
      state.heldRight = false;
      state.touchLeft = false;
      state.touchRight = false;
      state.runTimer = 0;
      state.moveAnimTimer = 0;
      state.invulnTimer = 0;
      state.portalHintTimer = 0;
      state.collectedCount = 0;
      state.rareCollectedCount = 0;
      state.collectedByRef = {};
      state.damageTaken = 0;
      state.bonusPoints = 0;
      state.earnedStar = false;
      state.bonusGoalsResults = [];
      state.timeElapsed = 0;
      state.timeUp = false;
      state.levelCompleteReason = '';
      state.solidTiles = [];
      state.decorTiles = [];
      state.springs = [];
      state.checkpoints = [];
      state.solidMap = {};
      state.portalBox = null;

      var rules = getRules();
      var pg = getLevelPrimaryGoal(lvl, rules);
      if (pg.type === 'timed') {
        state.timeRemaining = Math.max(10, Number(pg.timerSeconds || rules.timerSeconds) || 45);
      } else if (rules.timerMode && rules.timerMode !== 'off') {
        state.timeRemaining = Math.max(10, Number(rules.timerSeconds) || 45);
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
          isRare: isRareCollectibleRef(ref, eff)
        };
      }

      function makeObstacle(ox, oy, ow, oh, ref) {
        var os = objSettings[ref] || {};
        var eff = os.effect || inferHazardEffect(ref, lvl.hazardEffect);
        var hScale = (typeof os.hitboxScale === 'number' && os.hitboxScale > 0.5) ? os.hitboxScale : 1;
        return {
          x: ox,
          y: oy,
          w: ow,
          h: oh,
          ref: ref,
          effect: eff,
          hitboxScale: hScale,
          hit: false
        };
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
            var sTile = {
              col: c,
              row: r,
              x: c * ts,
              y: r * ts,
              w: ts,
              h: ts,
              ref: cell.ref,
              category: cell.category || 'surface'
            };
            state.solidTiles.push(sTile);
            state.solidMap[c + ',' + r] = sTile;
          } else if (cKind === 'decor') {
            state.decorTiles.push({
              col: c,
              row: r,
              x: c * ts,
              y: r * ts,
              w: ts,
              h: ts,
              ref: cell.ref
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
              activated: false
            });
          } else if (cKind === 'collectible') {
            platItems.push(makeCollectible(c * ts + (ts - 34) / 2, r * ts + (ts - 34) / 2, cell.ref, 34));
          } else if (cKind === 'hazard') {
            var isThorns = cell.ref.indexOf('thorns') !== -1;
            var hH = isThorns ? Math.round(ts * 0.62) : ts - 4;
            var hY = r * ts + (ts - hH);
            platObstacles.push(makeObstacle(c * ts + 2, hY, ts - 4, hH, cell.ref));
          } else if (cKind === 'enemy') {
            pendingEnemies.push({ col: c, row: r, ref: cell.ref });
          }
        }

        var platEnemies = [];
        for (var pei = 0; pei < pendingEnemies.length; pei++) {
          var pe = pendingEnemies[pei];
          var es = objSettings[pe.ref] || {};
          var behavior = es.behavior || lvl.enemyBehavior || (
            (pe.ref.indexOf('drone') !== -1 || pe.ref.indexOf('ghost') !== -1 || pe.ref.indexOf('bat') !== -1)
              ? 'fly'
              : (pe.ref.indexOf('crab') !== -1 || pe.ref.indexOf('bot') !== -1 || pe.ref.indexOf('golem') !== -1)
                ? 'guard'
                : 'patrol'
          );
          var leftC = pe.col;
          var rightC = pe.col;
          while (leftC > 0 && state.solidMap[(leftC - 1) + ',' + (pe.row + 1)] && !state.solidMap[(leftC - 1) + ',' + pe.row] && (pe.col - leftC) < 4) {
            leftC -= 1;
          }
          while (rightC < cols - 1 && state.solidMap[(rightC + 1) + ',' + (pe.row + 1)] && !state.solidMap[(rightC + 1) + ',' + pe.row] && (rightC - pe.col) < 4) {
            rightC += 1;
          }
          var enSize = Math.round(ts * 1.08);
          var baseFootY = (pe.row + 1) * ts;
          platEnemies.push({
            baseX: (pe.col + 0.5) * ts - enSize * 0.5,
            baseY: baseFootY - enSize,
            x: (pe.col + 0.5) * ts - enSize * 0.5,
            y: baseFootY - enSize,
            minX: leftC * ts,
            maxX: (rightC + 1) * ts - enSize,
            w: enSize,
            h: enSize,
            ref: pe.ref,
            behavior: behavior,
            effect: es.effect || 'lose_life'
          });
        }

        state.isGrounded = Boolean(state.solidMap[spCol + ',' + (spRow + 1)]);
        state.scrollX = clampNum(state.playerX - W * 0.36, 0, Math.max(0, state.levelLength - W));
        state.bgOffset = state.scrollX * 0.25;
        state.obstacles = platObstacles;
        state.items = platItems;
        state.enemies = platEnemies;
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
          enemies.push({
            baseX: eX,
            x: eX,
            y: behavior === 'fly' ? GROUND_Y - 120 : GROUND_Y - 62,
            w: 60,
            h: 60,
            ref: eRef,
            behavior: behavior,
            effect: es.effect || 'lose_life'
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
      var lvl = currentLevel();
      var rules = getRules();
      var pg = getLevelPrimaryGoal(lvl, rules);
      var prog = state.gameplayMode === 'platformer'
        ? Math.min(1, state.playerX / Math.max(1, state.levelLength))
        : Math.min(1, state.scrollX / Math.max(1, state.levelLength));
      onStateChange({
        mode: state.mode,
        gameplayMode: state.gameplayMode,
        animState: state.animState,
        isGrounded: state.isGrounded,
        facing: state.facing,
        levelIndex: state.levelIndex,
        totalLevels: projectConfig.levels.length,
        levelName: lvl.name,
        score: state.score,
        lives: state.lives,
        maxLives: state.maxLives,
        progress: prog,
        collectedCount: state.collectedCount,
        bonusPoints: state.bonusPoints,
        earnedStar: state.earnedStar,
        bonusGoalsResults: state.bonusGoalsResults || [],
        primaryGoalLabel: pg.label || '',
        timeRemaining: state.timeRemaining,
        timeElapsed: Math.round(state.timeElapsed),
        timeUp: state.timeUp,
        levelCompleteReason: state.levelCompleteReason
      });
    }

    function getActiveSpriteMetrics(lvl) {
      var isPlat = isPlatformerLevel(lvl);
      var charScale = (projectConfig.character && projectConfig.character.scale) || 1;
      var pMaxW = (isPlat ? 76 : 118) * charScale;
      var pTargetH = (isPlat ? 84 : 115) * charScale;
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
          var drawScale = Math.min(Math.max(8, pMaxW) / b.w, Math.max(8, pTargetH) / b.h);
          var visW = b.w * drawScale;
          var visH = b.h * drawScale;
          return {
            pMaxW: pMaxW,
            pTargetH: pTargetH,
            hitW: isPlat ? clampNum(visW * 0.62, 22 * charScale, 38 * charScale) : visW * 0.64,
            hitH: isPlat ? clampNum(visH * 0.88, 38 * charScale, 76 * charScale) : visH * 0.82
          };
        }
      }
      var fallbackW = 68 * charScale;
      var fallbackH = 92 * charScale;
      return {
        pMaxW: pMaxW,
        pTargetH: pTargetH,
        hitW: isPlat ? clampNum(34 * charScale, 22 * charScale, 38 * charScale) : fallbackW * 0.64,
        hitH: isPlat ? clampNum(70 * charScale, 38 * charScale, 76 * charScale) : fallbackH * 0.82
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
      return {
        x: ex + 8,
        y: en.y + 8,
        w: en.w - 16,
        h: en.h - 12
      };
    }

    function tryStartMenuAudio() {
      if (state.mode !== 'menu') return;
      if (!projectConfig.audio || !projectConfig.audio.enabled) return;
      if (projectConfig.audio.menuMusicId) {
        audio.startMusic(projectConfig.audio.menuMusicId);
      }
    }

    function triggerJump() {
      if (state.mode !== 'playing') return;
      if (!state.isGrounded) return;
      var lvl = currentLevel();
      if (isPlatformerLevel(lvl) && lvl.tilemap && lvl.tilemap.disableJump) {
        return;
      }
      if (isPlatformerLevel(lvl) && lvl.tilemap && lvl.tilemap.jumpVelocityPxSec) {
        state.playerVy = -Math.abs(Number(lvl.tilemap.jumpVelocityPxSec) || 710);
      } else {
        state.playerVy = JUMP_MAP[lvl.jumpPreset] || -710;
      }
      state.isGrounded = false;
      state.wasGrounded = false;
      state.landTimer = 0;
      state.airAnimTimer = 0;
      state.animState = 'jump';
      audio.playSfx('jump');
    }

    function setControl(dir, active) {
      if (dir === 'left') state.touchLeft = Boolean(active);
      else if (dir === 'right') state.touchRight = Boolean(active);
    }

    function respawnAtCheckpoint() {
      if (state.gameplayMode !== 'platformer') return;
      state.playerX = state.checkpointX || state.spawnX;
      state.playerY = state.checkpointY || state.spawnY;
      state.playerVx = 0;
      state.playerVy = 0;
      state.isGrounded = true;
      state.wasGrounded = true;
      state.landTimer = 0;
      state.airAnimTimer = 0;
      state.animState = 'idle';
      state.invulnTimer = 1.2;
      state.scrollX = clampNum(state.playerX - W * 0.36, 0, Math.max(0, state.levelLength - W));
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

    function returnToMenu() {
      buildLevelEntities(currentLevel());
      state.mode = 'menu';
      audio.stopMusic();
      tryStartMenuAudio();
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

    function handleGestureUnlock() {
      if (state.mode === 'menu') {
        tryStartMenuAudio();
      }
    }

    function handleCanvasPointerDown(e) {
      handleGestureUnlock();
      if (state.mode === 'playing') {
        if (e && e.preventDefault) e.preventDefault();
        triggerJump();
      }
    }

    function isGameKeyContext() {
      var hasCanvasFocus = Boolean(
        canvas &&
        global.document &&
        global.document.activeElement === canvas
      );
      return state.mode === 'playing' || state.mode === 'paused' || hasCanvasFocus;
    }

    function handleKeyDown(e) {
      handleGestureUnlock();
      var gameCtx = isGameKeyContext();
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
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        state.heldLeft = false;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        state.heldRight = false;
      } else if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        state.jumpHeld = false;
      }
    }

    function handleBlur() {
      state.jumpHeld = false;
      state.heldLeft = false;
      state.heldRight = false;
      state.touchLeft = false;
      state.touchRight = false;
      if (state.mode === 'playing') {
        state.mode = 'paused';
        audio.stopMusic();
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

    function updatePlatformer(dt, lvl, rules) {
      var tm = lvl.tilemap;
      var ts = state.tileSize || 45;
      var maxSpeed = Math.max(120, Math.min(520, Number(tm.moveSpeedPxSec) || SPEED_MAP[lvl.speedPreset] || 280));
      var moveDir = 0;
      if (state.heldLeft || state.touchLeft) moveDir -= 1;
      if (state.heldRight || state.touchRight) moveDir += 1;
      if (moveDir !== 0) state.facing = moveDir;

      var accel = state.isGrounded ? 2400 : 1700;
      var decel = state.isGrounded ? 2600 : 850;
      var targetVx = moveDir * maxSpeed;

      if (moveDir !== 0) {
        var reversing = (state.playerVx > 0 && targetVx < 0) || (state.playerVx < 0 && targetVx > 0);
        var step = accel * (reversing ? 1.45 : 1) * dt;
        if (state.playerVx < targetVx) state.playerVx = Math.min(targetVx, state.playerVx + step);
        else if (state.playerVx > targetVx) state.playerVx = Math.max(targetVx, state.playerVx - step);
      } else {
        if (Math.abs(state.playerVx) <= decel * dt) {
          state.playerVx = 0;
        } else if (state.playerVx > 0) {
          state.playerVx -= decel * dt;
        } else {
          state.playerVx += decel * dt;
        }
      }

      if (state.isGrounded && Math.abs(state.playerVx) > 18) {
        state.moveAnimTimer += dt * clampNum(Math.abs(state.playerVx) / maxSpeed, 0.45, 1.45);
      }

      var m = getActiveSpriteMetrics(lvl);
      var halfW = m.hitW * 0.5;
      var hitH = m.hitH;

      // X axis movement + solid AABB collision
      state.playerX += state.playerVx * dt;
      if (state.playerX - halfW < 0) {
        state.playerX = halfW;
        state.playerVx = 0;
      }
      if (state.playerX + halfW > state.levelLength) {
        state.playerX = state.levelLength - halfW;
        state.playerVx = 0;
      }

      var xMinCol = Math.floor((state.playerX - halfW) / ts);
      var xMaxCol = Math.floor((state.playerX + halfW - 0.01) / ts);
      var xMinRow = Math.floor((state.playerY - hitH + 3) / ts);
      var xMaxRow = Math.floor((state.playerY - 3) / ts);
      if (state.playerVx > 0) {
        for (var xc = xMinCol; xc <= xMaxCol; xc++) {
          var hitR = false;
          for (var xr = xMinRow; xr <= xMaxRow; xr++) {
            if (state.solidMap[xc + ',' + xr]) {
              state.playerX = xc * ts - halfW - 0.01;
              state.playerVx = 0;
              hitR = true;
              break;
            }
          }
          if (hitR) break;
        }
      } else if (state.playerVx < 0) {
        for (var xcL = xMaxCol; xcL >= xMinCol; xcL--) {
          var hitL = false;
          for (var xrL = xMinRow; xrL <= xMaxRow; xrL++) {
            if (state.solidMap[xcL + ',' + xrL]) {
              state.playerX = (xcL + 1) * ts + halfW + 0.01;
              state.playerVx = 0;
              hitL = true;
              break;
            }
          }
          if (hitL) break;
        }
      }

      // Y axis gravity + solid AABB collision
      var prevGroundedPlat = Boolean(state.isGrounded);
      var prevBottom = state.playerY;
      state.playerVy = Math.min(1150, state.playerVy + GRAVITY * dt);
      state.playerY += state.playerVy * dt;
      state.isGrounded = false;

      var yMinCol = Math.floor((state.playerX - halfW + 2) / ts);
      var yMaxCol = Math.floor((state.playerX + halfW - 2) / ts);
      var yMinRow = Math.floor((state.playerY - hitH) / ts);
      var yMaxRow = Math.floor(state.playerY / ts);

      if (state.playerVy >= 0) {
        var landStartRow = Math.max(0, Math.floor((prevBottom - 2) / ts));
        for (var yr = landStartRow; yr <= yMaxRow; yr++) {
          var landed = false;
          for (var yc = yMinCol; yc <= yMaxCol; yc++) {
            if (state.solidMap[yc + ',' + yr]) {
              state.playerY = yr * ts;
              state.playerVy = 0;
              state.isGrounded = true;
              landed = true;
              break;
            }
          }
          if (landed) break;
        }
      } else {
        var headStartRow = Math.floor((prevBottom - hitH) / ts);
        for (var yrU = headStartRow; yrU >= yMinRow; yrU--) {
          var bonked = false;
          for (var ycU = yMinCol; ycU <= yMaxCol; ycU++) {
            if (state.solidMap[ycU + ',' + yrU]) {
              state.playerY = (yrU + 1) * ts + hitH + 0.01;
              state.playerVy = 0;
              bonked = true;
              break;
            }
          }
          if (bonked) break;
        }
      }

      if (!prevGroundedPlat && state.isGrounded) {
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
      if (!state.isGrounded) {
        state.animState = state.playerVy < 0 ? 'jump' : 'fall';
      } else if (Math.abs(state.playerVx) > 18) {
        state.animState = 'run';
      } else if (state.landTimer > 0) {
        state.animState = 'land';
      } else {
        state.animState = 'idle';
      }

      // Camera smooth horizontal follow
      var targetScroll = clampNum(state.playerX - W * 0.36, 0, Math.max(0, state.levelLength - W));
      state.scrollX += (targetScroll - state.scrollX) * Math.min(1, dt * 12);
      state.bgOffset = state.scrollX * 0.25;

      // Abyss fall -> lose life & respawn at latest checkpoint or spawn
      if (state.playerY > H + 56) {
        state.damageTaken += 1;
        state.lives -= 1;
        if (state.lives <= 0) {
          state.lives = 0;
          state.mode = 'gameOver';
          audio.stopMusic();
          audio.playSfx('game_over');
        } else {
          audio.playSfx('life_lost');
          respawnAtCheckpoint();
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
          var baseJ = Math.abs(Number(tm.jumpVelocityPxSec) || Math.abs(JUMP_MAP[lvl.jumpPreset] || 710));
          state.playerVy = -(baseJ * 1.38);
          state.isGrounded = false;
          sp.bounceTimer = 0.28;
          audio.playSfx('jump');
        }
      }

      // Checkpoints
      for (var cpi = 0; cpi < state.checkpoints.length; cpi++) {
        var cp = state.checkpoints[cpi];
        if (
          !cp.activated &&
          playerBox.x < cp.x + cp.w &&
          playerBox.x + playerBox.w > cp.x &&
          playerBox.y < cp.y + cp.h &&
          playerBox.y + playerBox.h > cp.y
        ) {
          cp.activated = true;
          state.activeCheckpointId = cp.id;
          state.checkpointX = cp.footX;
          state.checkpointY = cp.footY;
          audio.playSfx('collect');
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
          var collectGoalTarget = Math.max(1, Number(pg.targetCount || rules.goalTargetCount) || 5);
          if (pg.type === 'collect_n' && state.collectedCount >= collectGoalTarget) {
            applyLevelCompleteRewards('Собрано нужное число предметов (' + collectGoalTarget + ')!');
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

      // Obstacles / Hazards (world coordinates)
      if (state.invulnTimer <= 0) {
        for (var oj = 0; oj < state.obstacles.length; oj++) {
          var ob = state.obstacles[oj];
          var hitBox = getObstacleHitbox(ob, ob.x);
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
              } else {
                state.playerVy = -320;
                state.isGrounded = false;
              }
            }
            notifyState();
            break;
          }
        }
      }

      // Enemies (patrol constrained to solid platform edges)
      for (var ek = 0; ek < state.enemies.length; ek++) {
        var en = state.enemies[ek];
        if (en.behavior === 'patrol') {
          var span = Math.max(0, (en.maxX || en.baseX) - (en.minX || en.baseX));
          if (span > 16) {
            var mid = (en.minX + en.maxX) * 0.5;
            en.x = mid + Math.sin(state.runTimer * 2.1 + ek) * (span * 0.5);
          } else {
            en.x = en.baseX;
          }
          en.y = en.baseY;
        } else if (en.behavior === 'fly') {
          en.x = en.baseX + Math.cos(state.runTimer * 1.8 + ek) * 34;
          en.y = en.baseY - 40 + Math.sin(state.runTimer * 3.0 + ek) * 22;
        } else {
          en.x = en.baseX;
          en.y = en.baseY - Math.abs(Math.sin(state.runTimer * 3.2 + ek)) * 18;
        }

        if (state.invulnTimer <= 0 && state.mode === 'playing') {
          var eBox = getEnemyHitbox(en, en.x);
          if (
            playerBox.x < eBox.x + eBox.w &&
            playerBox.x + playerBox.w > eBox.x &&
            playerBox.y < eBox.y + eBox.h &&
            playerBox.y + playerBox.h > eBox.y
          ) {
            state.damageTaken += 1;
            state.invulnTimer = 1.1;
            audio.playSfx('obstacle_hit');
            if (en.effect === 'lose_points') {
              state.score = Math.max(0, state.score - 5);
            } else {
              state.lives -= 1;
              if (state.lives <= 0) {
                state.lives = 0;
                state.mode = 'gameOver';
                audio.stopMusic();
                audio.playSfx('game_over');
              } else {
                state.playerVy = -320;
                state.isGrounded = false;
              }
            }
            notifyState();
            break;
          }
        }
      }

      // Finish portal overlap check
      if (state.mode === 'playing' && state.portalBox) {
        var pb = state.portalBox;
        if (
          playerBox.x < pb.x + pb.w &&
          playerBox.x + playerBox.w > pb.x &&
          playerBox.y < pb.y + pb.h &&
          playerBox.y + playerBox.h > pb.y
        ) {
          var portalTargetCount = Math.max(1, Number(pg.targetCount || rules.goalTargetCount) || 5);
          if (pg.type === 'collect_and_portal' && state.collectedCount < portalTargetCount) {
            state.portalHintTimer = 1.6;
          } else {
            applyLevelCompleteRewards(
              pg.type === 'collect_and_portal'
                ? 'Предметы собраны и портал достигнут!'
                : 'Портал достигнут!'
            );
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
      }
    }

    function update(dt) {
      state.menuAnimTimer = (state.menuAnimTimer || 0) + dt;
      if (state.mode !== 'playing') return;
      var lvl = currentLevel();
      var rules = getRules();
      state.runTimer += dt;
      state.timeElapsed += dt;
      if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
      if (state.collectFlash > 0) state.collectFlash = Math.max(0, state.collectFlash - dt);
      if (state.portalHintTimer > 0) state.portalHintTimer = Math.max(0, state.portalHintTimer - dt);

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

      if (isPlatformerLevel(lvl)) {
        updatePlatformer(dt, lvl, rules);
        return;
      }

      // Auto-runner physics & loop (preserved 100%)
      var speed = SPEED_MAP[lvl.speedPreset] || 340;
      state.scrollX += speed * dt;
      state.bgOffset += speed * 0.25 * dt;
      state.moveAnimTimer += dt;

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
        state.animState = state.playerVy < 0 ? 'jump' : 'fall';
      } else {
        state.airAnimTimer = 0;
        state.animState = state.landTimer > 0 ? 'land' : 'run';
      }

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
          var collectGoalTarget = Math.max(1, Number(pg.targetCount || rules.goalTargetCount) || 5);
          if (pg.type === 'collect_n' && state.collectedCount >= collectGoalTarget) {
            applyLevelCompleteRewards('Собрано нужное число предметов (' + collectGoalTarget + ')!');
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
          var hitBox = getObstacleHitbox(ob, ox);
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
            var eBox = getEnemyHitbox(en, ex);
            if (
              playerBox.x < eBox.x + eBox.w &&
              playerBox.x + playerBox.w > eBox.x &&
              playerBox.y < eBox.y + eBox.h &&
              playerBox.y + playerBox.h > eBox.y
            ) {
              state.damageTaken += 1;
              state.invulnTimer = 1.1;
              audio.playSfx('obstacle_hit');
              if (en.effect === 'lose_points') {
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
      }

      // Finish line check (never complete early on collect_and_portal if items remain!)
      if (state.scrollX >= state.levelLength && state.mode === 'playing') {
        var portalTargetCount = Math.max(1, Number(pg.targetCount || rules.goalTargetCount) || 5);
        if (pg.type === 'collect_and_portal' && state.collectedCount < portalTargetCount) {
          var colRefs = (lvl.collectibleRefs && lvl.collectibleRefs.length) ? lvl.collectibleRefs : ['preset:col:forest-berry'];
          var extStart = state.levelLength;
          state.levelLength += 520;
          state.items.push({
            x: extStart + 220,
            y: GROUND_Y - 90,
            w: 44,
            h: 44,
            ref: colRefs[0],
            collected: false,
            effect: inferCollectibleEffect(colRefs[0], lvl.collectibleEffect),
            points: lvl.collectiblePoints || 1,
            isRare: false
          });
          state.items.push({
            x: extStart + 380,
            y: GROUND_Y - 120,
            w: 44,
            h: 44,
            ref: colRefs[colRefs.length > 1 ? 1 : 0],
            collected: false,
            effect: inferCollectibleEffect(colRefs[colRefs.length > 1 ? 1 : 0], lvl.collectibleEffect),
            points: lvl.collectiblePoints || 1,
            isRare: false
          });
          notifyState();
          return;
        }

        applyLevelCompleteRewards(
          pg.type === 'collect_and_portal'
            ? 'Предметы собраны и портал достигнут!'
            : 'Портал достигнут!'
        );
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

    var BRIGHTNESS_ALPHA_MAP = { natural: 0, light: 0.1, lighter: 0.18 };
    function resolveBrightnessAlpha(val) {
      if (!val) return BRIGHTNESS_ALPHA_MAP.light;
      return typeof BRIGHTNESS_ALPHA_MAP[val] === 'number' ? BRIGHTNESS_ALPHA_MAP[val] : BRIGHTNESS_ALPHA_MAP.light;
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
    function getSpriteContentBounds(img) {
      if (!img) return null;
      if (spriteBoundsCache && spriteBoundsCache.has(img)) {
        return spriteBoundsCache.get(img);
      }
      var w = Math.max(1, img.naturalWidth || 1);
      var h = Math.max(1, img.naturalHeight || 1);
      var fallback = { x: 0, y: 0, w: w, h: h };
      if (typeof document === 'undefined' || !document.createElement) return fallback;
      try {
        var sampleScale = Math.min(1, 160 / Math.max(w, h));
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
        for (var y = 0; y < sh; y++) {
          for (var x = 0; x < sw; x++) {
            if (data[(y * sw + x) * 4 + 3] > 80) {
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX < minX || maxY < minY) {
          if (spriteBoundsCache) spriteBoundsCache.set(img, fallback);
          return fallback;
        }
        var res = {
          x: Math.floor(minX / sampleScale),
          y: Math.floor(minY / sampleScale),
          w: Math.max(1, Math.ceil((maxX - minX + 1) / sampleScale)),
          h: Math.max(1, Math.ceil((maxY - minY + 1) / sampleScale))
        };
        if (spriteBoundsCache) spriteBoundsCache.set(img, res);
        return res;
      } catch (e) {
        if (spriteBoundsCache) spriteBoundsCache.set(img, fallback);
        return fallback;
      }
    }

    function computeProportionalSpriteRect(srcW, srcH, bounds, maxW, targetH, centerX, groundY) {
      var safeSrcW = Math.max(1, srcW || 1);
      var safeSrcH = Math.max(1, srcH || 1);
      var b = (bounds && bounds.w > 0 && bounds.h > 0) ? bounds : { x: 0, y: 0, w: safeSrcW, h: safeSrcH };
      var scale = Math.min(Math.max(8, maxW) / Math.max(1, b.w), Math.max(8, targetH) / Math.max(1, b.h));
      return {
        x: centerX - (b.x + b.w * 0.5) * scale,
        y: groundY - (b.y + b.h) * scale,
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
      for (var li = 0; li < loadedImgs.length; li++) {
        var b = getSpriteContentBounds(loadedImgs[li]);
        if (!b) continue;
        if (b.x < minX) minX = b.x;
        if (b.y < minY) minY = b.y;
        if (b.x + b.w > maxX) maxX = b.x + b.w;
        if (b.y + b.h > maxY) maxY = b.y + b.h;
      }
      if (maxX <= minX || maxY <= minY) return null;
      var unified = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
      unifiedRunBoundsCache[cacheKey] = unified;
      return unified;
    }

    function drawObjectContain(img, x, y, boxW, boxH, anchorBottom) {
      var sb = getSpriteContentBounds(img);
      var sx = sb ? sb.x : 0;
      var sy = sb ? sb.y : 0;
      var natW = Math.max(1, (sb && sb.w) || img.naturalWidth || boxW);
      var natH = Math.max(1, (sb && sb.h) || img.naturalHeight || boxH);
      var scale = Math.min(boxW / natW, boxH / natH);
      var dw = natW * scale;
      var dh = natH * scale;
      var dx = x + (boxW - dw) / 2;
      var dy = anchorBottom ? (y + boxH - dh) : (y + (boxH - dh) / 2);
      ctx.drawImage(img, sx, sy, natW, natH, dx, dy, dw, dh);
    }

    function drawModularSolidTile(x, y, w, h, ref, neighbors) {
      if (!ref || ref.indexOf('preset:tile:') !== 0) return false;
      var raw = ref.slice('preset:tile:'.length);
      var key = raw === 'forest-grass-top' ? 'grass' : raw === 'forest-dirt-fill' ? 'dirt' : raw;
      var valid = key === 'grass' || key === 'dirt' || key === 'stone' || key === 'ice' || key === 'wood' ||
        key === 'plat-small' || key === 'plat-medium' || key === 'plat-long' || key === 'plat-steps' || key === 'plat-floating';
      if (!valid) return false;

      var rw = w + 0.6;
      var rh = h + 0.6;
      var hasTop = Boolean(neighbors.top);
      var hasBottom = Boolean(neighbors.bottom);
      var hasLeft = Boolean(neighbors.left);
      var hasRight = Boolean(neighbors.right);

      ctx.save();
      if (key === 'grass' || key === 'dirt') {
        ctx.fillStyle = '#6D452B';
        ctx.fillRect(x, y, rw, rh);
        ctx.fillStyle = '#57351F';
        ctx.fillRect(x + w * 0.14, y + h * 0.48, Math.max(2, w * 0.18), Math.max(2, h * 0.1));
        ctx.fillRect(x + w * 0.62, y + h * 0.68, Math.max(2, w * 0.2), Math.max(2, h * 0.11));
        ctx.fillStyle = '#865839';
        ctx.fillRect(x + w * 0.36, y + h * 0.56, Math.max(2, w * 0.14), Math.max(2, h * 0.08));
        ctx.fillRect(x + w * 0.72, y + h * 0.38, Math.max(2, w * 0.12), Math.max(2, h * 0.08));
        if (key === 'grass' && !hasTop) {
          var grassH = Math.max(6, Math.round(h * 0.25));
          ctx.fillStyle = '#47A83B';
          ctx.fillRect(x, y, rw, grassH);
          ctx.fillStyle = '#73DA53';
          ctx.fillRect(x, y, rw, Math.max(2, Math.round(h * 0.08)));
          ctx.fillStyle = '#3B8E31';
          ctx.fillRect(x + w * 0.08, y + grassH - 1, Math.max(2, w * 0.22), Math.max(2, h * 0.08));
          ctx.fillRect(x + w * 0.54, y + grassH - 1, Math.max(2, w * 0.28), Math.max(2, h * 0.1));
          ctx.fillRect(x + w * 0.86, y + grassH - 1, Math.max(2, w * 0.14), Math.max(2, h * 0.06));
        } else if (key === 'dirt' && !hasTop) {
          ctx.fillStyle = '#8B5D3E';
          ctx.fillRect(x, y, rw, Math.max(3, Math.round(h * 0.14)));
        }
        if (!hasLeft) { ctx.fillStyle = 'rgba(32,18,10,0.26)'; ctx.fillRect(x, y, 2, rh); }
        if (!hasRight) { ctx.fillStyle = 'rgba(32,18,10,0.26)'; ctx.fillRect(x + w - 2, y, 2, rh); }
        if (!hasBottom) { ctx.fillStyle = 'rgba(32,18,10,0.35)'; ctx.fillRect(x, y + h - 3, rw, 3); }
      } else if (key === 'stone' || key === 'plat-steps') {
        ctx.fillStyle = '#505E70';
        ctx.fillRect(x, y, rw, rh);
        ctx.fillStyle = '#68788C';
        ctx.fillRect(x + 1, y + 2, w * 0.46, h * 0.42);
        ctx.fillRect(x + w * 0.52, y + 2, w * 0.46, h * 0.42);
        ctx.fillRect(x + 1, y + h * 0.5, w * 0.64, h * 0.44);
        ctx.fillRect(x + w * 0.69, y + h * 0.5, w * 0.29, h * 0.44);
        if (!hasTop) {
          ctx.fillStyle = '#94A3B8';
          ctx.fillRect(x, y, rw, Math.max(3, Math.round(h * 0.12)));
          if (key === 'plat-steps') {
            ctx.fillStyle = '#CBD5E1';
            ctx.fillRect(x, y, w * 0.5, Math.max(3, Math.round(h * 0.16)));
          }
        }
        if (!hasBottom) { ctx.fillStyle = '#334155'; ctx.fillRect(x, y + h - 3, rw, 3); }
      } else if (key === 'ice') {
        ctx.fillStyle = '#29A8E8';
        ctx.fillRect(x, y, rw, rh);
        ctx.fillStyle = '#56CBF9';
        ctx.fillRect(x + (hasLeft ? 0 : 2), y + (hasTop ? 0 : 2), w - (hasLeft ? 0 : 2) - (hasRight ? 0 : 2), h * 0.62);
        ctx.fillStyle = 'rgba(255,255,255,0.34)';
        ctx.beginPath();
        ctx.moveTo(x + w * 0.16, y + h * 0.22);
        ctx.lineTo(x + w * 0.44, y + h * 0.22);
        ctx.lineTo(x + w * 0.26, y + h * 0.78);
        ctx.lineTo(x + w * 0.08, y + h * 0.78);
        ctx.closePath();
        ctx.fill();
        if (!hasTop) { ctx.fillStyle = '#E0F7FF'; ctx.fillRect(x, y, rw, Math.max(4, Math.round(h * 0.18))); }
        if (!hasBottom) { ctx.fillStyle = '#0369A1'; ctx.fillRect(x, y + h - 3, rw, 3); }
      } else if (key === 'wood' || key === 'plat-long') {
        var beamH = key === 'plat-long' ? Math.round(h * 0.72) : rh;
        ctx.fillStyle = '#9C5B28';
        ctx.fillRect(x, y, rw, beamH);
        ctx.fillStyle = '#BA7338';
        ctx.fillRect(x, y + 2, rw, Math.round(beamH * 0.36));
        ctx.fillStyle = '#7C441A';
        ctx.fillRect(x, y + Math.round(beamH * 0.42), rw, 2);
        ctx.fillRect(x, y + beamH - 3, rw, 3);
        ctx.fillStyle = '#E0A165';
        ctx.fillRect(x, y, rw, Math.max(3, Math.round(h * 0.1)));
        ctx.fillStyle = '#4A2810';
        ctx.fillRect(x + w * 0.14, y + Math.round(beamH * 0.2), 3, 3);
        ctx.fillRect(x + w * 0.8, y + Math.round(beamH * 0.2), 3, 3);
      } else if (key === 'plat-small') {
        ctx.fillStyle = '#B8541A';
        ctx.fillRect(x, y, rw, rh);
        ctx.fillStyle = '#D96B27';
        ctx.fillRect(x + 2, y + 2, w * 0.44, h * 0.4);
        ctx.fillRect(x + w * 0.5, y + 2, w * 0.46, h * 0.4);
        ctx.fillRect(x + 2, y + h * 0.48, w * 0.26, h * 0.44);
        ctx.fillRect(x + w * 0.34, y + h * 0.48, w * 0.36, h * 0.44);
        ctx.fillRect(x + w * 0.76, y + h * 0.48, w * 0.2, h * 0.44);
        ctx.fillStyle = '#F2994A';
        ctx.fillRect(x, y, rw, Math.max(2, Math.round(h * 0.09)));
        ctx.fillStyle = '#7A320C';
        ctx.fillRect(x, y + h - 3, rw, 3);
      } else if (key === 'plat-medium') {
        var platH = Math.round(h * 0.74);
        ctx.fillStyle = '#57534E';
        ctx.fillRect(x, y, rw, platH);
        ctx.fillStyle = '#4CA644';
        ctx.fillRect(x, y, rw, Math.max(5, Math.round(h * 0.22)));
        ctx.fillStyle = '#73DA53';
        ctx.fillRect(x, y, rw, Math.max(2, Math.round(h * 0.08)));
        ctx.fillStyle = '#292524';
        ctx.fillRect(x, y + platH - 3, rw, 3);
      } else if (key === 'plat-floating') {
        var floatH = Math.round(h * 0.78);
        ctx.fillStyle = '#524B44';
        ctx.fillRect(x, y, rw, floatH);
        ctx.fillStyle = '#6D452B';
        ctx.fillRect(x, y + Math.round(h * 0.16), rw, Math.round(h * 0.36));
        ctx.fillStyle = '#47A83B';
        ctx.fillRect(x, y, rw, Math.max(6, Math.round(h * 0.24)));
        ctx.fillStyle = '#73DA53';
        ctx.fillRect(x, y, rw, Math.max(2, Math.round(h * 0.08)));
        ctx.fillStyle = '#332E2A';
        ctx.fillRect(x, y + floatH - 3, rw, 3);
      }
      ctx.restore();
      return true;
    }

    function computeMirroredBgTiles(bgOffset, natW, natH) {
      var tileW = Math.max(W, Math.round((H * Math.max(1, natW)) / Math.max(1, natH)));
      var safeOffset = Math.max(0, bgOffset || 0);
      var firstTileIdx = Math.floor(safeOffset / tileW);
      var localOx = safeOffset - firstTileIdx * tileW;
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
        if (cfgOpts.mirrorScroll) {
          var tiles = computeMirroredBgTiles(state.bgOffset, bgImg.naturalWidth, bgImg.naturalHeight);
          for (var ti = 0; ti < tiles.length; ti++) {
            var tile = tiles[ti];
            if (tile.mirrored) {
              ctx.save();
              ctx.translate(tile.x + tile.w, 0);
              ctx.scale(-1, 1);
              ctx.drawImage(bgImg, 0, 0, tile.w, H);
              ctx.restore();
            } else {
              ctx.drawImage(bgImg, tile.x, 0, tile.w, H);
            }
          }
        } else {
          var crop = computeCoverDrawRect(bgImg.naturalWidth, bgImg.naturalHeight, W, H);
          ctx.drawImage(bgImg, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, W, H);
        }
        if (cfgOpts.applyBrightness) {
          var veilAlpha = resolveBrightnessAlpha(projectConfig.startScreen && projectConfig.startScreen.backgroundBrightness);
          if (veilAlpha > 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, ' + veilAlpha + ')';
            ctx.fillRect(0, 0, W, H);
          }
        }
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
      var hasAnyScene = hasArtworkRef
        ? drawBackground(sc.startScreenArtworkRef, { mirrorScroll: false, applyBrightness: false, strictArtwork: true })
        : drawBackground(sc.backgroundRef || currentLevel().backgroundRef, { mirrorScroll: false, applyBrightness: true });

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
          ctx.drawImage(idlePose, heroRect.x, heroRect.y, heroRect.w, heroRect.h);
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
      drawBackground(lvl.backgroundRef, { mirrorScroll: true, applyBrightness: true, neutralTestMode: isNeutralTest });

      if (isPlat) {
        // Decorative tiles behind solids
        for (var di = 0; di < state.decorTiles.length; di++) {
          var dtile = state.decorTiles[di];
          var dx = dtile.x - state.scrollX;
          if (dx < -dtile.w - 20 || dx > W + 20) continue;
          var dImg = getImg(dtile.ref);
          if (dImg && dImg.complete && dImg.naturalWidth > 0) {
            drawObjectContain(dImg, dx, dtile.y, dtile.w, dtile.h, true);
          }
        }

        // Solid terrain & platform tiles
        for (var ti = 0; ti < state.solidTiles.length; ti++) {
          var stile = state.solidTiles[ti];
          var tx = stile.x - state.scrollX;
          if (tx < -stile.w - 10 || tx > W + 10) continue;
          if (isNeutralTest || stile.ref.indexOf('neutral:') === 0) {
            ctx.fillStyle = stile.row === 10 ? '#DCE8E5' : '#CFDFDC';
            ctx.fillRect(tx, stile.y, stile.w + 0.6, stile.h + 0.6);
            if (!state.solidMap[stile.col + ',' + (stile.row - 1)]) {
              ctx.fillStyle = '#20B5A7';
              ctx.fillRect(tx, stile.y, stile.w + 0.6, 5);
              ctx.fillStyle = 'rgba(38, 61, 69, 0.14)';
              ctx.fillRect(tx, stile.y + 12, 2, 10);
            }
            continue;
          }
          var tileNeighbors = {
            top: Boolean(state.solidMap[stile.col + ',' + (stile.row - 1)]),
            bottom: Boolean(state.solidMap[stile.col + ',' + (stile.row + 1)]),
            left: Boolean(state.solidMap[(stile.col - 1) + ',' + stile.row]),
            right: Boolean(state.solidMap[(stile.col + 1) + ',' + stile.row])
          };
          if (drawModularSolidTile(tx, stile.y, stile.w, stile.h, stile.ref, tileNeighbors)) {
            continue;
          }
          var sImg = getImg(stile.ref);
          if (sImg && sImg.complete && sImg.naturalWidth > 0) {
            var sb = getSpriteContentBounds(sImg);
            if (sb && sb.w > 0 && sb.h > 0) {
              ctx.drawImage(sImg, sb.x, sb.y, sb.w, sb.h, tx, stile.y, stile.w + 0.6, stile.h + 0.6);
            } else {
              ctx.drawImage(sImg, tx, stile.y, stile.w + 0.6, stile.h + 0.6);
            }
          } else {
            ctx.fillStyle = stile.category === 'platform'
              ? (lvl.groundAccentColor || '#66B05E')
              : (lvl.groundColor || '#3E6B48');
            ctx.fillRect(tx, stile.y, stile.w + 0.6, stile.h + 0.6);
            if (!state.solidMap[stile.col + ',' + (stile.row - 1)]) {
              ctx.fillStyle = lvl.groundAccentColor || '#66B05E';
              ctx.fillRect(tx, stile.y, stile.w + 0.6, 6);
            }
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
            var cg = ctx.createRadialGradient(cpx + cp.w / 2, cp.y + cp.h * 0.5, 4, cpx + cp.w / 2, cp.y + cp.h * 0.5, 34);
            cg.addColorStop(0, 'rgba(32, 181, 167, 0.45)');
            cg.addColorStop(1, 'rgba(32, 181, 167, 0)');
            ctx.fillStyle = cg;
            ctx.beginPath();
            ctx.arc(cpx + cp.w / 2, cp.y + cp.h * 0.5, 34, 0, Math.PI * 2);
            ctx.fill();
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
        }

        // Platformer portal
        if (state.portalBox) {
          var finishPx = state.portalBox.drawX - state.scrollX;
          var pFootY = state.portalBox.footY;
          if (finishPx > -160 && finishPx < W + 160) {
            var platPortalImg = lvl.portalRef ? getImg(lvl.portalRef) : null;
            ctx.save();
            var pAuraR = 62 + Math.sin(state.runTimer * 4) * 6;
            var pAuraG = ctx.createRadialGradient(finishPx + state.tileSize * 0.5, pFootY - 62, 10, finishPx + state.tileSize * 0.5, pFootY - 62, pAuraR);
            pAuraG.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
            pAuraG.addColorStop(1, 'rgba(32, 181, 167, 0)');
            ctx.fillStyle = pAuraG;
            ctx.beginPath();
            ctx.arc(finishPx + state.tileSize * 0.5, pFootY - 62, pAuraR, 0, Math.PI * 2);
            ctx.fill();
            if (platPortalImg && platPortalImg.complete && platPortalImg.naturalWidth > 0) {
              drawObjectContain(platPortalImg, finishPx - 28, pFootY - 126, 102, 126, true);
            } else {
              ctx.fillStyle = '#F3C54A';
              ctx.beginPath();
              ctx.ellipse(finishPx + state.tileSize * 0.5, pFootY - 58, 30, 58, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#20B5A7';
              ctx.beginPath();
              ctx.ellipse(finishPx + state.tileSize * 0.5, pFootY - 58, 18, 42, 0, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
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
          if (portalImg && portalImg.complete && portalImg.naturalWidth > 0) {
            ctx.save();
            var auraR = 72 + Math.sin(state.runTimer * 4) * 6;
            var auraG = ctx.createRadialGradient(finishX + 40, GROUND_Y - 72, 10, finishX + 40, GROUND_Y - 72, auraR);
            auraG.addColorStop(0, 'rgba(253, 224, 71, 0.45)');
            auraG.addColorStop(1, 'rgba(32, 181, 167, 0)');
            ctx.fillStyle = auraG;
            ctx.beginPath();
            ctx.arc(finishX + 40, GROUND_Y - 72, auraR, 0, Math.PI * 2);
            ctx.fill();
            drawObjectContain(portalImg, finishX - 24, GROUND_Y - 148, 132, 148, true);
            ctx.restore();
          } else {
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
        }
      }

      // Collectibles (proportional contain)
      for (var i = 0; i < state.items.length; i++) {
        var it = state.items[i];
        if (it.collected) continue;
        var sx = worldToScreenX(it.x);
        if (sx < -60 || sx > W + 60) continue;
        var bob = Math.sin(state.runTimer * 5 + i) * 5;
        var img = getImg(it.ref);
        if (img && img.complete && img.naturalWidth > 0) {
          drawObjectContain(img, sx, it.y + bob, it.w, it.h, false);
        } else {
          ctx.fillStyle = '#F3C54A';
          ctx.beginPath();
          ctx.arc(sx + it.w / 2, it.y + it.h / 2 + bob, 18, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Obstacles (proportional contain anchored bottom)
      for (var j = 0; j < state.obstacles.length; j++) {
        var ob = state.obstacles[j];
        var ox = worldToScreenX(ob.x);
        if (ox < -80 || ox > W + 80) continue;
        var oImg = getImg(ob.ref);
        if (oImg && oImg.complete && oImg.naturalWidth > 0) {
          drawObjectContain(oImg, ox, ob.y, ob.w, ob.h, true);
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

      // Enemies (proportional contain anchored bottom)
      for (var k = 0; k < state.enemies.length; k++) {
        var en = state.enemies[k];
        var ex = worldToScreenX(en.x);
        if (ex < -90 || ex > W + 90) continue;
        var eImg = getImg(en.ref);
        if (eImg && eImg.complete && eImg.naturalWidth > 0) {
          drawObjectContain(eImg, ex, en.y, en.w, en.h, true);
        } else {
          ctx.fillStyle = '#9679DD';
          ctx.beginPath();
          ctx.arc(ex + en.w / 2, en.y + en.h / 2, en.w / 2, 0, Math.PI * 2);
          ctx.fill();
        }
        if (showHitboxes) {
          var dbgEnBox = getEnemyHitbox(en, ex);
          ctx.strokeStyle = 'rgba(150, 121, 221, 0.95)';
          ctx.lineWidth = 2;
          ctx.strokeRect(dbgEnBox.x, dbgEnBox.y, dbgEnBox.w, dbgEnBox.h);
        }
      }

      // Character animation state machine (Idle, Run, Jump, Fall, Land) + unified scaling + horizontal flip
      var charCfg = projectConfig.character || {};
      var charPoses = charCfg.poses || {};
      var motionMeta = charCfg.motionVideoMeta || {};
      var idleFrames = (charCfg.idleFrames && charCfg.idleFrames.length) ? charCfg.idleFrames : null;
      var runFrames = (charCfg.runFrames && charCfg.runFrames.length) ? charCfg.runFrames : null;
      var jumpFrames = (charCfg.jumpFrames && charCfg.jumpFrames.length) ? charCfg.jumpFrames : null;
      var fallFrames = (charCfg.fallFrames && charCfg.fallFrames.length) ? charCfg.fallFrames : null;
      var metrics = getActiveSpriteMetrics(lvl);
      var pMaxW = metrics.pMaxW;
      var pTargetH = metrics.pTargetH;
      var charScale = charCfg.scale || 1;
      var isMovingHoriz = !isPlat || Math.abs(state.playerVx) > 18;
      var animClock = isPlat ? state.moveAnimTimer : state.runTimer;
      var airClock = state.airAnimTimer || 0;
      var animState = !state.isGrounded
        ? (state.playerVy < 0 ? 'jump' : 'fall')
        : (isPlat
            ? (isMovingHoriz ? 'run' : (state.landTimer > 0 ? 'land' : 'idle'))
            : (state.landTimer > 0 ? 'land' : 'run'));
      state.animState = animState;

      function pickLoadedSequenceFrame(frames, clockSec, fpsVal, clampToEnd) {
        if (!frames || !frames.length) return { ref: '', img: null, sequence: null };
        var safeFps = clampNum(fpsVal || 9, 3, 20);
        var rawIdx = Math.floor(Math.max(0, clockSec) * safeFps);
        var idx = clampToEnd ? Math.min(frames.length - 1, rawIdx) : (rawIdx % frames.length);
        var ref = frames[idx];
        var img = getImg(ref);
        if (img && img.complete && img.naturalWidth > 0) {
          return { ref: ref, img: img, sequence: frames.length >= 2 ? frames : null };
        }
        for (var pf = 0; pf < frames.length; pf++) {
          getImg(frames[pf]);
        }
        return { ref: '', img: null, sequence: null };
      }

      var poseKey = 'idle';
      var poseRef = '';
      var pImg = null;
      var activeSequence = null;
      var multiRunActive = false;

      if (animState === 'jump') {
        poseKey = 'jump';
        var jumpFps = (motionMeta.jump && motionMeta.jump.fps) || 9;
        var jumpClampToEnd = Boolean(jumpFrames && jumpFrames.length > 2);
        var jumpPick = pickLoadedSequenceFrame(jumpFrames, airClock, jumpFps, jumpClampToEnd);
        if (jumpPick.img) {
          poseRef = jumpPick.ref;
          pImg = jumpPick.img;
          activeSequence = jumpPick.sequence;
        } else {
          poseRef = charPoses.jump || charPoses.idle;
          pImg = getImg(poseRef);
        }
      } else if (animState === 'fall') {
        poseKey = 'fall';
        var fallFps = (motionMeta.fall && motionMeta.fall.fps) || 8;
        var fallPick = pickLoadedSequenceFrame(fallFrames, airClock, fallFps, false);
        if (fallPick.img) {
          poseRef = fallPick.ref;
          pImg = fallPick.img;
          activeSequence = fallPick.sequence;
        } else if (charPoses.fall) {
          poseRef = charPoses.fall;
          pImg = getImg(poseRef);
        } else {
          var fallbackJumpPick = pickLoadedSequenceFrame(jumpFrames, airClock, 8, Boolean(jumpFrames && jumpFrames.length > 2));
          if (fallbackJumpPick.img) {
            poseRef = fallbackJumpPick.ref;
            pImg = fallbackJumpPick.img;
            activeSequence = fallbackJumpPick.sequence;
          } else {
            poseRef = charPoses.jump || charPoses.idle;
            pImg = getImg(poseRef);
          }
        }
      } else if (animState === 'land') {
        poseKey = 'land';
        if (fallFrames && fallFrames.length) {
          var lastFallRef = fallFrames[fallFrames.length - 1];
          var lastFallImg = getImg(lastFallRef);
          if (lastFallImg && lastFallImg.complete && lastFallImg.naturalWidth > 0) {
            poseRef = lastFallRef;
            pImg = lastFallImg;
            activeSequence = fallFrames.length >= 2 ? fallFrames : null;
          }
        }
        if (!pImg) {
          var idleLandPick = pickLoadedSequenceFrame(idleFrames, state.runTimer, (motionMeta.idle && motionMeta.idle.fps) || 6, false);
          if (idleLandPick.img) {
            poseRef = idleLandPick.ref;
            pImg = idleLandPick.img;
            activeSequence = idleLandPick.sequence;
          } else {
            poseRef = charPoses.fall || charPoses.idle;
            pImg = getImg(poseRef);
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
        } else {
          poseRef = charPoses.idle;
          pImg = getImg(poseRef);
        }
      } else {
        poseKey = 'run';
        var configuredRunFps = (isPlat && lvl.tilemap && lvl.tilemap.animFps)
          || (motionMeta.run && motionMeta.run.fps)
          || (charCfg.runVideoMeta && charCfg.runVideoMeta.fps)
          || 10;
        var runPick = pickLoadedSequenceFrame(runFrames, animClock, configuredRunFps, false);
        if (runPick.img && runFrames && runFrames.length >= 1) {
          poseRef = runPick.ref;
          pImg = runPick.img;
          activeSequence = runFrames.length >= 2 ? runFrames : null;
          multiRunActive = runFrames.length >= 2;
        } else {
          poseKey = Math.floor(animClock * 7) % 2 === 0 ? 'runA' : 'runB';
          poseRef = charPoses[poseKey] || charPoses.idle;
          pImg = getImg(poseRef);
        }
      }

      var heroScreenX = isPlat ? worldToScreenX(state.playerX) : PLAYER_X;
      var blinkSkip = state.invulnTimer > 0 && Math.floor(state.invulnTimer * 14) % 2 === 0;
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
        var playerFootY = state.playerY + (charCfg.baselineOffset || 0) - fallbackBob;
        var tiltAngle = 0;
        if (!state.isGrounded && poseRef === charPoses.idle) {
          tiltAngle = animState === 'jump' ? -0.09 : 0.08;
        }
        var landSquashY = animState === 'land' ? 0.94 : 1;

        if (state.facing === -1) {
          ctx.translate(heroScreenX, 0);
          ctx.scale(-1, 1);
          ctx.translate(-heroScreenX, 0);
        }

        if (pImg && pImg.complete && pImg.naturalWidth > 0) {
          var pBounds = activeSequence
            ? (getRunFramesUnifiedBounds(activeSequence, pImg.naturalWidth, pImg.naturalHeight) || getSpriteContentBounds(pImg))
            : getSpriteContentBounds(pImg);
          var pRect = computeProportionalSpriteRect(
            pImg.naturalWidth,
            pImg.naturalHeight,
            pBounds,
            pMaxW,
            pTargetH,
            heroScreenX,
            playerFootY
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
          ctx.drawImage(pImg, pRect.x, pRect.y, pRect.w, pRect.h);
        } else {
          var drawY = playerFootY - pTargetH;
          var pW = 92 * charScale;
          if (tiltAngle !== 0) {
            ctx.translate(heroScreenX, drawY + pTargetH * 0.55);
            ctx.rotate(tiltAngle);
            ctx.translate(-heroScreenX, -(drawY + pTargetH * 0.55));
          }
          ctx.fillStyle = '#20B5A7';
          ctx.fillRect(heroScreenX - pW * 0.3, drawY + 12, pW * 0.6, pTargetH - 12);
        }
        ctx.restore();
      }

      if (showHitboxes) {
        var dbgPlayerBox = getPlayerHitbox();
        var dbgPx = isPlat ? (dbgPlayerBox.x - state.scrollX) : dbgPlayerBox.x;
        ctx.strokeStyle = 'rgba(32, 181, 167, 0.95)';
        ctx.lineWidth = 2;
        ctx.strokeRect(dbgPx, dbgPlayerBox.y, dbgPlayerBox.w, dbgPlayerBox.h);
      }

      // Top HUD inside canvas (minimal state badge in neutralTestMode, full HUD in real levels)
      if (isNeutralTest) {
        var stateLabel = animState === 'run'
          ? 'Бег (Run)'
          : animState === 'jump'
            ? 'Прыжок (Jump)'
            : animState === 'fall'
              ? 'Падение (Fall)'
              : 'Поза покоя (Idle)';
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(16, 14, 248, 36);
        ctx.strokeStyle = 'rgba(32, 181, 167, 0.35)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(16, 14, 248, 36);
        ctx.fillStyle = '#1F373F';
        ctx.font = '800 14px Onest, sans-serif';
        ctx.fillText('Движение: ' + stateLabel, 28, 37);
        ctx.restore();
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
      }

      if (state.portalHintTimer > 0) {
        ctx.fillStyle = 'rgba(243, 197, 74, 0.95)';
        ctx.fillRect(W / 2 - 155, 62, 310, 34);
        ctx.fillStyle = '#263D45';
        ctx.font = '800 13px Onest, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Собери нужные предметы для портала!', W / 2, 84);
        ctx.textAlign = 'left';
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
    notifyAssetStatus();
    rafId = requestAnimationFrame(render);

    return {
      startGame: startGame,
      returnToMenu: returnToMenu,
      nextLevel: nextLevel,
      jump: triggerJump,
      setControl: setControl,
      respawnAtCheckpoint: respawnAtCheckpoint,
      togglePause: togglePause,
      setShowHitboxes: function(val) { showHitboxes = val; },
      updateConfig: function(nextCfg, nextAssetUrls, nextCustomAudio) {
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
        audio.setConfig(nextCfg.audio, nextCustomAudio);
        if (state.levelIndex >= projectConfig.levels.length) {
          state.levelIndex = Math.max(0, projectConfig.levels.length - 1);
        }
        if (state.mode !== 'playing' || prevLevelCount !== projectConfig.levels.length) {
          buildLevelEntities(currentLevel());
        }
        notifyState();
        notifyAssetStatus();
      },
      reloadAssets: function() {
        imageCache = {};
        lastAssetStatusJson = '';
        notifyAssetStatus();
      },
      getAssetStatus: function() {
        return computeAssetStatus();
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
