/* ==========================================================================
   PRISMA · 折光弹球局 — Main Game Controller, Loop, Input & HUD Sync
   Bridges Physics, Renderer, Stages, Relics, and Web Audio for PC + Mobile.
   ========================================================================== */

(function (global) {
  'use strict';

  const PRISMA = global.PRISMA;
  const P = PRISMA.Physics;
  const MAX_ACTIVE_BALLS = 14;
  const STORAGE_BEST_SCORE = 'prisma_best_score_v1';
  const STORAGE_BEST_STAGE = 'prisma_best_stage_v1';

  const $ = (id) => document.getElementById(id);

  class PrismaGame {
    constructor() {
      this.canvas = $('game-canvas');
      this.audio = new PRISMA.SoundEngine();
      this.relics = new PRISMA.RelicManager();
      this.renderer = new PRISMA.Renderer(this.canvas);

      // Persistent records
      this.bestScore = this._loadInt(STORAGE_BEST_SCORE, 0);
      this.bestStage = this._loadInt(STORAGE_BEST_STAGE, 1);

      // Core state
      this.mode = 'title'; // 'title' | 'aiming' | 'firing' | 'resolving' | 'finale' | 'draft' | 'gameover'
      this.elapsed = 0;
      this.lastFrame = 0;
      this.timeScale = 1;
      this.slowMoTimer = 0;

      // Run metrics
      this.stageNum = 1;
      this.stageName = '晶格序曲';
      this.stageSub = '';
      this.score = 0;
      this.displayScore = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.totalPegsHit = 0;
      this.orbsLeft = 10;
      this.maxOrbsDisplay = 10;
      this.totalGold = 0;
      this.remainingGold = 0;

      // Fever / Overdrive
      this.feverGauge = 0; // 0..100
      this.feverTimer = 0;
      this.feverMaxTime = 10;

      // Phoenix shield & Pulse Blast
      this.phoenixCharges = 0;
      this.pulseCooldown = 0;
      this.pulseMaxCooldown = 4.0;

      // Entities & VFX
      this.pegs = [];
      this.balls = [];
      this.pendingVolley = [];
      this.particles = [];
      this.shockwaves = [];
      this.bolts = [];
      this.floatTexts = [];
      this.wallFlashes = [];

      // Aiming & Catcher
      this.aimAngle = Math.PI * 0.5;
      this.launcherRecoil = 0;
      this.trajectory = null;
      this.catcher = {
        x: P.BOARD_W / 2,
        y: P.CATCHER_Y,
        width: 108,
        flash: 0,
        manualTimer: 0,
        patrolPhase: 0
      };

      // Camera juice
      this.shake = 0;
      this.screenFlash = 0;
      this.screenFlashColor = '#ffffff';

      // Resolution / Finale timers
      this.resolveQueue = [];
      this.resolveTimer = 0;
      this.finaleTimer = 0;
      this.bannerTimer = null;

      // Input state
      this.keys = { left: false, right: false };
      this.touchAiming = false;
      this.touchCatcherDragging = false;
      this.activePointerId = null;

      this._bindDOM();
      this._syncMuteUI();
      this._refreshTitleRecords();
      this._loadShowcase();
      this._updateHUD();

      window.addEventListener('resize', () => this.renderer.resize());
      this.lastFrame = performance.now();
      requestAnimationFrame((ts) => this._loop(ts));
    }

    _loadInt(key, fallback) {
      try {
        const v = parseInt(localStorage.getItem(key), 10);
        return Number.isFinite(v) ? v : fallback;
      } catch (_) {
        return fallback;
      }
    }

    _saveRecords() {
      let isNewRecord = false;
      if (this.score > this.bestScore) {
        this.bestScore = this.score;
        isNewRecord = true;
        try { localStorage.setItem(STORAGE_BEST_SCORE, String(this.bestScore)); } catch (_) {}
      }
      if (this.stageNum > this.bestStage) {
        this.bestStage = this.stageNum;
        try { localStorage.setItem(STORAGE_BEST_STAGE, String(this.bestStage)); } catch (_) {}
      }
      return isNewRecord;
    }

    _loadShowcase() {
      this.pegs = PRISMA.generateShowcaseStage();
      this.balls = [];
      this.particles = [];
      this.shockwaves = [];
      this.bolts = [];
      this.floatTexts = [];
      this.wallFlashes = [];
      this.mode = 'title';
      this.feverTimer = 0;
      this.feverGauge = 0;
      this._setFeverVisuals(false);
    }

    // ==================== RUN & STAGE LIFECYCLE ====================
    startNewRun() {
      this.audio.init();
      this.audio.playUiClick();

      this.relics.reset();
      this.stageNum = 1;
      this.score = 0;
      this.displayScore = 0;
      this.combo = 0;
      this.maxCombo = 0;
      this.totalPegsHit = 0;
      this.orbsLeft = 10;
      this.maxOrbsDisplay = 10;
      this.feverGauge = 0;
      this.feverTimer = 0;
      this._setFeverVisuals(false);

      this._hideAllOverlays();
      this._loadStage(1);
      this._renderRelicLists();
      this._updateHUD();
    }

    _loadStage(num) {
      const data = PRISMA.generateStage(num);
      const stats = this.relics.getStats();

      this.stageNum = data.stageNum;
      this.stageName = data.name;
      this.stageSub = data.sub;
      this.pegs = data.pegs;
      this.balls = [];
      this.pendingVolley = [];
      this.resolveQueue = [];
      this.particles = [];
      this.shockwaves = [];
      this.bolts = [];
      this.floatTexts = [];
      this.wallFlashes = [];

      this.totalGold = this.pegs.filter((p) => p.type === 'gold').length;
      this.remainingGold = this.totalGold;
      this.combo = 0;
      this.pulseCooldown = 0;
      this.pulseMaxCooldown = 4.0 * stats.pulseCooldownMult;
      this.phoenixCharges = stats.phoenixChargesPerStage;

      this.catcher.width = Math.min(200, Math.round(108 * stats.catcherWidthMult));
      this.catcher.x = P.BOARD_W / 2;
      this.catcher.flash = 0;

      this.mode = 'aiming';
      this.timeScale = 1;
      this.slowMoTimer = 0;
      this.aimAngle = Math.PI * 0.5;
      this._recomputeTrajectory();
      this._showStageBanner(
        `STAGE ${String(this.stageNum).padStart(2, '0')}`,
        this.stageName,
        this.stageSub
      );
      this._updateHUD();
    }

    _showStageBanner(kicker, title, sub) {
      const el = $('stage-banner');
      if (!el) return;
      $('banner-kicker').textContent = kicker;
      $('banner-title').textContent = title;
      $('banner-sub').textContent = sub;
      el.classList.remove('hidden');

      if (this.bannerTimer) clearTimeout(this.bannerTimer);
      this.bannerTimer = setTimeout(() => {
        el.classList.add('hidden');
      }, 2200);
    }

    _hideAllOverlays() {
      ['overlay-title', 'overlay-relic', 'overlay-gameover', 'overlay-guide', 'overlay-relic-drawer']
        .forEach((id) => {
          const el = $(id);
          if (el) el.classList.add('hidden');
        });
    }

    // ==================== FIRING & PULSE ACTIONS ====================
    fireOrb() {
      if (this.mode !== 'aiming' || this.orbsLeft <= 0) return;
      this.audio.init();

      const stats = this.relics.getStats();
      this.orbsLeft--;
      this.combo = 0;
      this.pulseCooldown = 0;
      this.pulseMaxCooldown = 4.0 * stats.pulseCooldownMult;
      this.launcherRecoil = 1.0;

      const angle = this.aimAngle;
      this._spawnLaunchedBall(angle, '#38f2ff', false);

      // Twin Volley relic schedules extra companion orbs!
      this.pendingVolley = [];
      for (let i = 1; i <= stats.extraLaunchBalls; i++) {
        const spread = (i % 2 === 1 ? 1 : -1) * 0.06 * Math.ceil(i / 2);
        this.pendingVolley.push({
          delay: i * 0.14,
          angle: P.clamp(angle + spread, 0.22, Math.PI - 0.22),
          color: i % 2 === 1 ? '#e048ff' : '#ffb830'
        });
      }

      this.audio.playLaunch();
      this._spawnBurst(
        P.LAUNCHER_X + Math.cos(angle) * 28,
        P.LAUNCHER_Y + Math.sin(angle) * 28,
        '#38f2ff',
        10,
        140
      );

      this.mode = 'firing';
      this._updateHUD();
    }

    _spawnLaunchedBall(angle, color, isSplit) {
      if (this.balls.length >= MAX_ACTIVE_BALLS) return;
      const sx = P.LAUNCHER_X + Math.cos(angle) * 28;
      const sy = P.LAUNCHER_Y + Math.sin(angle) * 28;
      const vx = Math.cos(angle) * P.LAUNCH_SPEED;
      const vy = Math.sin(angle) * P.LAUNCH_SPEED;
      this.balls.push(P.createBall(sx, sy, vx, vy, { color, isSplit }));
    }

    triggerPulseBlast() {
      if (this.mode !== 'firing') return;
      if (this.pulseCooldown > 0) return;

      this.audio.init();
      const stats = this.relics.getStats();
      const cx = this.catcher.x;
      const cy = this.catcher.y - 8;
      const radius = 225 * stats.pulseRadiusMult;

      this.shockwaves.push({
        x: cx,
        y: cy,
        startR: 18,
        endR: radius,
        life: 0.42,
        maxLife: 0.42,
        color: '#34f599',
        lineWidth: 5,
        fill: true
      });
      this.catcher.flash = 1.0;
      this.audio.playPulseBlast();

      let launched = 0;
      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i];
        if (b.dead) continue;
        const dx = b.x - cx;
        const dy = b.y - cy;
        const d = Math.hypot(dx, dy);

        // Generous upward blast cone above catcher OR within shockwave radius
        const inBlast = d <= radius || (b.y > 540 && Math.abs(dx) < this.catcher.width * 1.15);
        if (inBlast) {
          const aimX = P.clamp((dx / Math.max(40, this.catcher.width * 0.7)) * 280, -340, 340);
          const launchY = -Math.min(920, 740 * stats.pulsePowerMult);
          b.vx = b.vx * 0.35 + aimX;
          b.vy = launchY;
          b.chargedTime = 1.8;
          launched++;
          this._spawnBurst(b.x, b.y, '#34f599', 14, 210);
        }
      }

      if (launched > 0) {
        this.pulseCooldown = this.pulseMaxCooldown;
        this.shake = Math.max(this.shake, 7);
        const bonus = Math.round(120 * stats.pulsePowerMult * this._getScoreMultiplier());
        this.score += bonus;
        this._spawnFloatText(cx, cy - 36, `⚡ 脉冲弹射 +${bonus}`, '#34f599', 16);
      } else {
        // Short cooldown if tapped too early so mobile/PC feels forgiving
        this.pulseCooldown = Math.min(1.15, this.pulseMaxCooldown * 0.3);
        this._spawnFloatText(cx, cy - 26, '脉冲空挥', '#92a4c8', 12);
      }

      this._updateHUD();
    }

    // ==================== COLLISION & CHAIN REACTION HANDLERS ====================
    _getScoreMultiplier() {
      const stats = this.relics.getStats();
      const comboMult = 1 + Math.floor(this.combo / 2) * 0.2 * stats.comboGrowthMult;
      const feverMult = this.feverTimer > 0 ? 2.0 : 1.0;
      return Math.round(comboMult * feverMult * 10) / 10;
    }

    _handlePegHit(ball, peg, nx, ny, pierced) {
      if (peg.dead) return;
      const stats = this.relics.getStats();

      // Gravity well is indestructible — just bounce spark + subtle tone
      if (peg.type === 'gravity') {
        peg.hitFlash = 1.0;
        this._spawnBurst(ball.x, ball.y, '#a78bfa', 8, 120);
        this.audio.playWallBounce();
        return;
      }

      peg.hitFlash = 1.0;
      peg.hitCount++;

      const firstTimeLit = !peg.lit;
      if (firstTimeLit) {
        peg.lit = true;
        this.combo++;
        this.totalPegsHit++;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;

        const basePoints =
          peg.type === 'gold' ? 250 :
          peg.type === 'prism' ? 200 :
          peg.type === 'nova' ? 220 :
          peg.type === 'tesla' ? 200 : 100;

        const mult = this._getScoreMultiplier();
        const gained = Math.round(basePoints * stats.baseScoreMult * mult);
        this.score += gained;

        // Fever gauge fill
        const feverAdd = (peg.type === 'gold' ? 15 : peg.type === 'cyan' ? 5.5 : 10) * stats.feverChargeMult;
        this._addFever(feverAdd);

        const textColor =
          peg.type === 'gold' ? '#ffb830' :
          peg.type === 'prism' ? '#f0abfc' :
          peg.type === 'nova' ? '#ff6b8b' :
          peg.type === 'tesla' ? '#c4b5fd' : '#38f2ff';

        this._spawnFloatText(
          peg.x,
          peg.y - 14,
          pierced ? `穿透 +${gained}` : `+${gained}`,
          textColor,
          peg.type === 'gold' ? 16 : 13
        );

        this._spawnBurst(peg.x, peg.y, textColor, peg.type === 'gold' ? 16 : 9, 175);
        this.audio.playPegHit(peg.type, this.combo, this.feverTimer > 0);

        // Special Node Effects
        if (peg.type === 'prism') {
          this._triggerPrismSplit(ball, peg, stats);
        } else if (peg.type === 'nova') {
          this._triggerNovaExplosion(peg.x, peg.y, 114, true);
          peg.dead = true;
        } else if (peg.type === 'tesla') {
          this._triggerTeslaArcs(peg.x, peg.y, 3 + Math.floor(stats.arcProcChance * 3), peg.id);
          peg.dead = true;
        } else if (peg.type === 'gold') {
          this.shake = Math.max(this.shake, 4.5);
          // Legendary Core Detonator relic!
          if (stats.coreDetonatorLevel > 0) {
            this._triggerTeslaArcs(peg.x, peg.y, 1 + stats.coreDetonatorLevel, peg.id);
            this._triggerNovaExplosion(peg.x, peg.y, 58 + stats.coreDetonatorLevel * 18, false);
          }
        }

        // Relic: High-Voltage Arc proc on normal hits
        if (peg.type !== 'tesla' && stats.arcProcChance > 0 && Math.random() < stats.arcProcChance) {
          this._triggerTeslaArcs(peg.x, peg.y, 1, peg.id);
        }

        // Relic: Combo Nova every N combos!
        if (stats.comboNovaInterval > 0 && this.combo > 0 && this.combo % stats.comboNovaInterval === 0) {
          this._spawnFloatText(ball.x, ball.y - 26, `💥 ${this.combo}连击超新星!`, '#ff6b35', 16);
          this._triggerNovaExplosion(ball.x, ball.y, stats.comboNovaRadius, false);
        }

        // Check if this cleared the final Gold Core!
        this._recountGoldAndCheckWin();
      } else {
        // Already lit peg hit again: small spark + soft chime
        this._spawnBurst(peg.x, peg.y, '#99f6ff', 5, 90);
        this.audio.playPegHit('cyan', Math.min(this.combo + 1, 14), this.feverTimer > 0);
      }

      this._updateHUD();
    }

    _triggerPrismSplit(ball, peg, stats) {
      peg.dead = true;
      const splitTotal = 1 + stats.prismExtraSplits; // adds 1 extra ball (2 total) or more with Prism Storm!
      const baseAngle = Math.atan2(ball.vy, ball.vx);
      const speed = Math.max(460, Math.min(820, Math.hypot(ball.vx, ball.vy) * 1.06));
      const colors = ['#e048ff', '#ffb830', '#34f599'];

      this.shockwaves.push({
        x: peg.x,
        y: peg.y,
        startR: 8,
        endR: 68,
        life: 0.34,
        maxLife: 0.34,
        color: '#e048ff',
        lineWidth: 3.5
      });

      this._spawnFloatText(peg.x, peg.y - 28, splitTotal > 1 ? '🔺 虹光三重分裂!' : '✦ 分光分裂!', '#f0abfc', 15);
      this.shake = Math.max(this.shake, 5);

      for (let i = 0; i < splitTotal; i++) {
        if (this.balls.length >= MAX_ACTIVE_BALLS) break;
        const sign = i % 2 === 0 ? 1 : -1;
        const delta = sign * (0.36 + Math.floor(i / 2) * 0.22);
        const a = baseAngle + delta;
        const nb = P.createBall(
          peg.x + Math.cos(a) * 14,
          peg.y + Math.sin(a) * 14,
          Math.cos(a) * speed,
          Math.sin(a) * speed,
          { color: colors[i % colors.length], isSplit: true }
        );
        this.balls.push(nb);
      }
      // Slightly deflect original ball opposite direction for visual symmetry
      const origA = baseAngle - 0.26;
      ball.vx = Math.cos(origA) * speed;
      ball.vy = Math.sin(origA) * speed;
    }

    _triggerNovaExplosion(x, y, radius, isMainNova) {
      this.shockwaves.push({
        x,
        y,
        startR: 12,
        endR: radius * 1.15,
        life: 0.42,
        maxLife: 0.42,
        color: '#ff3b6b',
        lineWidth: 5,
        fill: true
      });
      this.shockwaves.push({
        x,
        y,
        startR: 6,
        endR: radius * 0.78,
        life: 0.3,
        maxLife: 0.3,
        color: '#ffb830',
        lineWidth: 3
      });

      this._spawnBurst(x, y, '#ff3b6b', isMainNova ? 26 : 14, 280);
      this._spawnBurst(x, y, '#ffb830', isMainNova ? 18 : 10, 220);

      if (isMainNova) {
        this.shake = Math.max(this.shake, 11);
        this.screenFlash = 0.28;
        this.screenFlashColor = 'rgba(255, 80, 120, 0.35)';
        this._spawnFloatText(x, y - 26, '💥 超新星引爆!', '#ff6b8b', 16);
      } else {
        this.shake = Math.max(this.shake, 5.5);
        this.audio.playPegHit('nova', this.combo, this.feverTimer > 0);
      }

      // Blast nearby balls outward for dynamic arcade chaos
      for (const b of this.balls) {
        if (b.dead) continue;
        const dx = b.x - x;
        const dy = b.y - y;
        const d = Math.hypot(dx, dy);
        if (d > 4 && d < radius * 1.25) {
          const push = (1 - d / (radius * 1.25)) * 380;
          b.vx += (dx / d) * push;
          b.vy += (dy / d) * push - 90;
        }
      }

      // Hit & shatter all pegs inside blast radius
      const targets = [];
      for (const p of this.pegs) {
        if (p.dead || p.type === 'gravity') continue;
        const d = Math.hypot(p.x - x, p.y - y);
        if (d <= radius) targets.push(p);
      }

      for (const t of targets) {
        if (t.dead) continue;
        this._hitPegByEffect(t, 'nova');
      }
    }

    _triggerTeslaArcs(fromX, fromY, maxTargets, excludeId) {
      // Sort unlit non-gravity pegs by distance, prioritizing Gold Cores slightly
      const candidates = [];
      for (const p of this.pegs) {
        if (p.dead || p.lit || p.type === 'gravity' || p.id === excludeId) continue;
        const d = Math.hypot(p.x - fromX, p.y - fromY);
        if (d < 235) {
          candidates.push({ peg: p, score: d - (p.type === 'gold' ? 55 : 0) });
        }
      }
      candidates.sort((a, b) => a.score - b.score);

      const chosen = candidates.slice(0, maxTargets);
      if (chosen.length === 0) return;

      let prevX = fromX;
      let prevY = fromY;
      for (let i = 0; i < chosen.length; i++) {
        const target = chosen[i].peg;
        if (target.dead) continue;
        this._spawnLightningBolt(prevX, prevY, target.x, target.y);
        this._hitPegByEffect(target, 'tesla');
        prevX = target.x;
        prevY = target.y;
      }
    }

    _hitPegByEffect(peg, source) {
      if (peg.dead) return;
      const stats = this.relics.getStats();
      const wasUnlit = !peg.lit;
      peg.lit = true;
      peg.hitFlash = 1.0;

      if (wasUnlit) {
        this.combo++;
        this.totalPegsHit++;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;

        const base = peg.type === 'gold' ? 250 : 120;
        const gained = Math.round(base * stats.baseScoreMult * this._getScoreMultiplier());
        this.score += gained;
        this._addFever((peg.type === 'gold' ? 14 : 6) * stats.feverChargeMult);
        this._spawnFloatText(peg.x, peg.y - 12, `+${gained}`, peg.type === 'gold' ? '#ffb830' : '#c4b5fd', 13);
      }

      // Chain-detonate secondary Novas / Teslas / Prisms!
      if (peg.type === 'nova' && source !== 'nova_chain') {
        peg.dead = true;
        this._triggerNovaExplosion(peg.x, peg.y, 102, false);
      } else if (peg.type === 'tesla' && source !== 'tesla') {
        peg.dead = true;
        this._triggerTeslaArcs(peg.x, peg.y, 2, peg.id);
      } else {
        // Shatter peg cleanly on explosive / electric hit
        peg.dead = true;
        this._spawnBurst(
          peg.x,
          peg.y,
          peg.type === 'gold' ? '#ffb830' : source === 'tesla' ? '#c084fc' : '#ff6b8b',
          12,
          190
        );
      }

      this._recountGoldAndCheckWin();
    }

    _handleWallHit(ball, side) {
      const stats = this.relics.getStats();
      this.wallFlashes.push({ x: ball.x, y: ball.y, life: 0.28, maxLife: 0.28 });
      this.audio.playWallBounce();

      if (stats.slingshotBonus > 0 && ball.wallBoostCooldown <= 0 && side !== 'rim') {
        ball.wallBoostCooldown = 0.55;
        ball.vx *= stats.slingshotBoost;
        ball.vy *= stats.slingshotBoost;
        this.score += stats.slingshotBonus;
        this._spawnFloatText(ball.x, ball.y - 12, `🌀 +${stats.slingshotBonus}`, '#38f2ff', 12);
      }
    }

    _handleGravitySlingshot(ball, well) {
      const stats = this.relics.getStats();
      const bonus = 150 + stats.slingshotBonus;
      this.score += bonus;
      if (stats.slingshotBoost > 1) {
        ball.vx *= stats.slingshotBoost;
        ball.vy *= stats.slingshotBoost;
      }
      this._spawnFloatText(ball.x, ball.y - 16, `🌀 引力绕射 +${bonus}`, '#a78bfa', 13);
      this._spawnBurst(ball.x, ball.y, '#a78bfa', 8, 130);
    }

    _handleBallCaught(ball) {
      this.orbsLeft++;
      if (this.orbsLeft > this.maxOrbsDisplay) this.maxOrbsDisplay = this.orbsLeft;
      this.catcher.flash = 1.0;
      this.audio.playCatchOrb();
      this._spawnBurst(ball.x, this.catcher.y - 6, '#34f599', 22, 240);
      this._spawnFloatText(this.catcher.x, this.catcher.y - 32, '✨ 捕获返还 +1 弹球!', '#34f599', 16);
      this._updateHUD();
    }

    _handleBallDrain(ball) {
      // Phoenix Shield Legendary Relic saves draining ball!
      if (this.phoenixCharges > 0) {
        this.phoenixCharges--;
        ball.y = P.BOARD_H - 18;
        ball.vy = -880;
        ball.vx = (P.BOARD_W / 2 - ball.x) * 1.15;
        ball.chargedTime = 2.0;
        this.shake = Math.max(this.shake, 9);
        this.screenFlash = 0.25;
        this.screenFlashColor = 'rgba(255, 196, 61, 0.35)';
        this.audio.playPhoenixSave();
        this.shockwaves.push({
          x: ball.x,
          y: P.BOARD_H - 10,
          startR: 15,
          endR: 170,
          life: 0.45,
          maxLife: 0.45,
          color: '#ffb830',
          lineWidth: 5
        });
        this._spawnBurst(ball.x, P.BOARD_H - 14, '#ffb830', 26, 280);
        this._spawnFloatText(ball.x, P.BOARD_H - 54, '🛡️ 凤凰护盾弹回!', '#ffb830', 17);
        return true;
      }
      return false;
    }

    _addFever(amount) {
      if (this.feverTimer > 0) {
        // Extend fever slightly during overdrive
        this.feverTimer = Math.min(this.feverMaxTime, this.feverTimer + amount * 0.04);
        return;
      }
      this.feverGauge = Math.min(100, this.feverGauge + amount);
      if (this.feverGauge >= 100) {
        const stats = this.relics.getStats();
        this.feverGauge = 100;
        this.feverMaxTime = 10 + stats.feverDurationBonus;
        this.feverTimer = this.feverMaxTime;
        this._setFeverVisuals(true);
        this.audio.playOverdrive();
        this.shake = Math.max(this.shake, 9);
        this.screenFlash = 0.32;
        this.screenFlashColor = 'rgba(224, 72, 255, 0.38)';
        this.shockwaves.push({
          x: P.BOARD_W / 2,
          y: P.BOARD_H / 2,
          startR: 30,
          endR: 380,
          life: 0.6,
          maxLife: 0.6,
          color: '#e048ff',
          lineWidth: 6
        });
        this._spawnFloatText(P.BOARD_W / 2, 260, '⚡ OVERDRIVE 2X 超频时刻! ⚡', '#f0abfc', 20);
      }
    }

    _setFeverVisuals(active) {
      const frame = $('board-frame');
      const badge = $('fever-badge');
      const hint = $('pc-fever-hint');
      if (frame) frame.classList.toggle('fever-active', active);
      if (badge) badge.classList.toggle('hidden', !active);
      if (hint) {
        hint.textContent = active
          ? '⚡ 彩虹超频激活中 · 全得分 2x！'
          : '积满触发 2x 彩虹超频时刻';
      }
    }

    _recountGoldAndCheckWin() {
      let left = 0;
      for (const p of this.pegs) {
        if (!p.dead && p.type === 'gold' && !p.lit) left++;
      }
      this.remainingGold = left;

      if (left === 0 && (this.mode === 'firing' || this.mode === 'resolving')) {
        this._startStageFinale();
      }
    }

    _startStageFinale() {
      if (this.mode === 'finale' || this.mode === 'draft') return;
      this.mode = 'finale';
      this.finaleTimer = 1.25;
      this.timeScale = 0.28;
      this.slowMoTimer = 0.58;
      this.shake = 14;
      this.screenFlash = 0.42;
      this.screenFlashColor = 'rgba(255, 214, 90, 0.45)';
      this.audio.playStageClear();

      this.shockwaves.push({
        x: P.BOARD_W / 2,
        y: P.BOARD_H / 2,
        startR: 20,
        endR: 460,
        life: 0.85,
        maxLife: 0.85,
        color: '#ffb830',
        lineWidth: 7
      });
      this._spawnFloatText(P.BOARD_W / 2, 340, '✨ 星域净化完成! ✨', '#ffb830', 24);

      // Burst remaining lit pegs in gold celebratory sparks
      for (const p of this.pegs) {
        if (!p.dead && p.lit) {
          p.dead = true;
          this._spawnBurst(p.x, p.y, p.type === 'gold' ? '#ffb830' : '#38f2ff', 14, 240);
        }
      }
      this._updateHUD();
    }

    _openRelicDraft() {
      this.mode = 'draft';
      this.balls = [];
      this.pendingVolley = [];

      // Remaining orbs bonus!
      const orbBonus = this.orbsLeft * 500;
      this.score += orbBonus;
      this._saveRecords();
      this._updateHUD();

      const bonusEl = $('draft-bonus-summary');
      if (bonusEl) {
        bonusEl.textContent = `剩余 ${this.orbsLeft} 弹球奖励 +${orbBonus.toLocaleString()} 分`;
      }

      const cardsWrap = $('relic-cards');
      cardsWrap.innerHTML = '';

      const choices = this.relics.rollDraft(this.stageNum, 3);
      for (const relic of choices) {
        const owned = this.relics.getStack(relic.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `relic-card tier-${relic.tier}`;
        btn.innerHTML = `
          <div class="relic-card-icon">${relic.icon}</div>
          <div class="relic-card-body">
            <div class="relic-card-top">
              <span class="relic-card-name">${relic.name}${owned > 0 ? ` <small style="color:var(--cyan)">Lv.${owned + 1}</small>` : ''}</span>
              <span class="relic-tier-tag">${PRISMA.TIER_LABELS[relic.tier]}</span>
            </div>
            <div class="relic-card-desc">${relic.desc}</div>
          </div>
        `;
        btn.addEventListener('click', () => this._selectRelic(relic.id));
        cardsWrap.appendChild(btn);
      }

      $('overlay-relic').classList.remove('hidden');
    }

    _selectRelic(id) {
      if (this.mode !== 'draft') return;
      this.relics.add(id);
      this.audio.playRelicPick();

      const stats = this.relics.getStats();
      if (id === 'extra_orbs') {
        this.orbsLeft += 2;
      }

      // Stage clear orb replenishment (keeps runs exciting and fair)
      const replenish = 5 + stats.stageBonusOrbs;
      this.orbsLeft = Math.max(8, Math.min(15, this.orbsLeft + replenish));
      this.maxOrbsDisplay = Math.max(this.maxOrbsDisplay, this.orbsLeft);

      $('overlay-relic').classList.add('hidden');
      this._renderRelicLists();
      this._loadStage(this.stageNum + 1);
    }

    _triggerGameOver() {
      this.mode = 'gameover';
      this.balls = [];
      this.pendingVolley = [];
      this.audio.playGameOver();

      const isNew = this._saveRecords();
      this._refreshTitleRecords();

      $('go-score').textContent = this.score.toLocaleString();
      $('go-new-record').classList.toggle('hidden', !isNew);
      $('go-stage').textContent = `Stage ${this.stageNum} · ${this.stageName}`;
      $('go-max-combo').textContent = String(this.maxCombo);
      $('go-pegs').textContent = String(this.totalPegsHit);
      $('go-relics').textContent = String(this.relics.getTotalCount());

      const strip = $('go-relic-strip');
      strip.innerHTML = '';
      const owned = this.relics.getOwnedList();
      for (const r of owned) {
        const chip = document.createElement('span');
        chip.className = 'go-relic-chip';
        chip.textContent = `${r.icon} ${r.name}${r.count > 1 ? ` ×${r.count}` : ''}`;
        strip.appendChild(chip);
      }

      $('overlay-gameover').classList.remove('hidden');
      this._updateHUD();
    }

    // ==================== VFX SPAWNERS ====================
    _spawnBurst(x, y, color, count = 10, maxSpeed = 170) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * maxSpeed;
        const life = 0.28 + Math.random() * 0.36;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          size: 2.2 + Math.random() * 3.2,
          color,
          life,
          maxLife: life,
          shape: Math.random() < 0.45 ? 'shard' : 'dot',
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 12
        });
      }
    }

    _spawnLightningBolt(x1, y1, x2, y2) {
      const segs = 6;
      const pts = [{ x: x1, y: y1 }];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const px = -dy / len;
      const py = dx / len;

      for (let i = 1; i < segs; i++) {
        const t = i / segs;
        const jitter = (Math.random() - 0.5) * 26;
        pts.push({
          x: x1 + dx * t + px * jitter,
          y: y1 + dy * t + py * jitter
        });
      }
      pts.push({ x: x2, y: y2 });
      this.bolts.push({ points: pts, life: 0.24, maxLife: 0.24 });
    }

    _spawnFloatText(x, y, text, color = '#ffffff', size = 14) {
      this.floatTexts.push({
        x: P.clamp(x, 62, P.BOARD_W - 62),
        y,
        vy: -42,
        text,
        color,
        size,
        life: 0.85,
        maxLife: 0.85
      });
    }

    // ==================== MAIN UPDATE & RENDER LOOP ====================
    _loop(now) {
      const rawDt = Math.min(0.033, Math.max(0.001, (now - this.lastFrame) / 1000));
      this.lastFrame = now;

      this._update(rawDt);
      this.renderer.render(this);

      requestAnimationFrame((ts) => this._loop(ts));
    }

    _update(rawDt) {
      // Smooth slow-mo decay
      if (this.slowMoTimer > 0) {
        this.slowMoTimer -= rawDt;
        if (this.slowMoTimer <= 0) this.timeScale = 1;
      }

      const dt = rawDt * this.timeScale;
      this.elapsed += dt;

      // Smooth score count-up
      if (this.displayScore < this.score) {
        const diff = this.score - this.displayScore;
        this.displayScore += Math.max(1, Math.ceil(diff * Math.min(1, rawDt * 14)));
        const formatted = this.displayScore.toLocaleString();
        const pcScore = $('pc-score');
        const mScore = $('m-score');
        if (pcScore) pcScore.textContent = formatted;
        if (mScore) mScore.textContent = formatted;
      }

      // Decay camera shake, flash, recoil, catcher flash
      if (this.shake > 0) this.shake = Math.max(0, this.shake - rawDt * 28);
      if (this.screenFlash > 0) this.screenFlash = Math.max(0, this.screenFlash - rawDt * 1.6);
      if (this.launcherRecoil > 0) this.launcherRecoil = Math.max(0, this.launcherRecoil - rawDt * 5.5);
      if (this.catcher.flash > 0) this.catcher.flash = Math.max(0, this.catcher.flash - rawDt * 3.0);

      // Pulse cooldown tick
      if (this.pulseCooldown > 0) {
        this.pulseCooldown = Math.max(0, this.pulseCooldown - rawDt);
        this._updatePulseUI();
      }

      // Overdrive timer tick
      if (this.feverTimer > 0 && this.mode !== 'title' && this.mode !== 'draft' && this.mode !== 'gameover') {
        this.feverTimer -= rawDt;
        this.feverGauge = Math.max(0, (this.feverTimer / this.feverMaxTime) * 100);
        if (this.feverTimer <= 0) {
          this.feverTimer = 0;
          this.feverGauge = 0;
          this._setFeverVisuals(false);
        }
        this._updateFeverUI();
      }

      // Update moving pegs (runs in title showcase too!)
      P.updatePegMotions(this.pegs, dt, this.elapsed);

      // Catcher movement (manual keys / touch drag / gentle auto-patrol)
      this._updateCatcher(rawDt);

      // Update aiming trajectory live (since pegs move!)
      if (this.mode === 'aiming') {
        this._recomputeTrajectory();
      }

      // Update delayed Twin Volley launches
      if (this.mode === 'firing' && this.pendingVolley.length > 0) {
        for (let i = this.pendingVolley.length - 1; i >= 0; i--) {
          const item = this.pendingVolley[i];
          item.delay -= dt;
          if (item.delay <= 0) {
            this._spawnLaunchedBall(item.angle, item.color, true);
            this.audio.playLaunch();
            this.pendingVolley.splice(i, 1);
          }
        }
      }

      // Step physics for active balls
      if (this.mode === 'firing' || this.mode === 'finale') {
        const stats = this.relics.getStats();
        P.stepBalls(this.balls, this.pegs, this.catcher, stats, dt, {
          onPegHit: (b, p, nx, ny, pierced) => this._handlePegHit(b, p, nx, ny, pierced),
          onPegPop: (p) => this._spawnBurst(p.x, p.y, '#38f2ff', 10, 150),
          onWallHit: (b, side) => this._handleWallHit(b, side),
          onGravitySlingshot: (b, w) => this._handleGravitySlingshot(b, w),
          onBallCaught: (b) => this._handleBallCaught(b),
          onBallDrain: (b) => this._handleBallDrain(b)
        });

        // Prune dead balls
        this.balls = this.balls.filter((b) => !b.dead);

        if (this.mode === 'firing' && this.balls.length === 0 && this.pendingVolley.length === 0) {
          this._beginTurnResolution();
        }
      }

      // Cascade pop lit pegs at end of turn
      if (this.mode === 'resolving') {
        this.resolveTimer -= rawDt;
        if (this.resolveTimer <= 0) {
          if (this.resolveQueue.length > 0) {
            const peg = this.resolveQueue.shift();
            if (!peg.dead) {
              peg.dead = true;
              const color = peg.type === 'gold' ? '#ffb830' : '#38f2ff';
              this._spawnBurst(peg.x, peg.y, color, 10, 160);
              this.audio.playPopCascade(this.resolveQueue.length);
            }
            this.resolveTimer = 0.048;
          } else {
            this._finishTurnResolution();
          }
        }
      }

      // Finale celebration -> Relic Draft
      if (this.mode === 'finale') {
        this.finaleTimer -= rawDt;
        if (this.finaleTimer <= 0) {
          this._openRelicDraft();
        }
      }

      // Update VFX particles, shockwaves, bolts, wall flashes, floating text
      this._updateVFX(rawDt);
    }

    _updateCatcher(dt) {
      const c = this.catcher;
      const half = c.width * 0.5;
      const minX = P.WALL_PAD + half + 6;
      const maxX = P.BOARD_W - P.WALL_PAD - half - 6;

      const moveDir = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
      if (moveDir !== 0) {
        c.x += moveDir * 440 * dt;
        c.manualTimer = 2.4;
      } else if (this.touchCatcherDragging) {
        c.manualTimer = 2.4;
      } else if (c.manualTimer > 0) {
        c.manualTimer -= dt;
      } else {
        // Gentle classic Peggle auto-glide when player isn't actively steering
        c.patrolPhase += dt * 1.15;
        const span = (maxX - minX) * 0.5;
        const center = (minX + maxX) * 0.5;
        const targetX = center + Math.sin(c.patrolPhase) * span;
        c.x += (targetX - c.x) * Math.min(1, dt * 4.5);
      }

      c.x = P.clamp(c.x, minX, maxX);
    }

    _beginTurnResolution() {
      this.mode = 'resolving';
      this.resolveQueue = this.pegs.filter((p) => !p.dead && p.lit && p.type !== 'gravity');
      this.resolveTimer = 0.06;
    }

    _finishTurnResolution() {
      this._recountGoldAndCheckWin();
      if (this.mode === 'finale' || this.mode === 'draft') return;

      if (this.orbsLeft <= 0) {
        this._triggerGameOver();
        return;
      }

      this.mode = 'aiming';
      this.pulseCooldown = 0;
      this.combo = 0;
      this._recomputeTrajectory();
      this._updateHUD();
    }

    _updateVFX(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.vy += 240 * dt;
        p.vx *= 0.97;
        p.vy *= 0.97;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;
      }

      for (let i = this.shockwaves.length - 1; i >= 0; i--) {
        const w = this.shockwaves[i];
        w.life -= dt;
        if (w.life <= 0) this.shockwaves.splice(i, 1);
      }

      for (let i = this.bolts.length - 1; i >= 0; i--) {
        const b = this.bolts[i];
        b.life -= dt;
        if (b.life <= 0) this.bolts.splice(i, 1);
      }

      for (let i = this.wallFlashes.length - 1; i >= 0; i--) {
        const wf = this.wallFlashes[i];
        wf.life -= dt;
        if (wf.life <= 0) this.wallFlashes.splice(i, 1);
      }

      for (let i = this.floatTexts.length - 1; i >= 0; i--) {
        const ft = this.floatTexts[i];
        ft.life -= dt;
        if (ft.life <= 0) {
          this.floatTexts.splice(i, 1);
          continue;
        }
        ft.y += ft.vy * dt;
        ft.vy *= 0.96;
      }
    }

    _recomputeTrajectory() {
      this.trajectory = P.predictTrajectory(this.aimAngle, this.pegs, this.relics.getStats());
    }

    _aimAtBoardPoint(bx, by) {
      const dx = bx - P.LAUNCHER_X;
      const dy = Math.max(18, by - P.LAUNCHER_Y);
      this.aimAngle = P.clamp(Math.atan2(dy, dx), 0.2, Math.PI - 0.2);
      if (this.mode === 'aiming') {
        this._recomputeTrajectory();
      }
    }

    // ==================== INPUT & DOM BINDINGS ====================
    _bindDOM() {
      // Title & Game Over actions
      $('btn-start').addEventListener('click', () => this.startNewRun());
      $('btn-retry').addEventListener('click', () => this.startNewRun());
      $('btn-home').addEventListener('click', () => {
        this.audio.playUiClick();
        this._hideAllOverlays();
        $('overlay-title').classList.remove('hidden');
        this._refreshTitleRecords();
        this._loadShowcase();
      });

      // Guide modal
      const openGuide = () => {
        this.audio.playUiClick();
        $('overlay-guide').classList.remove('hidden');
      };
      const closeGuide = () => {
        this.audio.playUiClick();
        $('overlay-guide').classList.add('hidden');
      };
      $('btn-guide').addEventListener('click', openGuide);
      $('pc-btn-guide').addEventListener('click', openGuide);
      $('btn-close-guide').addEventListener('click', closeGuide);
      $('overlay-guide').addEventListener('click', (e) => {
        if (e.target === $('overlay-guide')) closeGuide();
      });

      // Mobile relic drawer
      $('m-btn-relics').addEventListener('click', () => {
        this.audio.playUiClick();
        this._renderRelicLists();
        $('overlay-relic-drawer').classList.remove('hidden');
      });
      $('btn-close-drawer').addEventListener('click', () => {
        this.audio.playUiClick();
        $('overlay-relic-drawer').classList.add('hidden');
      });
      $('overlay-relic-drawer').addEventListener('click', (e) => {
        if (e.target === $('overlay-relic-drawer')) $('overlay-relic-drawer').classList.add('hidden');
      });

      // Mute buttons (PC + Mobile)
      const toggleMute = () => {
        this.audio.toggleMute();
        this._syncMuteUI();
      };
      $('pc-btn-mute').addEventListener('click', toggleMute);
      $('m-btn-mute').addEventListener('click', toggleMute);

      // Restart buttons (PC + Mobile)
      const restartRun = () => this.startNewRun();
      $('pc-btn-restart').addEventListener('click', restartRun);
      $('m-btn-restart').addEventListener('click', restartRun);

      // Mobile Pulse Blast button
      $('m-btn-pulse').addEventListener('click', () => {
        if (this.mode === 'aiming') {
          this.fireOrb();
        } else {
          this.triggerPulseBlast();
        }
      });

      // Pointer Events on Canvas (Unified PC Mouse + Mobile Touch!)
      this.canvas.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        this.audio.init();
        const pt = this.renderer.screenToBoard(e.clientX, e.clientY);

        if (e.pointerType === 'mouse') {
          if (this.mode === 'aiming') {
            this._aimAtBoardPoint(pt.x, pt.y);
            this.fireOrb();
          } else if (this.mode === 'firing') {
            this.triggerPulseBlast();
          }
        } else {
          // Touch / Pen ergonomics
          this.activePointerId = e.pointerId;
          try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}

          if (this.mode === 'aiming') {
            this.touchAiming = true;
            this._aimAtBoardPoint(pt.x, pt.y);
          } else if (this.mode === 'firing') {
            this.touchCatcherDragging = true;
            this.catcher.x = pt.x;
            this.catcher.manualTimer = 2.4;
          }
        }
      });

      this.canvas.addEventListener('pointermove', (e) => {
        const pt = this.renderer.screenToBoard(e.clientX, e.clientY);
        if (e.pointerType === 'mouse') {
          if (this.mode === 'aiming') {
            this._aimAtBoardPoint(pt.x, pt.y);
          }
        } else if (this.activePointerId === e.pointerId) {
          if (this.touchAiming && this.mode === 'aiming') {
            this._aimAtBoardPoint(pt.x, pt.y);
          } else if (this.touchCatcherDragging && this.mode === 'firing') {
            this.catcher.x = pt.x;
            this.catcher.manualTimer = 2.4;
          }
        }
      });

      const endTouch = (e) => {
        if (e.pointerType === 'mouse') return;
        if (this.activePointerId !== e.pointerId) return;
        if (this.touchAiming && this.mode === 'aiming') {
          const pt = this.renderer.screenToBoard(e.clientX, e.clientY);
          this._aimAtBoardPoint(pt.x, pt.y);
          this.fireOrb();
        }
        this.touchAiming = false;
        this.touchCatcherDragging = false;
        this.activePointerId = null;
      };

      this.canvas.addEventListener('pointerup', endTouch);
      this.canvas.addEventListener('pointercancel', () => {
        this.touchAiming = false;
        this.touchCatcherDragging = false;
        this.activePointerId = null;
      });

      // Keyboard Controls (PC)
      window.addEventListener('keydown', (e) => {
        if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
          this.keys.left = true;
        } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
          this.keys.right = true;
        } else if (e.code === 'Space') {
          if (this.mode === 'aiming' || this.mode === 'firing') {
            e.preventDefault();
            if (this.mode === 'aiming') this.fireOrb();
            else this.triggerPulseBlast();
          }
        } else if (e.key === 'm' || e.key === 'M') {
          this.audio.toggleMute();
          this._syncMuteUI();
        } else if (e.key === 'r' || e.key === 'R') {
          if (this.mode !== 'title') {
            this.startNewRun();
          }
        } else if (e.key === 'Escape') {
          $('overlay-guide').classList.add('hidden');
          $('overlay-relic-drawer').classList.add('hidden');
        }
      });

      window.addEventListener('keyup', (e) => {
        if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
          this.keys.left = false;
        } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
          this.keys.right = false;
        }
      });
    }

    // ==================== HUD & OVERLAY UPDATES ====================
    _syncMuteUI() {
      const muted = this.audio.isMuted();
      $('pc-mute-icon').textContent = muted ? '🔇' : '🔊';
      $('pc-mute-text').textContent = muted ? '音效关闭' : '音效开启';

      const mBtn = $('m-btn-mute');
      if (mBtn) {
        const onIcon = mBtn.querySelector('.icon-sound-on');
        const offIcon = mBtn.querySelector('.icon-sound-off');
        if (onIcon) onIcon.classList.toggle('hidden', muted);
        if (offIcon) offIcon.classList.toggle('hidden', !muted);
      }
    }

    _refreshTitleRecords() {
      const wrap = $('title-best-wrap');
      if (!wrap) return;
      if (this.bestScore > 0) {
        wrap.classList.remove('hidden');
        $('title-best-score').textContent = this.bestScore.toLocaleString();
        $('title-best-stage').textContent = String(this.bestStage);
      } else {
        wrap.classList.add('hidden');
      }
    }

    _renderRelicLists() {
      const owned = this.relics.getOwnedList();
      const count = this.relics.getTotalCount();
      $('pc-relic-count').textContent = String(count);
      $('m-relic-count').textContent = String(count);

      const renderInto = (container, emptyMsg) => {
        if (!container) return;
        if (owned.length === 0) {
          container.innerHTML = `<div class="empty-relics">${emptyMsg}</div>`;
          return;
        }
        container.innerHTML = owned
          .map(
            (r) => `
          <div class="relic-pill tier-${r.tier}">
            <div class="relic-pill-icon">${r.icon}</div>
            <div class="relic-pill-info">
              <div class="relic-pill-name">
                <span>${r.name}</span>
                ${r.count > 1 ? `<span class="relic-stack">×${r.count}</span>` : ''}
              </div>
              <div class="relic-pill-desc">${r.desc}</div>
            </div>
          </div>`
          )
          .join('');
      };

      renderInto($('pc-relic-list'), '通关星域解锁强力构筑模组');
      renderInto($('drawer-relic-list'), '尚未装配模组，通关当前星域即可三选一！');
    }

    _updateFeverUI() {
      const pct = Math.round(this.feverGauge);
      $('pc-fever-pct').textContent = this.feverTimer > 0 ? `${Math.ceil(this.feverTimer)}s` : `${pct}%`;
      $('pc-fever-bar').style.width = `${pct}%`;
      $('m-fever-fill').style.width = `${pct}%`;
    }

    _updatePulseUI() {
      const ready = this.pulseCooldown <= 0;
      const pct = ready ? 100 : Math.round((1 - this.pulseCooldown / this.pulseMaxCooldown) * 100);
      $('pc-pulse-bar').style.width = `${pct}%`;
      $('pc-pulse-status').textContent = ready ? 'READY' : `${this.pulseCooldown.toFixed(1)}s`;

      const mBtn = $('m-btn-pulse');
      const mLabel = $('m-pulse-label');
      if (mBtn && mLabel) {
        if (this.mode === 'aiming') {
          mBtn.classList.remove('cooldown');
          mLabel.textContent = '🚀 发射光能弹球';
        } else {
          mBtn.classList.toggle('cooldown', !ready);
          mLabel.textContent = ready ? '⚡ 脉冲弹射' : `⚡ 充能中 ${this.pulseCooldown.toFixed(1)}s`;
        }
      }
    }

    _updateHUD() {
      // Stage
      $('pc-stage-num').textContent = String(this.stageNum).padStart(2, '0');
      $('pc-stage-name').textContent = this.stageName;
      $('m-stage-num').textContent = `S${this.stageNum}`;
      $('m-stage-name').textContent = this.stageName;

      // Gold cores progress
      $('pc-cores-text').textContent = `${this.remainingGold} / ${this.totalGold}`;
      const corePct = this.totalGold > 0 ? Math.round((this.remainingGold / this.totalGold) * 100) : 0;
      $('pc-cores-bar').style.width = `${corePct}%`;
      $('m-cores-text').textContent = String(this.remainingGold);

      // Score, Mult, Combo, Best
      const multStr = `x${this._getScoreMultiplier().toFixed(1)}`;
      $('pc-mult').textContent = multStr;
      $('m-mult').textContent = multStr;
      $('pc-combo').textContent = String(this.combo);
      $('pc-best').textContent = Math.max(this.bestScore, this.score).toLocaleString();

      if (this.score === 0) {
        $('pc-score').textContent = '0';
        $('m-score').textContent = '0';
      }

      // Orbs count & dots
      $('pc-orbs-count').textContent = String(this.orbsLeft);
      $('m-orbs-text').textContent = String(this.orbsLeft);

      const dotsWrap = $('pc-orbs-dots');
      if (dotsWrap) {
        const totalDots = Math.max(10, this.maxOrbsDisplay);
        let html = '';
        for (let i = 0; i < totalDots; i++) {
          html += `<span class="orb-dot${i >= this.orbsLeft ? ' used' : ''}"></span>`;
        }
        dotsWrap.innerHTML = html;
      }

      // Mobile contextual hint
      const hint = $('m-action-hint');
      if (hint) {
        hint.textContent =
          this.mode === 'firing'
            ? '左右滑动屏幕控制底槽接球 · 点击下方脉冲弹射'
            : '在屏幕滑动瞄准激光 · 松手即可发射弹球';
      }

      this._updateFeverUI();
      this._updatePulseUI();
    }
  }

  // Bootstrap once DOM is ready
  function boot() {
    global.PRISMA.instance = new PrismaGame();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);
