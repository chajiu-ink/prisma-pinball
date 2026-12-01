/* ==========================================================================
   PRISMA · 折光弹球局 — Handcrafted Constellations & Endless Stage Generator
   Logical board dimensions: 540 x 860.
   Peg types: cyan | gold | prism | nova | tesla | gravity
   ========================================================================== */

(function (global) {
  'use strict';

  const BOARD_W = 540;
  const BOARD_H = 860;
  const CX = BOARD_W / 2;

  const PEG_RADII = {
    cyan: 11.5,
    gold: 13.5,
    prism: 14,
    nova: 14.5,
    tesla: 13.5,
    gravity: 16
  };

  let nextPegId = 1;

  function makePeg(x, y, type = 'cyan', extra = {}) {
    const r = extra.r || PEG_RADII[type] || 11.5;
    return {
      id: nextPegId++,
      x,
      y,
      baseX: x,
      baseY: y,
      vx: 0,
      vy: 0,
      r,
      type,
      lit: false,
      dead: false,
      hitFlash: 0,
      hitCount: 0,
      litTime: 0,
      pulsePhase: Math.random() * Math.PI * 2,
      motion: extra.motion || null,
      gravityStrength: type === 'gravity' ? (extra.gravityStrength || 440) : 0,
      gravityRange: type === 'gravity' ? (extra.gravityRange || 138) : 0,
      slingshotCooldown: 0
    };
  }

  // Filter out overlapping pegs to keep navigation lanes crisp
  function dedupePegs(pegs, minGap = 33) {
    const out = [];
    for (const p of pegs) {
      if (p.x < 38 || p.x > BOARD_W - 38 || p.y < 145 || p.y > 732) continue;
      let tooClose = false;
      for (const q of out) {
        const dx = p.x - q.x;
        const dy = p.y - q.y;
        const minDist = Math.max(minGap, p.r + q.r + 12);
        if (dx * dx + dy * dy < minDist * minDist) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) out.push(p);
    }
    return out;
  }

  function addRing(pegs, cx, cy, rx, ry, count, typeFn, angleOffset = 0, motionSpeed = 0) {
    for (let i = 0; i < count; i++) {
      const a = angleOffset + (i / count) * Math.PI * 2;
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * ry;
      const type = typeof typeFn === 'function' ? typeFn(i, count) : typeFn;
      const motion = motionSpeed
        ? { kind: 'orbit', cx, cy, rx, ry, speed: motionSpeed, phase: a }
        : null;
      pegs.push(makePeg(x, y, type, { motion }));
    }
  }

  function addArc(pegs, cx, cy, rx, ry, startDeg, endDeg, count, typeFn) {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const a = ((startDeg + (endDeg - startDeg) * t) * Math.PI) / 180;
      const x = cx + Math.cos(a) * rx;
      const y = cy + Math.sin(a) * ry;
      const type = typeof typeFn === 'function' ? typeFn(i, count) : typeFn;
      pegs.push(makePeg(x, y, type));
    }
  }

  // ==================== 8 HANDCRAFTED STAGES ====================
  const HANDCRAFTED = [
    // STAGE 1: 晶格序曲 (Welcoming diamond prism lattice)
    {
      name: '晶格序曲',
      sub: '击碎全部曜金核心 · 善用棱镜分裂弹球',
      accent: '#38f2ff',
      build() {
        const pegs = [];
        // Upper gentle V-crown
        addArc(pegs, CX, 200, 175, 78, 15, 165, 9, (i) => (i === 2 || i === 6 ? 'gold' : 'cyan'));
        // Central diamond core
        pegs.push(makePeg(CX, 380, 'nova'));
        pegs.push(makePeg(CX - 92, 345, 'prism'));
        pegs.push(makePeg(CX + 92, 345, 'prism'));
        addRing(pegs, CX, 380, 62, 62, 6, (i) => (i % 2 === 0 ? 'gold' : 'cyan'), Math.PI / 6);
        // Side pillars
        for (let row = 0; row < 4; row++) {
          const y = 320 + row * 68;
          const xOff = row % 2 === 0 ? 185 : 155;
          pegs.push(makePeg(CX - xOff, y, row === 2 ? 'gold' : 'cyan'));
          pegs.push(makePeg(CX + xOff, y, row === 2 ? 'gold' : 'cyan'));
        }
        // Lower smiling collector arc
        addArc(pegs, CX, 540, 180, 125, 22, 158, 10, (i) =>
          i === 1 || i === 4 || i === 5 || i === 8 ? 'gold' : i === 3 || i === 6 ? 'tesla' : 'cyan'
        );
        return dedupePegs(pegs);
      }
    },

    // STAGE 2: 双星引力 (Twin gravity wells bending trajectories)
    {
      name: '双星引力',
      sub: '利用双引力奇点弯曲弹道 · 绕射后排核心',
      accent: '#a78bfa',
      build() {
        const pegs = [];
        // Twin gravity singularities
        pegs.push(makePeg(CX - 110, 385, 'gravity', { gravityStrength: 470, gravityRange: 145 }));
        pegs.push(makePeg(CX + 110, 385, 'gravity', { gravityStrength: 470, gravityRange: 145 }));

        // Orbiting rings around each singularity
        addRing(pegs, CX - 110, 385, 68, 68, 6, (i) => (i % 2 === 0 ? 'gold' : 'cyan'), 0, 0.42);
        addRing(pegs, CX + 110, 385, 68, 68, 6, (i) => (i % 2 === 1 ? 'gold' : 'cyan'), Math.PI / 6, -0.42);

        // Central bridge
        pegs.push(makePeg(CX, 225, 'prism'));
        pegs.push(makePeg(CX, 385, 'tesla'));
        pegs.push(makePeg(CX, 515, 'nova'));

        // Upper & lower accents
        addArc(pegs, CX, 200, 195, 58, 18, 162, 7, (i) => (i === 0 || i === 6 ? 'gold' : 'cyan'));
        addArc(pegs, CX, 560, 195, 118, 25, 155, 9, (i) => (i === 2 || i === 6 ? 'gold' : i === 4 ? 'prism' : 'cyan'));
        return dedupePegs(pegs);
      }
    },

    // STAGE 3: 特斯拉矩阵 (High-voltage chain lightning playground)
    {
      name: '特斯拉矩阵',
      sub: '连锁电弧网络 · 触发特斯拉线圈横扫全域',
      accent: '#c084fc',
      build() {
        const pegs = [];
        const cols = 7;
        const rows = 7;
        const startX = 78;
        const stepX = (BOARD_W - 156) / (cols - 1);
        const startY = 205;
        const stepY = 74;

        for (let r = 0; r < rows; r++) {
          const isOffset = r % 2 === 1;
          const count = isOffset ? cols - 1 : cols;
          for (let c = 0; c < count; c++) {
            const x = startX + c * stepX + (isOffset ? stepX * 0.5 : 0);
            const y = startY + r * stepY;

            // Leave stylish hollow center channel
            if (r === 3 && (c === 2 || c === 3 || c === 4)) continue;

            let type = 'cyan';
            if ((r === 1 || r === 5) && (c === 1 || c === 4)) type = 'tesla';
            else if (r === 3 && (c === 0 || c === 6)) type = 'prism';
            else if (r === 2 && c === 3) type = 'nova';
            else if ((r === 0 && (c === 1 || c === 5)) ||
                     (r === 2 && (c === 1 || c === 5)) ||
                     (r === 4 && (c === 1 || c === 3 || c === 5)) ||
                     (r === 6 && (c === 2 || c === 4))) {
              type = 'gold';
            }
            pegs.push(makePeg(x, y, type));
          }
        }
        // Moving center tesla sentry
        pegs.push(makePeg(CX, startY + 3 * stepY, 'tesla', {
          motion: { kind: 'linear', ax: CX - 90, ay: startY + 3 * stepY, bx: CX + 90, by: startY + 3 * stepY, speed: 1.15, phase: 0 }
        }));
        return dedupePegs(pegs);
      }
    },

    // STAGE 4: 折光万花筒 (Counter-rotating concentric rings around Nova heart)
    {
      name: '折光万花筒',
      sub: '逆向双环星轨 · 把握窗口穿透核芯',
      accent: '#e048ff',
      build() {
        const pegs = [];
        const centerY = 425;
        // Heart nova
        pegs.push(makePeg(CX, centerY, 'nova'));

        // Inner fast ring
        addRing(pegs, CX, centerY, 72, 72, 6, (i) => (i % 2 === 0 ? 'gold' : 'prism'), 0, 0.72);
        // Middle counter-rotating ring
        addRing(pegs, CX, centerY, 138, 138, 10, (i) =>
          i % 5 === 0 ? 'tesla' : i % 2 === 0 ? 'gold' : 'cyan', 0.2, -0.42
        );
        // Outer static constellation frame
        addRing(pegs, CX, centerY, 206, 206, 14, (i) =>
          i === 3 || i === 10 ? 'prism' : i % 4 === 1 ? 'gold' : 'cyan', 0.1
        );
        // Top gateway
        pegs.push(makePeg(CX - 95, 175, 'cyan'));
        pegs.push(makePeg(CX + 95, 175, 'cyan'));
        return dedupePegs(pegs);
      }
    },

    // STAGE 5: 钟摆星环 (Gliding shield rails + nested gold chambers)
    {
      name: '钟摆星环',
      sub: '穿透滑轨防线 · 引爆深层曜金宝库',
      accent: '#ffb830',
      build() {
        const pegs = [];
        // Top prism gates
        pegs.push(makePeg(CX - 120, 195, 'prism'));
        pegs.push(makePeg(CX + 120, 195, 'prism'));
        pegs.push(makePeg(CX, 185, 'gold'));

        // Gliding horizontal barrier rails
        for (let i = 0; i < 4; i++) {
          const offset = (i - 1.5) * 62;
          pegs.push(makePeg(CX + offset, 290, i === 1 || i === 2 ? 'gold' : 'cyan', {
            motion: {
              kind: 'linear',
              ax: CX + offset - 75,
              ay: 290,
              bx: CX + offset + 75,
              by: 290,
              speed: 1.05,
              phase: 0
            }
          }));
        }

        for (let i = 0; i < 4; i++) {
          const offset = (i - 1.5) * 62;
          pegs.push(makePeg(CX + offset, 495, i === 0 || i === 3 ? 'tesla' : 'cyan', {
            motion: {
              kind: 'linear',
              ax: CX + offset + 75,
              ay: 495,
              bx: CX + offset - 75,
              by: 495,
              speed: 1.2,
              phase: 0
            }
          }));
        }

        // Mid chamber: twin novas + gold treasure
        pegs.push(makePeg(CX - 140, 392, 'nova'));
        pegs.push(makePeg(CX + 140, 392, 'nova'));
        addRing(pegs, CX, 392, 66, 48, 6, (i) => (i % 2 === 0 ? 'gold' : 'cyan'));

        // Bottom treasure crescent
        addArc(pegs, CX, 560, 190, 125, 22, 158, 11, (i) =>
          i % 2 === 1 ? 'gold' : i === 4 || i === 6 ? 'prism' : 'cyan'
        );
        return dedupePegs(pegs);
      }
    },

    // STAGE 6: 虹桥裂隙 (V-funnel prism canyon into twin Nova chambers)
    {
      name: '虹桥裂隙',
      sub: '折射光束贯通裂隙 · 制造全屏连锁核爆',
      accent: '#ff3b6b',
      build() {
        const pegs = [];
        // Funnel chevron walls
        for (let i = 0; i < 6; i++) {
          const t = i / 5;
          const xGap = 205 - t * 135;
          const y = 195 + t * 220;
          pegs.push(makePeg(CX - xGap, y, i === 2 ? 'prism' : i === 4 ? 'gold' : 'cyan'));
          pegs.push(makePeg(CX + xGap, y, i === 2 ? 'prism' : i === 4 ? 'gold' : 'cyan'));
        }

        // Center spine
        pegs.push(makePeg(CX, 240, 'gold'));
        pegs.push(makePeg(CX, 320, 'prism'));
        pegs.push(makePeg(CX, 405, 'tesla'));

        // Lower twin explosion chambers
        const chambers = [CX - 132, CX + 132];
        for (const cx of chambers) {
          pegs.push(makePeg(cx, 560, 'nova'));
          addRing(pegs, cx, 560, 58, 58, 6, (i) => (i % 2 === 0 ? 'gold' : 'cyan'), Math.PI / 6);
        }

        // Bottom gravity deflector to toss balls back into chambers
        pegs.push(makePeg(CX, 625, 'gravity', { gravityStrength: 420, gravityRange: 135 }));
        pegs.push(makePeg(CX, 695, 'gold'));
        return dedupePegs(pegs);
      }
    },

    // STAGE 7: 奇点漩涡 (Rotating spiral galaxy around a central Singularity)
    {
      name: '奇点漩涡',
      sub: '三臂星云旋涡 · 借奇点引力横扫星臂',
      accent: '#38f2ff',
      build() {
        const pegs = [];
        const cy = 435;
        pegs.push(makePeg(CX, cy, 'gravity', { gravityStrength: 540, gravityRange: 175 }));

        // 3 spiral arms rotating gently around the singularity
        const arms = 3;
        const ptsPerArm = 6;
        for (let arm = 0; arm < arms; arm++) {
          const baseAngle = (arm / arms) * Math.PI * 2;
          for (let j = 1; j <= ptsPerArm; j++) {
            const radius = 48 + j * 31;
            const angle = baseAngle + j * 0.44;
            const x = CX + Math.cos(angle) * radius;
            const y = cy + Math.sin(angle) * radius;
            let type = 'cyan';
            if (j === 2 || j === 5) type = 'gold';
            else if (j === 3) type = arm === 0 ? 'prism' : arm === 1 ? 'tesla' : 'nova';
            else if (j === 6 && arm === 0) type = 'gold';

            pegs.push(makePeg(x, y, type, {
              motion: {
                kind: 'orbit',
                cx: CX,
                cy,
                rx: radius,
                ry: radius,
                speed: 0.28,
                phase: angle
              }
            }));
          }
        }

        // Corner beacons
        pegs.push(makePeg(82, 200, 'prism'));
        pegs.push(makePeg(BOARD_W - 82, 200, 'prism'));
        pegs.push(makePeg(82, 675, 'gold'));
        pegs.push(makePeg(BOARD_W - 82, 675, 'gold'));
        return dedupePegs(pegs);
      }
    },

    // STAGE 8: 曜金圣殿 (Grand finale cathedral)
    {
      name: '曜金圣殿',
      sub: '终极折光穹顶 · 汇聚所有星域机关',
      accent: '#ffb830',
      build() {
        const pegs = [];
        // Upper cathedral arch
        addArc(pegs, CX, 315, 205, 145, 195, 345, 11, (i) =>
          i === 2 || i === 5 || i === 8 ? 'gold' : i === 0 || i === 10 ? 'prism' : 'cyan'
        );

        // Twin flanking gravity guardians
        pegs.push(makePeg(CX - 145, 435, 'gravity', { gravityStrength: 460, gravityRange: 135 }));
        pegs.push(makePeg(CX + 145, 435, 'gravity', { gravityStrength: 460, gravityRange: 135 }));

        // Central rotating Sanctum
        pegs.push(makePeg(CX, 435, 'nova'));
        addRing(pegs, CX, 435, 68, 68, 8, (i) =>
          i % 2 === 0 ? 'gold' : i === 1 || i === 5 ? 'tesla' : 'prism', 0, 0.55
        );

        // Twin moving sanctuary doors
        pegs.push(makePeg(CX - 55, 295, 'gold', {
          motion: { kind: 'linear', ax: CX - 110, ay: 295, bx: CX - 26, by: 295, speed: 1.25, phase: 0 }
        }));
        pegs.push(makePeg(CX + 55, 295, 'gold', {
          motion: { kind: 'linear', ax: CX + 110, ay: 295, bx: CX + 26, by: 295, speed: 1.25, phase: 0 }
        }));

        // Lower choir
        addArc(pegs, CX, 565, 192, 130, 22, 158, 12, (i) =>
          i === 1 || i === 4 || i === 7 || i === 10 ? 'gold' : i === 3 || i === 8 ? 'nova' : 'cyan'
        );
        return dedupePegs(pegs);
      }
    }
  ];

  const ENDLESS_NAMES = [
    '无尽棱镜界',
    '超新星回廊',
    '星轨共鸣域',
    '折光奇点海',
    '量子万象穹',
    '极光折射塔'
  ];

  // Procedural symmetric stage generator for Stage 9+ endless runs
  function buildEndlessStage(stageNum) {
    const pegs = [];
    const idx = (stageNum - 9) % ENDLESS_NAMES.length;
    const pattern = (stageNum - 9) % 4;
    const targetGold = Math.min(20, 12 + Math.floor((stageNum - 8) * 1.1));

    if (pattern === 0) {
      // Rose petal mandala
      const cy = 435;
      pegs.push(makePeg(CX, cy, 'nova'));
      addRing(pegs, CX, cy, 74, 74, 7, (i) => (i % 2 === 0 ? 'gold' : 'prism'), 0, 0.52);
      addRing(pegs, CX, cy, 145, 145, 12, (i) => (i % 3 === 0 ? 'tesla' : 'cyan'), 0.3, -0.35);
      addRing(pegs, CX, cy, 208, 195, 14, 'cyan', 0);
      pegs.push(makePeg(CX - 140, 200, 'gravity'));
      pegs.push(makePeg(CX + 140, 200, 'gravity'));
    } else if (pattern === 1) {
      // Symmetrical fortress columns + sliding rails
      for (let r = 0; r < 6; r++) {
        const y = 205 + r * 86;
        for (let c = -2; c <= 2; c++) {
          const x = CX + c * 84 + (r % 2 === 1 ? 0 : 0);
          if (r === 2 && c === 0) {
            pegs.push(makePeg(x, y, 'gravity'));
          } else if (r === 4 && Math.abs(c) === 1) {
            pegs.push(makePeg(x, y, 'nova'));
          } else if (r === 1 && Math.abs(c) === 2) {
            pegs.push(makePeg(x, y, 'prism'));
          } else if (r === 3 && Math.abs(c) === 2) {
            pegs.push(makePeg(x, y, 'tesla'));
          } else {
            const motion = r === 2 && Math.abs(c) === 1
              ? { kind: 'linear', ax: x - 34, ay: y, bx: x + 34, by: y, speed: 1.35, phase: c }
              : null;
            pegs.push(makePeg(x, y, 'cyan', { motion }));
          }
        }
      }
    } else if (pattern === 2) {
      // Twin nested orbits
      pegs.push(makePeg(CX - 112, 340, 'gravity'));
      pegs.push(makePeg(CX + 112, 340, 'gravity'));
      addRing(pegs, CX - 112, 340, 72, 72, 7, (i) => (i === 0 ? 'prism' : 'cyan'), 0, 0.55);
      addRing(pegs, CX + 112, 340, 72, 72, 7, (i) => (i === 0 ? 'prism' : 'cyan'), Math.PI, -0.55);
      pegs.push(makePeg(CX, 535, 'nova'));
      addRing(pegs, CX, 535, 92, 72, 8, (i) => (i % 4 === 0 ? 'tesla' : 'cyan'), 0.2, 0.35);
      addArc(pegs, CX, 560, 195, 130, 22, 158, 9, 'cyan');
    } else {
      // Diamond cascade
      const rows = [3, 5, 7, 5, 7, 5, 3];
      for (let r = 0; r < rows.length; r++) {
        const count = rows[r];
        const y = 195 + r * 76;
        for (let i = 0; i < count; i++) {
          const x = CX + (i - (count - 1) / 2) * 62;
          let type = 'cyan';
          if (r === 3 && i === 2) type = 'nova';
          else if ((r === 1 || r === 5) && (i === 1 || i === count - 2)) type = 'prism';
          else if (r === 2 && (i === 0 || i === count - 1)) type = 'tesla';
          pegs.push(makePeg(x, y, type));
        }
      }
    }

    const cleaned = dedupePegs(pegs);
    // Promote cyan pegs symmetrically to Gold Cores until we hit targetGold
    let goldCount = cleaned.filter((p) => p.type === 'gold').length;
    const cyanCandidates = cleaned.filter((p) => p.type === 'cyan');
    // Shuffle deterministically-ish with Math.random
    for (let i = cyanCandidates.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [cyanCandidates[i], cyanCandidates[j]] = [cyanCandidates[j], cyanCandidates[i]];
    }
    for (const p of cyanCandidates) {
      if (goldCount >= targetGold) break;
      p.type = 'gold';
      p.r = PEG_RADII.gold;
      goldCount++;
    }

    return {
      stageNum,
      name: `${ENDLESS_NAMES[idx]} ${romanNumeral(Math.floor((stageNum - 9) / ENDLESS_NAMES.length) + 1)}`,
      sub: `无尽星域 · 清除全部 ${goldCount} 枚曜金核心`,
      accent: ['#38f2ff', '#e048ff', '#ffb830', '#34f599'][stageNum % 4],
      pegs: cleaned
    };
  }

  function romanNumeral(n) {
    const map = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
    return map[Math.min(map.length - 1, Math.max(0, n - 1))];
  }

  function generateStage(stageNum) {
    nextPegId = 1;
    if (stageNum >= 1 && stageNum <= HANDCRAFTED.length) {
      const def = HANDCRAFTED[stageNum - 1];
      const pegs = def.build();
      return {
        stageNum,
        name: def.name,
        sub: def.sub,
        accent: def.accent,
        pegs
      };
    }
    return buildEndlessStage(stageNum);
  }

  // Build decorative ambient showcase pegs for the Title Screen
  function generateShowcaseStage() {
    nextPegId = 1;
    const pegs = [];
    addRing(pegs, CX, 430, 175, 175, 12, (i) =>
      i % 3 === 0 ? 'gold' : i % 3 === 1 ? 'prism' : 'cyan', 0, 0.25
    );
    addRing(pegs, CX, 430, 98, 98, 8, (i) =>
      i % 2 === 0 ? 'tesla' : 'gold', 0.4, -0.35
    );
    pegs.push(makePeg(CX, 430, 'gravity', { gravityStrength: 380, gravityRange: 140 }));
    return dedupePegs(pegs);
  }

  global.PRISMA = global.PRISMA || {};
  global.PRISMA.BOARD_W = BOARD_W;
  global.PRISMA.BOARD_H = BOARD_H;
  global.PRISMA.PEG_RADII = PEG_RADII;
  global.PRISMA.generateStage = generateStage;
  global.PRISMA.generateShowcaseStage = generateShowcaseStage;
})(window);
