import { PIECES_PART_1 } from './piecesPart1.js';
import { PIECES_PART_2 } from './piecesPart2.js';

export const RARITY_META = {
  COMMON:    { labelKo: '일반', color: '#9ca3af', bg: 'rgba(156,163,175,0.16)', baseBuy: 140, weightNormal: 62, weightPremium: 28, weightPickup: 26 },
  RARE:      { labelKo: '희귀', color: '#3b82f6', bg: 'rgba(59,130,246,0.18)',  baseBuy: 380, weightNormal: 26, weightPremium: 36, weightPickup: 34 },
  EPIC:      { labelKo: '영웅', color: '#a855f7', bg: 'rgba(168,85,247,0.20)',  baseBuy: 950, weightNormal: 9.5, weightPremium: 24, weightPickup: 25 },
  LEGENDARY: { labelKo: '전설', color: '#f59e0b', bg: 'rgba(245,158,11,0.22)',  baseBuy: 2400, weightNormal: 2.1, weightPremium: 9.5, weightPickup: 11.5 },
  MYTHIC:    { labelKo: '신화', color: '#ef4444', bg: 'rgba(239,68,68,0.24)',   baseBuy: 5200, weightNormal: 0.4, weightPremium: 2.5, weightPickup: 3.5 }
};

export const CATEGORY_META = {
  all:      { labelKo: '전체 (108종)' },
  standard: { labelKo: '표준 체스' },
  leaper:   { labelKo: '도약 / 리퍼' },
  compound: { labelKo: '복합 기물' },
  rider:    { labelKo: '라이더 / 꺾임' },
  hopper:   { labelKo: '호퍼 / 포' },
  eastern:  { labelKo: '쇼기 / 동양' },
  pawn:     { labelKo: '특수 보병(폰)' },
  baroque:  { labelKo: '바로크 / 특수능력' }
};

export const PICKUP_IDS = new Set([
  'amazon', 'maharaja', 'night_queen', 'kraken',
  'immobilizer', 'gryphon', 'aanca', 'joker', 'phoenix', 'vampire', 'chancellor', 'rose'
]);

const RAW_ALL = [...PIECES_PART_1, ...PIECES_PART_2];

export const ALL_PIECES = RAW_ALL.map((p) => {
  const rm = RARITY_META[p.rarity] || RARITY_META.COMMON;
  const buyPrice = p.id === 'king'
    ? 0
    : Math.round((rm.baseBuy + p.cost * (p.rarity === 'MYTHIC' ? 120 : p.rarity === 'LEGENDARY' ? 90 : p.rarity === 'EPIC' ? 60 : 30)) / 10) * 10;
  const sellPrice = Math.round(buyPrice * 0.6 / 5) * 5;
  return {
    ...p,
    buyPrice,
    sellPrice
  };
});

export const PIECE_MAP = new Map(ALL_PIECES.map(p => [p.id, p]));

export const COLLECTIBLE_PIECES = ALL_PIECES.filter(p => p.id !== 'king');

export function getPieceDef(id) {
  return PIECE_MAP.get(id) || null;
}

export const DECK_SLOT_ORDER = [
  'a2','b2','c2','d2','e2','f2','g2','h2',
  'a1','b1','c1','d1','e1','f1','g1','h1'
];

export const STANDARD_DECK_SLOTS = {
  a1: 'rook', b1: 'knight', c1: 'bishop', d1: 'queen', e1: 'king', f1: 'bishop', g1: 'knight', h1: 'rook',
  a2: 'pawn', b2: 'pawn',   c2: 'pawn',   d2: 'pawn',  e2: 'pawn', f2: 'pawn',   g2: 'pawn',   h2: 'pawn'
};

export const STARTER_INVENTORY = {
  king: 1,
  queen: 1,
  rook: 2,
  bishop: 2,
  knight: 2,
  pawn: 8,
  // Starter gift fairy pieces so player can immediately customize!
  berolina_pawn: 2,
  cannon: 1,
  grasshopper: 1,
  camel: 1
};

export const BASELINE_PROTECTED = {
  king: 1, queen: 1, rook: 2, bishop: 2, knight: 2, pawn: 8
};

export function calcDeckCost(slots) {
  let total = 0;
  for (const sq of DECK_SLOT_ORDER) {
    const pid = slots[sq];
    if (!pid) continue;
    const def = getPieceDef(pid);
    if (def) total += def.cost;
  }
  return total;
}

export function validateDeck(slots, budgetCap = 39, inventory = null) {
  if (!slots || slots.e1 !== 'king') {
    return { valid: false, cost: 0, reason: 'e1 칸에는 반드시 킹이 배치되어야 합니다.' };
  }
  const used = {};
  let total = 0;
  for (const sq of DECK_SLOT_ORDER) {
    const pid = slots[sq];
    if (!pid) continue;
    if (sq !== 'e1' && pid === 'king') {
      return { valid: false, cost: total, reason: '킹은 e1에 1개만 배치할 수 있습니다.' };
    }
    const def = getPieceDef(pid);
    if (!def) return { valid: false, cost: total, reason: `알 수 없는 기물: ${pid}` };
    total += def.cost;
    used[pid] = (used[pid] || 0) + 1;
    if (inventory && pid !== 'king' && used[pid] > (inventory[pid] || 0)) {
      return { valid: false, cost: total, reason: `${def.nameKo} 보유 수량이 부족합니다.` };
    }
  }
  if (budgetCap > 0 && total > budgetCap) {
    return { valid: false, cost: total, reason: `총 점수(${total}점)가 제한(${budgetCap}점)을 초과했습니다.` };
  }
  return { valid: true, cost: total, reason: 'OK' };
}
