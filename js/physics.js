/* ==========================================================================
   PRISMA · 折光弹球局 — 2D Kinetic Physics & Optical Trajectory Predictor
   Sub-stepped circle collision, moving rails/orbits, gravity wells,
   gold magnetism, catcher cradle, and exact raycast/stepped aiming preview.
   ========================================================================== */

(function (global) {
  'use strict';

  const BOARD_W = 540;
  const BOARD_H = 860;
  const LAUNCHER_X = BOARD_W / 2;
  const LAUNCHER_Y = 58;
  const BALL_RADIUS = 8.5;
  const GRAVITY = 650;
  const LAUNCH_SPEED = 740;
  const MAX_SPEED = 1120;
  const RESTITUTION_PEG = 0.84;
  const RESTITUTION_WALL = 0.86;
  const WALL_PAD = 14;
  const CATCHER_Y = 816;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function updatePegMotions(pegs, dt, elapsed) {
    for (let i = 0; i < pegs.length; i++) {
      const p = pegs[i];
      if (p.dead) continue;
      if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 3.2);
      if (p.slingshotCooldown > 0) p.slingshotCooldown = Math.max(0, p.slingshotCooldown - dt);
      if (p.lit) p.litTime += dt;

      if (!p.motion) {
        p.vx = 0;
        p.vy = 0;
        continue;
      }

      const prevX = p.x;
      const prevY = p.y;
      const m = p.motion;

      if (m.kind === 'orbit') {
        const a = m.phase + elapsed * m.speed;
        p.x = m.cx + Math.cos(a) * m.rx;
        p.y = m.cy + Math.sin(a) * m.ry;
      } else if (m.kind === 'linear') {
        const t = 0.5 + 0.5 * Math.sin(elapsed * m.speed + m.phase);
        p.x = m.ax + (m.bx - m.ax) * t;
        p.y = m.ay + (m.by - m.ay) * t;
      }

      if (dt > 0.0001) {
        p.vx = (p.x - prevX) / dt;
        p.vy = (p.y - prevY) / dt;
      }
    }
  }

  function createBall(x, y, vx, vy, opts = {}) {
    return {
      x,
      y,
      vx,
      vy,
      r: opts.r || BALL_RADIUS,
      color: opts.color || '#38f2ff',
      isSplit: !!opts.isSplit,
      trail: [],
      age: 0,
      stuckTimer: 0,
      lastCheckX: x,
      lastCheckY: y,
      chargedTime: opts.chargedTime || 0,
      wallBoostCooldown: 0,
      lastHitPegId: -1,
      samePegHits: 0,
      dead: false
    };
  }

  function stepBalls(balls, pegs, catcher, stats, dt, callbacks) {
    const SUBSTEPS = 4;
    const sdt = dt / SUBSTEPS;

    for (let bIdx = 0; bIdx < balls.length; bIdx++) {
      const b = balls[bIdx];
      if (b.dead) continue;

      b.age += dt;
      if (b.chargedTime > 0) b.chargedTime = Math.max(0, b.chargedTime - dt);
      if (b.wallBoostCooldown > 0) b.wallBoostCooldown = Math.max(0, b.wallBoostCooldown - dt);

      for (let s = 0; s < SUBSTEPS; s++) {
        // 1. Gravity
        b.vy += GRAVITY * sdt;

        // 2. Gravity Singularity Wells + Gold Magnet Relic
        for (let i = 0; i < pegs.length; i++) {
          const p = pegs[i];
          if (p.dead) continue;

          if (p.type === 'gravity') {
            const dx = p.x - b.x;
            const dy = p.y - b.y;
            const d2 = dx * dx + dy * dy;
            const maxR = p.gravityRange;
            if (d2 < maxR * maxR && d2 > 64) {
              const d = Math.sqrt(d2);
              // Smooth inverse-distance pull that bends paths without sucking forever
              const falloff = 1 - d / maxR;
              const accel = p.gravityStrength * (0.45 + 1.35 * falloff);
              b.vx += (dx / d) * accel * sdt;
              b.vy += (dy / d) * accel * sdt;

              // Award slingshot bonus when zipping near a gravity well
              if (d < p.r + 36 && p.slingshotCooldown <= 0) {
                p.slingshotCooldown = 1.1;
                if (callbacks && callbacks.onGravitySlingshot) {
                  callbacks.onGravitySlingshot(b, p);
                }
              }
            }
          } else if (p.type === 'gold' && !p.lit && stats.goldMagnetStrength > 0) {
            const dx = p.x - b.x;
            const dy = p.y - b.y;
            const d2 = dx * dx + dy * dy;
            const range = stats.goldMagnetRange;
            if (d2 < range * range && d2 > 100) {
              const d = Math.sqrt(d2);
              const pull = stats.goldMagnetStrength * (1 - d / range);
              b.vx += (dx / d) * pull * sdt;
              b.vy += (dy / d) * pull * sdt;
            }
          }
        }

        // Clamp max speed & gentle air drag so things stay legible and controllable
        const speedSq = b.vx * b.vx + b.vy * b.vy;
        if (speedSq > MAX_SPEED * MAX_SPEED) {
          const inv = MAX_SPEED / Math.sqrt(speedSq);
          b.vx *= inv;
          b.vy *= inv;
        }

        // 3. Integrate position
        b.x += b.vx * sdt;
        b.y += b.vy * sdt;

        // 4. Arena Walls
        if (b.x - b.r < WALL_PAD) {
          b.x = WALL_PAD + b.r;
          b.vx = Math.abs(b.vx) * RESTITUTION_WALL;
          if (Math.abs(b.vx) < 95) b.vx = 95;
          if (callbacks && callbacks.onWallHit) callbacks.onWallHit(b, 'left');
        } else if (b.x + b.r > BOARD_W - WALL_PAD) {
          b.x = BOARD_W - WALL_PAD - b.r;
          b.vx = -Math.abs(b.vx) * RESTITUTION_WALL;
          if (Math.abs(b.vx) < 95) b.vx = -95;
          if (callbacks && callbacks.onWallHit) callbacks.onWallHit(b, 'right');
        }

        if (b.y - b.r < WALL_PAD) {
          b.y = WALL_PAD + b.r;
          b.vy = Math.abs(b.vy) * RESTITUTION_WALL;
          if (callbacks && callbacks.onWallHit) callbacks.onWallHit(b, 'top');
        }

        // 5. Peg Collisions
        for (let i = 0; i < pegs.length; i++) {
          const p = pegs[i];
          if (p.dead) continue;

          const dx = b.x - p.x;
          const dy = b.y - p.y;
          const minDist = b.r + p.r;
          const distSq = dx * dx + dy * dy;

          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq) || 0.001;
            const nx = dx / dist;
            const ny = dy / dist;

            // Check Quantum Pierce relic for non-gravity pegs
            const curSpeed = Math.hypot(b.vx, b.vy);
            const canPierce =
              p.type !== 'gravity' &&
              !p.lit &&
              stats.pierceChance > 0 &&
              curSpeed > 440 &&
              Math.random() < stats.pierceChance;

            if (canPierce) {
              // Slice straight through with slight energy spark!
              if (callbacks && callbacks.onPegHit) {
                callbacks.onPegHit(b, p, nx, ny, true);
              }
              continue;
            }

            // Separate overlap cleanly
            const overlap = minDist - dist + 0.35;
            b.x += nx * overlap;
            b.y += ny * overlap;

            // Relative velocity against possibly moving peg
            const rvx = b.vx - p.vx;
            const rvy = b.vy - p.vy;
            const vn = rvx * nx + rvy * ny;

            if (vn < 0) {
              const bounce = p.type === 'gravity' ? 1.04 : RESTITUTION_PEG;
              const j = -(1 + bounce) * vn;
              b.vx += nx * j + p.vx * 0.25;
              b.vy += ny * j + p.vy * 0.25;

              // Ensure minimum liveliness so balls never sit flat on top of a peg
              const newSpd = Math.hypot(b.vx, b.vy);
              if (newSpd < 155) {
                const kick = 165 / Math.max(newSpd, 1);
                b.vx *= kick;
                b.vy *= kick;
              }
              // Break vertical-lock dead-center bounces
              if (Math.abs(nx) < 0.05 && Math.abs(b.vx) < 28) {
                b.vx += (Math.random() < 0.5 ? -1 : 1) * 48;
              }
            }

            // Track repeated hits on the same peg to prevent oscillation traps
            if (b.lastHitPegId === p.id) {
              b.samePegHits++;
            } else {
              b.lastHitPegId = p.id;
              b.samePegHits = 1;
            }

            if (callbacks && callbacks.onPegHit) {
              callbacks.onPegHit(b, p, nx, ny, false);
            }

            // If a ball bounces on the exact same lit peg 3+ times, pop it immediately
            if (b.samePegHits >= 3 && p.type !== 'gravity' && !p.dead) {
              p.dead = true;
              b.samePegHits = 0;
              if (callbacks && callbacks.onPegPop) {
                callbacks.onPegPop(p);
              }
            }
          }
        }

        // 6. Bottom Energy Catcher Cradle
        if (catcher && !b.dead) {
          const halfW = catcher.width * 0.5;
          const left = catcher.x - halfW;
          const right = catcher.x + halfW;
          const topY = catcher.y - 11;
          const botY = catcher.y + 18;

          // Side rim bumpers on the catcher cradle (fun pinball-like rim kicks!)
          const rimRadius = 8;
          const rims = [
            { x: left, y: catcher.y - 4 },
            { x: right, y: catcher.y - 4 }
          ];
          let hitRim = false;
          for (let rIdx = 0; rIdx < 2; rIdx++) {
            const rim = rims[rIdx];
            const dx = b.x - rim.x;
            const dy = b.y - rim.y;
            const minD = b.r + rimRadius;
            const d2 = dx * dx + dy * dy;
            if (d2 < minD * minD && b.y < catcher.y + 4) {
              const d = Math.sqrt(d2) || 0.001;
              const nx = dx / d;
              const ny = dy / d;
              b.x += nx * (minD - d + 0.5);
              b.y += ny * (minD - d + 0.5);
              const vn = b.vx * nx + b.vy * ny;
              if (vn < 0) {
                b.vx -= 1.85 * vn * nx;
                b.vy -= 1.85 * vn * ny;
              }
              hitRim = true;
              if (callbacks && callbacks.onWallHit) callbacks.onWallHit(b, 'rim');
            }
          }

          // Inside the glowing cradle pocket -> Catch & refund +1 Orb!
          if (!hitRim && b.vy > 0 && b.y >= topY && b.y <= botY && b.x > left + 6 && b.x < right - 6) {
            b.dead = true;
            if (callbacks && callbacks.onBallCaught) {
              callbacks.onBallCaught(b);
            }
            break;
          }
        }

        // 7. Bottom Abyss Exit (or Phoenix Shield Save!)
        if (!b.dead && b.y - b.r > BOARD_H + 14) {
          let saved = false;
          if (callbacks && callbacks.onBallDrain) {
            saved = callbacks.onBallDrain(b) === true;
          }
          if (!saved) {
            b.dead = true;
            break;
          }
        }
      }

      // Record luminous motion trail
      if (!b.dead) {
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 22) b.trail.shift();

        // Anti-stuck safeguard
        b.stuckTimer += dt;
        if (b.stuckTimer >= 0.85) {
          const moved = Math.hypot(b.x - b.lastCheckX, b.y - b.lastCheckY);
          b.lastCheckX = b.x;
          b.lastCheckY = b.y;
          b.stuckTimer = 0;

          if (moved < 18) {
            // Pop nearest lit peg if trapping the ball, and nudge upward/sideways
            let nearest = null;
            let bestD = 54;
            for (const p of pegs) {
              if (p.dead || p.type === 'gravity') continue;
              const d = Math.hypot(p.x - b.x, p.y - b.y);
              if (d < bestD) {
                bestD = d;
                nearest = p;
              }
            }
            if (nearest) {
              nearest.dead = true;
              if (callbacks && callbacks.onPegPop) callbacks.onPegPop(nearest);
            }
            b.vx += (Math.random() < 0.5 ? -1 : 1) * 170;
            b.vy -= 210;
          }
        }
      }
    }
  }

  // Exact physics-stepped aiming laser preview (with wall + peg refraction bounces!)
  function predictTrajectory(angle, pegs, stats) {
    const points = [];
    let x = LAUNCHER_X + Math.cos(angle) * 28;
    let y = LAUNCHER_Y + Math.sin(angle) * 28;
    let vx = Math.cos(angle) * LAUNCH_SPEED;
    let vy = Math.sin(angle) * LAUNCH_SPEED;

    const maxBounces = stats ? stats.aimBounceDepth : 1;
    const maxSteps = Math.round(52 * (stats ? stats.aimLengthMult : 1));
    const dt = 0.011;
    let bounces = 0;
    let hitPeg = null;
    const bouncePoints = [];

    points.push({ x, y });

    for (let step = 0; step < maxSteps; step++) {
      vy += GRAVITY * dt;

      // Apply gravity well curvature to preview so players can plan curved trick shots!
      for (let i = 0; i < pegs.length; i++) {
        const p = pegs[i];
        if (p.dead || p.type !== 'gravity') continue;
        const dx = p.x - x;
        const dy = p.y - y;
        const d2 = dx * dx + dy * dy;
        const maxR = p.gravityRange;
        if (d2 < maxR * maxR && d2 > 64) {
          const d = Math.sqrt(d2);
          const falloff = 1 - d / maxR;
          const accel = p.gravityStrength * (0.45 + 1.35 * falloff);
          vx += (dx / d) * accel * dt;
          vy += (dy / d) * accel * dt;
        }
      }

      x += vx * dt;
      y += vy * dt;

      // Wall bounce
      if (x - BALL_RADIUS < WALL_PAD) {
        x = WALL_PAD + BALL_RADIUS;
        vx = Math.abs(vx) * RESTITUTION_WALL;
        bouncePoints.push({ x, y, kind: 'wall' });
        bounces++;
      } else if (x + BALL_RADIUS > BOARD_W - WALL_PAD) {
        x = BOARD_W - WALL_PAD - BALL_RADIUS;
        vx = -Math.abs(vx) * RESTITUTION_WALL;
        bouncePoints.push({ x, y, kind: 'wall' });
        bounces++;
      }

      // Peg impact check
      let collided = false;
      for (let i = 0; i < pegs.length; i++) {
        const p = pegs[i];
        if (p.dead) continue;
        const dx = x - p.x;
        const dy = y - p.y;
        const minDist = BALL_RADIUS + p.r;
        const d2 = dx * dx + dy * dy;
        if (d2 < minDist * minDist) {
          const d = Math.sqrt(d2) || 0.001;
          const nx = dx / d;
          const ny = dy / d;
          x = p.x + nx * (minDist + 0.5);
          y = p.y + ny * (minDist + 0.5);
          const vn = vx * nx + vy * ny;
          if (vn < 0) {
            vx -= (1 + RESTITUTION_PEG) * vn * nx;
            vy -= (1 + RESTITUTION_PEG) * vn * ny;
          }
          if (!hitPeg) hitPeg = p;
          bouncePoints.push({ x, y, kind: p.type });
          bounces++;
          collided = true;
          break;
        }
      }

      points.push({ x, y });

      if (y > CATCHER_Y - 12 || bounces > maxBounces || (collided && bounces >= maxBounces && step > 16)) {
        // Let the preview travel a little past the last bounce to show outgoing direction
        if (bounces > maxBounces) break;
      }
    }

    return { points, bouncePoints, hitPeg };
  }

  global.PRISMA = global.PRISMA || {};
  global.PRISMA.Physics = {
    BOARD_W,
    BOARD_H,
    LAUNCHER_X,
    LAUNCHER_Y,
    BALL_RADIUS,
    GRAVITY,
    LAUNCH_SPEED,
    CATCHER_Y,
    WALL_PAD,
    clamp,
    updatePegMotions,
    createBall,
    stepBalls,
    predictTrajectory
  };
})(window);
