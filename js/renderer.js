/* ==========================================================================
   PRISMA · 折光弹球局 — Luminous High-DPI Canvas Renderer & VFX Engine
   Draws the cosmic astrolabe arena, 6 distinct node visuals, optical laser,
   energy ribbons, lightning arcs, shockwaves, particles, and floating scores.
   ========================================================================== */

(function (global) {
  'use strict';

  const P = global.PRISMA.Physics;
  const BOARD_W = P.BOARD_W;
  const BOARD_H = P.BOARD_H;

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = 1;

      // Ambient starfield
      this.stars = [];
      for (let i = 0; i < 64; i++) {
        this.stars.push({
          x: Math.random() * BOARD_W,
          y: Math.random() * BOARD_H,
          r: 0.6 + Math.random() * 1.5,
          phase: Math.random() * Math.PI * 2,
          speed: 0.7 + Math.random() * 1.6,
          hue: Math.random() < 0.35 ? 190 : Math.random() < 0.6 ? 290 : 42
        });
      }

      this.resize();
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.dpr = dpr;
      const targetW = Math.max(1, Math.round(BOARD_W * dpr));
      const targetH = Math.max(1, Math.round(BOARD_H * dpr));
      if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
        this.canvas.width = targetW;
        this.canvas.height = targetH;
      }
      this.rect = rect;
    }

    screenToBoard(clientX, clientY) {
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return { x: BOARD_W / 2, y: BOARD_H / 2 };
      return {
        x: ((clientX - rect.left) / rect.width) * BOARD_W,
        y: ((clientY - rect.top) / rect.height) * BOARD_H
      };
    }

    render(state) {
      const ctx = this.ctx;
      const t = state.elapsed;
      const fever = state.feverTimer > 0;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Camera micro-shake
      if (state.shake > 0.2) {
        const sx = (Math.random() - 0.5) * state.shake * 2;
        const sy = (Math.random() - 0.5) * state.shake * 2;
        ctx.translate(sx, sy);
      }

      this._drawBackground(ctx, state, t, fever);
      this._drawRailTracks(ctx, state.pegs);
      this._drawArenaWalls(ctx, state, t, fever);
      this._drawPhoenixShield(ctx, state, t);

      if (state.mode === 'aiming' && state.trajectory) {
        this._drawAimTrajectory(ctx, state.trajectory, t, fever);
      }

      this._drawPegs(ctx, state.pegs, t, fever);
      this._drawCatcher(ctx, state.catcher, state, t, fever);
      this._drawLauncher(ctx, state, t, fever);
      this._drawBalls(ctx, state.balls, t, fever);
      this._drawLightning(ctx, state.bolts);
      this._drawShockwaves(ctx, state.shockwaves);
      this._drawParticles(ctx, state.particles);
      this._drawFloatTexts(ctx, state.floatTexts);

      // Brief chromatic / gold screen flash on Nova or Finale
      if (state.screenFlash > 0.01) {
        ctx.fillStyle = state.screenFlashColor || `rgba(255, 255, 255, ${state.screenFlash * 0.35})`;
        ctx.globalAlpha = Math.min(0.45, state.screenFlash);
        ctx.fillRect(0, 0, BOARD_W, BOARD_H);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }

    _drawBackground(ctx, state, t, fever) {
      // Deep space gradient
      const bg = ctx.createLinearGradient(0, 0, 0, BOARD_H);
      if (fever) {
        bg.addColorStop(0, '#120826');
        bg.addColorStop(0.5, '#170d33');
        bg.addColorStop(1, '#09091f');
      } else {
        bg.addColorStop(0, '#070b1a');
        bg.addColorStop(0.52, '#0a1026');
        bg.addColorStop(1, '#050814');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, BOARD_W, BOARD_H);

      // Soft top aurora cone from launcher
      const cone = ctx.createRadialGradient(P.LAUNCHER_X, 30, 12, P.LAUNCHER_X, 170, 340);
      if (fever) {
        cone.addColorStop(0, 'rgba(224, 72, 255, 0.24)');
        cone.addColorStop(0.5, 'rgba(56, 242, 255, 0.09)');
        cone.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        cone.addColorStop(0, 'rgba(56, 242, 255, 0.14)');
        cone.addColorStop(0.55, 'rgba(139, 92, 246, 0.05)');
        cone.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = cone;
      ctx.fillRect(0, 0, BOARD_W, BOARD_H);

      // Subtle geometric astrolabe rings in center
      ctx.save();
      ctx.translate(BOARD_W / 2, 430);
      ctx.strokeStyle = fever ? 'rgba(224, 72, 255, 0.09)' : 'rgba(110, 170, 255, 0.055)';
      ctx.lineWidth = 1;
      const radii = [95, 175, 255];
      for (let i = 0; i < radii.length; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, radii[i], 0, Math.PI * 2);
        ctx.stroke();
      }
      // Subtle rotating diamond reticle
      ctx.rotate(t * 0.06);
      ctx.strokeStyle = fever ? 'rgba(255, 184, 48, 0.08)' : 'rgba(56, 242, 255, 0.045)';
      ctx.strokeRect(-140, -140, 280, 280);
      ctx.restore();

      // Twinkling stars
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const alpha = 0.18 + 0.45 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
        ctx.fillStyle = `hsla(${s.hue}, 90%, 80%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawRailTracks(ctx, pegs) {
      ctx.save();
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1.1;
      ctx.strokeStyle = 'rgba(130, 185, 255, 0.14)';
      const drawnOrbits = new Set();

      for (let i = 0; i < pegs.length; i++) {
        const p = pegs[i];
        if (!p.motion) continue;
        const m = p.motion;
        if (m.kind === 'linear') {
          ctx.beginPath();
          ctx.moveTo(m.ax, m.ay);
          ctx.lineTo(m.bx, m.by);
          ctx.stroke();
        } else if (m.kind === 'orbit') {
          const key = `${Math.round(m.cx)}_${Math.round(m.cy)}_${Math.round(m.rx)}`;
          if (!drawnOrbits.has(key)) {
            drawnOrbits.add(key);
            ctx.beginPath();
            ctx.ellipse(m.cx, m.cy, m.rx, m.ry, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }

    _drawArenaWalls(ctx, state, t, fever) {
      const pad = P.WALL_PAD;
      ctx.save();
      ctx.strokeStyle = fever
        ? `hsla(${(t * 90) % 360}, 95%, 65%, 0.55)`
        : 'rgba(56, 242, 255, 0.22)';
      ctx.lineWidth = 2;

      // Left, Top, Right prism walls
      ctx.beginPath();
      ctx.moveTo(pad, BOARD_H - 12);
      ctx.lineTo(pad, pad);
      ctx.lineTo(BOARD_W - pad, pad);
      ctx.lineTo(BOARD_W - pad, BOARD_H - 12);
      ctx.stroke();

      // Wall impact pulses
      if (state.wallFlashes) {
        for (let i = 0; i < state.wallFlashes.length; i++) {
          const wf = state.wallFlashes[i];
          const alpha = wf.life / wf.maxLife;
          const grad = ctx.createRadialGradient(wf.x, wf.y, 2, wf.x, wf.y, 58);
          grad.addColorStop(0, `rgba(56, 242, 255, ${alpha * 0.85})`);
          grad.addColorStop(1, 'rgba(56, 242, 255, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(wf.x, wf.y, 58, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Subtle abyss fade at the bottom
      const abyss = ctx.createLinearGradient(0, BOARD_H - 42, 0, BOARD_H);
      abyss.addColorStop(0, 'rgba(255, 59, 107, 0)');
      abyss.addColorStop(1, 'rgba(255, 59, 107, 0.14)');
      ctx.fillStyle = abyss;
      ctx.fillRect(pad, BOARD_H - 42, BOARD_W - pad * 2, 42);
      ctx.restore();
    }

    _drawPhoenixShield(ctx, state, t) {
      if (!state.phoenixCharges || state.phoenixCharges <= 0) return;
      const y = BOARD_H - 8;
      ctx.save();
      const pulse = 0.65 + 0.35 * Math.sin(t * 5);
      const grad = ctx.createLinearGradient(P.WALL_PAD, y, BOARD_W - P.WALL_PAD, y);
      grad.addColorStop(0, 'rgba(255, 184, 48, 0.1)');
      grad.addColorStop(0.5, `rgba(255, 200, 72, ${0.85 * pulse})`);
      grad.addColorStop(1, 'rgba(255, 184, 48, 0.1)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(P.WALL_PAD + 6, y);
      ctx.lineTo(BOARD_W - P.WALL_PAD - 6, y);
      ctx.stroke();

      ctx.font = '700 10px monospace';
      ctx.fillStyle = 'rgba(255, 214, 110, 0.82)';
      ctx.textAlign = 'center';
      ctx.fillText(`🛡️ PHOENIX SHIELD x${state.phoenixCharges}`, BOARD_W / 2, y - 5);
      ctx.restore();
    }

    _drawAimTrajectory(ctx, traj, t, fever) {
      const pts = traj.points;
      if (!pts || pts.length < 2) return;

      let beamColor = '56, 242, 255';
      if (fever) beamColor = '224, 72, 255';
      else if (traj.hitPeg) {
        if (traj.hitPeg.type === 'gold') beamColor = '255, 184, 48';
        else if (traj.hitPeg.type === 'prism') beamColor = '224, 72, 255';
        else if (traj.hitPeg.type === 'nova') beamColor = '255, 72, 118';
        else if (traj.hitPeg.type === 'tesla') beamColor = '167, 139, 250';
      }

      ctx.save();
      // Soft outer beam
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.strokeStyle = `rgba(${beamColor}, 0.2)`;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Animated crisp optical dashes
      ctx.setLineDash([7, 9]);
      ctx.lineDashOffset = -(t * 58);
      ctx.strokeStyle = `rgba(${beamColor}, 0.88)`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw glowing reticle dots at bounce points
      for (let i = 0; i < traj.bouncePoints.length; i++) {
        const bp = traj.bouncePoints[i];
        const pulse = 5.5 + Math.sin(t * 8 + i) * 1.5;
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, pulse, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${beamColor}, 0.9)`;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(bp.x, bp.y, 2.4, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      }
      ctx.restore();
    }

    _drawLauncher(ctx, state, t, fever) {
      const x = P.LAUNCHER_X;
      const y = P.LAUNCHER_Y;
      const angle = state.aimAngle;
      const recoil = state.launcherRecoil || 0;

      ctx.save();
      ctx.translate(x, y);

      // Top mounting halo
      const halo = ctx.createRadialGradient(0, 0, 8, 0, 0, 42);
      halo.addColorStop(0, fever ? 'rgba(224, 72, 255, 0.35)' : 'rgba(56, 242, 255, 0.28)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.fill();

      // Rotating prism turret barrel
      ctx.save();
      ctx.rotate(angle - Math.PI / 2);
      ctx.translate(0, -recoil * 7);

      // Barrel prongs
      ctx.fillStyle = '#121c3d';
      ctx.strokeStyle = fever ? '#e048ff' : '#38f2ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-13, 6);
      ctx.lineTo(-9, 32);
      ctx.lineTo(-4, 28);
      ctx.lineTo(-4, 10);
      ctx.lineTo(4, 10);
      ctx.lineTo(4, 28);
      ctx.lineTo(9, 32);
      ctx.lineTo(13, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Loaded energy orb preview inside chamber
      if (state.mode === 'aiming' && state.orbsLeft > 0) {
        const orbGlow = 0.8 + 0.2 * Math.sin(t * 6);
        const orbGrad = ctx.createRadialGradient(-2, 16, 1, 0, 18, 9);
        orbGrad.addColorStop(0, '#ffffff');
        orbGrad.addColorStop(0.5, fever ? '#f0abfc' : '#38f2ff');
        orbGrad.addColorStop(1, fever ? '#c026d3' : '#0284c7');
        ctx.fillStyle = orbGrad;
        ctx.globalAlpha = orbGlow;
        ctx.beginPath();
        ctx.arc(0, 18, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      // Turret hexagonal hub
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const px = Math.cos(a) * 18;
        const py = Math.sin(a) * 18;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = '#0c132d';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = fever ? '#ffb830' : 'rgba(56, 242, 255, 0.85)';
      ctx.stroke();

      // Core prism diamond
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fillStyle = fever ? '#ffb830' : '#38f2ff';
      ctx.fill();

      ctx.restore();
    }

    _drawPegs(ctx, pegs, t, fever) {
      for (let i = 0; i < pegs.length; i++) {
        const p = pegs[i];
        if (p.dead) continue;

        ctx.save();
        ctx.translate(p.x, p.y);

        const flash = p.hitFlash || 0;
        const scale = 1 + flash * 0.28;
        ctx.scale(scale, scale);

        if (p.type === 'gravity') {
          this._drawGravityPeg(ctx, p, t);
        } else if (p.type === 'gold') {
          this._drawGoldPeg(ctx, p, t, flash);
        } else if (p.type === 'prism') {
          this._drawPrismPeg(ctx, p, t, flash);
        } else if (p.type === 'nova') {
          this._drawNovaPeg(ctx, p, t, flash);
        } else if (p.type === 'tesla') {
          this._drawTeslaPeg(ctx, p, t, flash);
        } else {
          this._drawCyanPeg(ctx, p, t, flash, fever);
        }

        ctx.restore();
      }
    }

    _drawCyanPeg(ctx, p, t, flash, fever) {
      const r = p.r;
      const lit = p.lit;
      const glowR = lit ? r * 2.4 : r * 1.65;
      const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, glowR);
      if (lit) {
        glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        glow.addColorStop(0.45, 'rgba(56, 242, 255, 0.65)');
        glow.addColorStop(1, 'rgba(56, 242, 255, 0)');
      } else {
        glow.addColorStop(0, fever ? 'rgba(224, 72, 255, 0.35)' : 'rgba(56, 242, 255, 0.28)');
        glow.addColorStop(1, 'rgba(56, 242, 255, 0)');
      }
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();

      const body = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
      if (lit || flash > 0.3) {
        body.addColorStop(0, '#ffffff');
        body.addColorStop(0.55, '#99f6ff');
        body.addColorStop(1, '#06b6d4');
      } else {
        body.addColorStop(0, '#a5f3fc');
        body.addColorStop(0.5, '#22d3ee');
        body.addColorStop(1, '#0e4d82');
      }
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.lineWidth = lit ? 2 : 1.2;
      ctx.strokeStyle = lit ? '#ffffff' : 'rgba(186, 246, 255, 0.72)';
      ctx.stroke();

      // Inner crystal facet glint
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(-r * 0.32, -r * 0.32, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
    }

    _drawGoldPeg(ctx, p, t, flash) {
      const r = p.r;
      const lit = p.lit;
      const pulse = 0.88 + 0.12 * Math.sin(t * 4.5 + p.pulsePhase);

      // Radiant amber aura
      const auraR = (lit ? r * 2.9 : r * 2.1) * pulse;
      const aura = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, auraR);
      aura.addColorStop(0, lit ? 'rgba(255, 250, 210, 0.95)' : 'rgba(255, 196, 61, 0.55)');
      aura.addColorStop(0.5, 'rgba(255, 128, 36, 0.24)');
      aura.addColorStop(1, 'rgba(255, 128, 36, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Rotating outer sun-ring
      ctx.save();
      ctx.rotate(t * (lit ? 2.8 : 0.85) + p.pulsePhase);
      ctx.strokeStyle = lit ? 'rgba(255, 255, 255, 0.9)' : 'rgba(255, 214, 102, 0.55)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 3.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Faceted hexagonal gold core
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, 1, 0, 0, r);
      if (lit || flash > 0.3) {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.45, '#fef08a');
        grad.addColorStop(1, '#f97316');
      } else {
        grad.addColorStop(0, '#fff7cc');
        grad.addColorStop(0.45, '#ffb830');
        grad.addColorStop(1, '#c2410c');
      }
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#fffbeb';
      ctx.stroke();

      // Center diamond highlight
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42);
      ctx.lineTo(r * 0.34, 0);
      ctx.lineTo(0, r * 0.42);
      ctx.lineTo(-r * 0.34, 0);
      ctx.closePath();
      ctx.fill();
    }

    _drawPrismPeg(ctx, p, t, flash) {
      const r = p.r;
      const lit = p.lit;

      // Chromatic dispersion halo
      const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 2.3);
      halo.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      halo.addColorStop(0.45, 'rgba(224, 72, 255, 0.42)');
      halo.addColorStop(0.75, 'rgba(56, 242, 255, 0.18)');
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.3, 0, Math.PI * 2);
      ctx.fill();

      // Rotating prism crystal diamond
      ctx.save();
      ctx.rotate(Math.sin(t * 1.4 + p.pulsePhase) * 0.28 + (lit ? t * 3 : 0));
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.lineTo(r * 1.02, 0);
      ctx.lineTo(0, r * 1.15);
      ctx.lineTo(-r * 1.02, 0);
      ctx.closePath();

      const grad = ctx.createLinearGradient(-r, -r, r, r);
      grad.addColorStop(0, '#38f2ff');
      grad.addColorStop(0.5, lit || flash > 0.3 ? '#ffffff' : '#e879f9');
      grad.addColorStop(1, '#ffb830');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      // Internal split facets
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.lineTo(0, r * 1.15);
      ctx.moveTo(-r * 1.02, 0);
      ctx.lineTo(r * 1.02, 0);
      ctx.stroke();
      ctx.restore();
    }

    _drawNovaPeg(ctx, p, t, flash) {
      const r = p.r;
      const pulse = 0.85 + 0.15 * Math.sin(t * 7 + p.pulsePhase);

      // Warning pulse ring
      ctx.strokeStyle = `rgba(255, 59, 107, ${0.32 * pulse})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.5 + 0.3 * pulse), 0, Math.PI * 2);
      ctx.stroke();

      const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 2.4);
      aura.addColorStop(0, 'rgba(255, 240, 200, 0.9)');
      aura.addColorStop(0.45, 'rgba(255, 59, 107, 0.55)');
      aura.addColorStop(1, 'rgba(255, 59, 107, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.4, 0, Math.PI * 2);
      ctx.fill();

      // 8-point starburst bomb core
      ctx.save();
      ctx.rotate(t * 1.1 + p.pulsePhase);
      ctx.beginPath();
      const spikes = 8;
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? r * 1.12 : r * 0.68;
        const a = (i / (spikes * 2)) * Math.PI * 2;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = flash > 0.2 ? '#ffffff' : '#ff3b6b';
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = '#fff5d6';
      ctx.fill();
      ctx.restore();
    }

    _drawTeslaPeg(ctx, p, t, flash) {
      const r = p.r;
      const lit = p.lit;

      const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 2.3);
      aura.addColorStop(0, 'rgba(233, 213, 255, 0.85)');
      aura.addColorStop(0.5, 'rgba(139, 92, 246, 0.45)');
      aura.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.3, 0, Math.PI * 2);
      ctx.fill();

      // Outer electric ring
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      const grad = ctx.createRadialGradient(0, 0, 1, 0, 0, r);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.5, lit || flash > 0.2 ? '#e9d5ff' : '#a78bfa');
      grad.addColorStop(1, '#5b21b6');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#ddd6fe';
      ctx.stroke();

      // Tiny bolt glyph inside
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(2, -7);
      ctx.lineTo(-4, 1);
      ctx.lineTo(0, 1);
      ctx.lineTo(-2, 7);
      ctx.lineTo(4, -1);
      ctx.lineTo(0, -1);
      ctx.closePath();
      ctx.fill();

      // Live micro-sparks around coil
      const sparkAngle = (t * 5.2 + p.pulsePhase) % (Math.PI * 2);
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, r + 4, sparkAngle, sparkAngle + 0.9);
      ctx.stroke();
    }

    _drawGravityPeg(ctx, p, t) {
      const r = p.r;

      // Gravitational field boundary ring
      ctx.save();
      ctx.strokeStyle = 'rgba(139, 92, 246, 0.16)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([4, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, p.gravityRange * 0.65, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Accretion vortex glow
      const glow = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 3.1);
      glow.addColorStop(0, 'rgba(0, 0, 0, 0.95)');
      glow.addColorStop(0.38, 'rgba(139, 92, 246, 0.6)');
      glow.addColorStop(0.65, 'rgba(56, 242, 255, 0.22)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, r * 3.1, 0, Math.PI * 2);
      ctx.fill();

      // Swirling spiral arcs
      ctx.rotate(-t * 1.9 + p.pulsePhase);
      for (let i = 0; i < 3; i++) {
        ctx.rotate((Math.PI * 2) / 3);
        ctx.strokeStyle = i === 0 ? 'rgba(56, 242, 255, 0.8)' : 'rgba(192, 132, 252, 0.72)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, r + 5, 0, 1.3);
        ctx.stroke();
      }

      // Black-hole event horizon core
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
      ctx.fillStyle = '#04050c';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#38f2ff';
      ctx.stroke();
      ctx.restore();
    }

    _drawCatcher(ctx, catcher, state, t, fever) {
      if (!catcher) return;
      const x = catcher.x;
      const y = catcher.y;
      const w = catcher.width;
      const half = w * 0.5;
      const pulseReady = state.pulseCooldown <= 0;

      ctx.save();
      ctx.translate(x, y);

      // Soft upward magnetic basin light
      const beam = ctx.createLinearGradient(0, -32, 0, 10);
      beam.addColorStop(0, 'rgba(52, 245, 153, 0)');
      beam.addColorStop(1, pulseReady ? 'rgba(52, 245, 153, 0.28)' : 'rgba(56, 242, 255, 0.14)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(-half + 6, -26);
      ctx.lineTo(half - 6, -26);
      ctx.lineTo(half - 2, 6);
      ctx.lineTo(-half + 2, 6);
      ctx.closePath();
      ctx.fill();

      // Catch flash highlight
      if (catcher.flash > 0) {
        const cg = ctx.createRadialGradient(0, 0, 5, 0, 0, half * 1.25);
        cg.addColorStop(0, `rgba(52, 245, 153, ${catcher.flash * 0.75})`);
        cg.addColorStop(1, 'rgba(52, 245, 153, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(0, 0, half * 1.25, 0, Math.PI * 2);
        ctx.fill();
      }

      // Curved cradle body
      ctx.beginPath();
      ctx.moveTo(-half, -4);
      ctx.quadraticCurveTo(0, 15, half, -4);
      ctx.lineTo(half - 5, 10);
      ctx.quadraticCurveTo(0, 24, -half + 5, 10);
      ctx.closePath();

      const grad = ctx.createLinearGradient(-half, 0, half, 0);
      grad.addColorStop(0, '#0ea5e9');
      grad.addColorStop(0.5, pulseReady ? '#34f599' : '#38f2ff');
      grad.addColorStop(1, '#0ea5e9');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#eafff5';
      ctx.stroke();

      // End-cap pinball bumper nodes
      const caps = [-half, half];
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(caps[i], -4, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = fever ? '#ffb830' : '#ffffff';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#34f599';
        ctx.stroke();
      }

      // Subtle "+1 ORB" micro label inside cradle
      ctx.font = '800 9px monospace';
      ctx.fillStyle = 'rgba(234, 255, 245, 0.88)';
      ctx.textAlign = 'center';
      ctx.fillText(pulseReady ? '⚡ +1 ORB' : '+1 ORB', 0, 14);

      ctx.restore();
    }

    _drawBalls(ctx, balls, t, fever) {
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (b.dead) continue;

        const hue = fever
          ? (t * 240 + i * 70) % 360
          : b.chargedTime > 0
            ? 150
            : null;

        // Tapered glowing ribbon trail
        const trail = b.trail;
        if (trail.length > 1) {
          for (let j = 1; j < trail.length; j++) {
            const frac = j / trail.length;
            const p0 = trail[j - 1];
            const p1 = trail[j];
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.lineCap = 'round';
            ctx.lineWidth = b.r * 1.55 * frac;
            if (hue !== null) {
              ctx.strokeStyle = `hsla(${(hue + j * 8) % 360}, 95%, 65%, ${frac * 0.48})`;
            } else {
              ctx.strokeStyle = b.color === '#e048ff'
                ? `rgba(224, 72, 255, ${frac * 0.45})`
                : b.color === '#ffb830'
                  ? `rgba(255, 184, 48, ${frac * 0.45})`
                  : `rgba(56, 242, 255, ${frac * 0.46})`;
            }
            ctx.stroke();
          }
        }

        // Outer aura
        const glow = ctx.createRadialGradient(b.x, b.y, 1, b.x, b.y, b.r * 2.8);
        if (hue !== null) {
          glow.addColorStop(0, `hsla(${hue}, 100%, 88%, 0.9)`);
          glow.addColorStop(0.5, `hsla(${hue}, 95%, 60%, 0.42)`);
          glow.addColorStop(1, 'rgba(0,0,0,0)');
        } else {
          glow.addColorStop(0, 'rgba(255,255,255,0.95)');
          glow.addColorStop(0.45, b.color === '#e048ff' ? 'rgba(224,72,255,0.5)' : 'rgba(56,242,255,0.52)');
          glow.addColorStop(1, 'rgba(0,0,0,0)');
        }
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r * 2.8, 0, Math.PI * 2);
        ctx.fill();

        // Crisp glowing sphere
        const sphere = ctx.createRadialGradient(b.x - 2.5, b.y - 2.5, 1, b.x, b.y, b.r);
        sphere.addColorStop(0, '#ffffff');
        sphere.addColorStop(0.55, hue !== null ? `hsl(${hue}, 95%, 72%)` : b.color);
        sphere.addColorStop(1, '#1e3a8a');
        ctx.fillStyle = sphere;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawLightning(ctx, bolts) {
      if (!bolts || !bolts.length) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < bolts.length; i++) {
        const bolt = bolts[i];
        const alpha = bolt.life / bolt.maxLife;
        const pts = bolt.points;
        if (pts.length < 2) continue;

        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let j = 1; j < pts.length; j++) {
          ctx.lineTo(pts[j].x, pts[j].y);
        }

        // Outer violet glow
        ctx.strokeStyle = `rgba(167, 139, 250, ${alpha * 0.85})`;
        ctx.lineWidth = 6 * alpha;
        ctx.stroke();

        // Inner white bolt core
        ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = 2.2 * alpha;
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawShockwaves(ctx, waves) {
      if (!waves || !waves.length) return;
      ctx.save();
      for (let i = 0; i < waves.length; i++) {
        const w = waves[i];
        const prog = 1 - w.life / w.maxLife;
        const radius = w.startR + (w.endR - w.startR) * (1 - Math.pow(1 - prog, 2.4));
        const alpha = (w.life / w.maxLife) * (w.alpha || 0.9);

        ctx.beginPath();
        ctx.arc(w.x, w.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = w.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = (w.lineWidth || 4) * (1 - prog * 0.65);
        ctx.stroke();

        if (w.fill) {
          ctx.fillStyle = w.color;
          ctx.globalAlpha = alpha * 0.16;
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    _drawParticles(ctx, particles) {
      if (!particles || !particles.length) return;
      ctx.save();
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;

        if (p.shape === 'shard') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          const s = p.size * (0.4 + 0.6 * alpha);
          ctx.beginPath();
          ctx.moveTo(0, -s * 1.4);
          ctx.lineTo(s * 0.8, s * 0.9);
          ctx.lineTo(-s * 0.8, s * 0.9);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (0.45 + 0.55 * alpha), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    _drawFloatTexts(ctx, texts) {
      if (!texts || !texts.length) return;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < texts.length; i++) {
        const ft = texts[i];
        const prog = 1 - ft.life / ft.maxLife;
        const alpha = prog < 0.7 ? 1 : (1 - prog) / 0.3;
        const scale = prog < 0.14 ? 0.72 + (prog / 0.14) * 0.38 : 1.0;

        ctx.save();
        ctx.translate(ft.x, ft.y);
        ctx.scale(scale, scale);
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.font = `800 ${ft.size || 15}px 'Segoe UI', 'PingFang SC', sans-serif`;

        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(5, 8, 20, 0.85)';
        ctx.strokeText(ft.text, 0, 0);

        ctx.fillStyle = ft.color || '#ffffff';
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  global.PRISMA = global.PRISMA || {};
  global.PRISMA.Renderer = Renderer;
})(window);
