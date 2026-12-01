/* ==========================================================================
   PRISMA · 折光弹球局 — Roguelite Relics & Build Synergies
   15 stackable prism modules across Common / Rare / Legendary tiers.
   ========================================================================== */

(function (global) {
  'use strict';

  const TIER_LABELS = {
    common: 'COMMON',
    rare: 'RARE',
    legendary: 'LEGENDARY'
  };

  const RELIC_CATALOG = [
    {
      id: 'extra_orbs',
      name: '光子扩容舱',
      icon: '💠',
      tier: 'common',
      maxStack: 4,
      desc: '立即补充 +2 弹球，且之后每次过关额外多补给 +1 弹球。'
    },
    {
      id: 'wide_catcher',
      name: '广域捕获场',
      icon: '🛸',
      tier: 'common',
      maxStack: 4,
      desc: '底部捕获槽宽度 +22%，脉冲弹射作用范围 +18%。'
    },
    {
      id: 'optic_sight',
      name: '全息折射瞄具',
      icon: '🎯',
      tier: 'common',
      maxStack: 2,
      desc: '激光瞄准线距离翻倍，并清晰预测碰撞后的二次折射轨迹。'
    },
    {
      id: 'pulse_overclock',
      name: '脉冲超频电容',
      icon: '⚡',
      tier: 'common',
      maxStack: 3,
      desc: '底部脉冲弹射冷却缩短 30%，弹射爆发推力与得分提升。'
    },
    {
      id: 'combo_amplifier',
      name: '谐振倍率器',
      icon: '📈',
      tier: 'common',
      maxStack: 4,
      desc: '连击得分倍率成长速度 +45%，基础节点得分 +20%。'
    },
    {
      id: 'fever_catalyst',
      name: '狂热催化剂',
      icon: '🌈',
      tier: 'common',
      maxStack: 3,
      desc: '狂热充能速度 +40%，超频时刻持续时间 +3 秒。'
    },
    {
      id: 'twin_volley',
      name: '双联光束炮',
      icon: '✨',
      tier: 'rare',
      maxStack: 3,
      desc: '每次射击自动追加 +1 枚延迟折射伴随弹球，火力翻倍！'
    },
    {
      id: 'chain_arc',
      name: '高压电弧线圈',
      icon: '🌩️',
      tier: 'rare',
      maxStack: 3,
      desc: '每次撞击节点有 26% 概率迸发特斯拉电弧，连锁击打邻近节点。'
    },
    {
      id: 'combo_nova',
      name: '连击超新星',
      icon: '💥',
      tier: 'rare',
      maxStack: 3,
      desc: '单次射击每累计 7 连击，在弹球处引爆一次小型超新星冲击波！'
    },
    {
      id: 'gold_magnet',
      name: '曜金磁力偏折',
      icon: '🧲',
      tier: 'rare',
      maxStack: 3,
      desc: '弹球靠近曜金核心时自动产生微弱引力偏折，精准吸附核心。'
    },
    {
      id: 'gravity_slingshot',
      name: '引力弹弓引擎',
      icon: '🌀',
      tier: 'rare',
      maxStack: 3,
      desc: '弹球擦过边界或引力奇点时获得弹弓加速，并立即奖励 +160 分。'
    },
    {
      id: 'kinetic_pierce',
      name: '量子穿透棱芯',
      icon: '💎',
      tier: 'rare',
      maxStack: 3,
      desc: '高速弹球碰撞普通节点时有 28% 概率直接穿透不减速，爽快串烧！'
    },
    {
      id: 'prism_storm',
      name: '虹光三重折射',
      icon: '🔺',
      tier: 'legendary',
      maxStack: 2,
      desc: '触碰分光棱镜时额外多分裂出 1 枚彩虹弹球，并强化所有得分！'
    },
    {
      id: 'core_detonator',
      name: '星核过载核心',
      icon: '☀️',
      tier: 'legendary',
      maxStack: 2,
      desc: '每击中 1 枚曜金核心，必然触发一次连锁电弧与范围冲击波！'
    },
    {
      id: 'phoenix_shield',
      name: '凤凰折光护盾',
      icon: '🛡️',
      tier: 'legendary',
      maxStack: 2,
      desc: '每关前 1 次（可叠加）弹球坠落深渊时，紧急激活底光护盾将其冲回高空！'
    }
  ];

  class RelicManager {
    constructor() {
      this.reset();
    }

    reset() {
      this.stacks = Object.create(null);
      this.order = [];
    }

    getStack(id) {
      return this.stacks[id] || 0;
    }

    getTotalCount() {
      let total = 0;
      for (const id of this.order) {
        total += this.stacks[id] || 0;
      }
      return total;
    }

    getOwnedList() {
      return this.order.map((id) => {
        const def = RELIC_CATALOG.find((r) => r.id === id);
        return { ...def, count: this.stacks[id] };
      });
    }

    add(id) {
      const def = RELIC_CATALOG.find((r) => r.id === id);
      if (!def) return null;
      if (!this.stacks[id]) {
        this.stacks[id] = 0;
        this.order.push(id);
      }
      this.stacks[id] = Math.min(def.maxStack, this.stacks[id] + 1);
      return def;
    }

    rollDraft(stageNum = 1, count = 3) {
      const eligible = RELIC_CATALOG.filter((r) => this.getStack(r.id) < r.maxStack);
      if (eligible.length === 0) {
        // Fallback if everything maxed: offer score/orb boost versions
        return RELIC_CATALOG.slice(0, count);
      }

      // Weighted draw: higher stages have higher Rare / Legendary chances
      const legWeight = Math.min(0.32, 0.10 + stageNum * 0.045);
      const rareWeight = Math.min(0.46, 0.30 + stageNum * 0.025);

      const pool = eligible.map((r) => {
        let w = 1.0;
        if (r.tier === 'legendary') w = legWeight * 3.0;
        else if (r.tier === 'rare') w = rareWeight * 2.1;
        else w = 1.15;
        // Slightly prefer unowned relics for variety
        if (this.getStack(r.id) === 0) w *= 1.35;
        return { relic: r, weight: w };
      });

      const chosen = [];
      for (let i = 0; i < count && pool.length > 0; i++) {
        const sum = pool.reduce((acc, item) => acc + item.weight, 0);
        let roll = Math.random() * sum;
        let pickedIdx = 0;
        for (let j = 0; j < pool.length; j++) {
          roll -= pool[j].weight;
          if (roll <= 0) {
            pickedIdx = j;
            break;
          }
        }
        chosen.push(pool[pickedIdx].relic);
        pool.splice(pickedIdx, 1);
      }

      return chosen;
    }

    // Aggregate derived gameplay modifiers cleanly in one place
    getStats() {
      const s = (id) => this.getStack(id);
      return {
        stageBonusOrbs: s('extra_orbs'),
        catcherWidthMult: 1 + s('wide_catcher') * 0.22,
        pulseRadiusMult: 1 + s('wide_catcher') * 0.18,
        aimBounceDepth: 1 + s('optic_sight'),
        aimLengthMult: 1 + s('optic_sight') * 0.85,
        pulseCooldownMult: Math.pow(0.7, s('pulse_overclock')),
        pulsePowerMult: 1 + s('pulse_overclock') * 0.22,
        comboGrowthMult: 1 + s('combo_amplifier') * 0.45,
        baseScoreMult: 1 + s('combo_amplifier') * 0.20 + s('prism_storm') * 0.15,
        feverChargeMult: 1 + s('fever_catalyst') * 0.40,
        feverDurationBonus: s('fever_catalyst') * 3.0,
        extraLaunchBalls: s('twin_volley'),
        arcProcChance: Math.min(0.72, s('chain_arc') * 0.26),
        comboNovaInterval: s('combo_nova') > 0 ? Math.max(4, 8 - s('combo_nova')) : 0,
        comboNovaRadius: 72 + s('combo_nova') * 18,
        goldMagnetStrength: s('gold_magnet') * 240,
        goldMagnetRange: 105 + s('gold_magnet') * 25,
        slingshotBonus: s('gravity_slingshot') * 160,
        slingshotBoost: 1 + s('gravity_slingshot') * 0.08,
        pierceChance: Math.min(0.68, s('kinetic_pierce') * 0.28),
        prismExtraSplits: s('prism_storm'),
        coreDetonatorLevel: s('core_detonator'),
        phoenixChargesPerStage: s('phoenix_shield')
      };
    }
  }

  global.PRISMA = global.PRISMA || {};
  global.PRISMA.RELIC_CATALOG = RELIC_CATALOG;
  global.PRISMA.TIER_LABELS = TIER_LABELS;
  global.PRISMA.RelicManager = RelicManager;
})(window);
