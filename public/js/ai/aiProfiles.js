import { STANDARD_DECK_SLOTS, COLLECTIBLE_PIECES, DECK_SLOT_ORDER } from '../pieces/piecesIndex.js';

export const AI_BOTS = [
  {
    id: 'bot_martin',
    name: '마틴',
    title: '입문',
    rating: 400,
    depth: 1,
    randomness: 0.45,
    avatarShape: 'pawn',
    avatarAccent: '#81b64c',
    rewardWin: 70,
    rewardDraw: 30,
    quote: '안녕하세요! 편하게 한 판 두시죠.',
    deckName: '정통 체스 덱 (39점)',
    deck: { ...STANDARD_DECK_SLOTS }
  },
  {
    id: 'bot_elena',
    name: '엘레나',
    title: '초급',
    rating: 800,
    depth: 2,
    randomness: 0.25,
    avatarShape: 'knight',
    avatarAccent: '#38bdf8',
    rewardWin: 100,
    rewardDraw: 45,
    quote: '도약 기물 조합을 연습하고 있어요.',
    deckName: '도약 기병 덱 (39점)',
    deck: {
      a1: 'short_rook', b1: 'camel', c1: 'bishop', d1: 'queen', e1: 'king', f1: 'zebra', g1: 'knight', h1: 'rook',
      a2: 'berolina_pawn', b2: 'pawn', c2: 'sergeant', d2: 'pawn', e2: 'pawn', f2: 'sergeant', g2: 'pawn', h2: 'berolina_pawn'
    }
  },
  {
    id: 'bot_hans',
    name: '다니엘',
    title: '중급',
    rating: 1200,
    depth: 2,
    randomness: 0.10,
    avatarShape: 'cannon',
    avatarAccent: '#f97316',
    rewardWin: 140,
    rewardDraw: 60,
    quote: '포와 메뚜기 행마를 조심하세요.',
    deckName: '포병·호퍼 덱 (39점)',
    deck: {
      a1: 'cannon', b1: 'grasshopper', c1: 'vao', d1: 'leo', e1: 'king', f1: 'bishop', g1: 'nightrider', h1: 'short_rook',
      a2: 'pawn', b2: 'iron_pawn', c2: 'pawn', d2: 'pikeman', e2: 'pawn', f2: 'pawn', g2: 'pawn', h2: 'pawn'
    }
  },
  {
    id: 'bot_kaspa',
    name: '소피아',
    title: '상급',
    rating: 1600,
    depth: 3,
    randomness: 0.04,
    avatarShape: 'bishop',
    avatarAccent: '#a855f7',
    rewardWin: 190,
    rewardDraw: 80,
    quote: '복합 기물 전술로 대국해 보겠습니다.',
    deckName: '아치비숍·챈슬러 덱 (39점)',
    deck: {
      a1: 'rook', b1: null, c1: 'archbishop', d1: 'chancellor', e1: 'king', f1: 'dragon_horse', g1: 'paladin', h1: null,
      a2: 'pawn', b2: 'pawn', c2: 'torpedo_pawn', d2: 'sergeant', e2: 'pawn', f2: 'pawn', g2: 'pawn', h2: 'pawn'
    }
  },
  {
    id: 'bot_athena',
    name: '빅터',
    title: '마스터',
    rating: 2000,
    depth: 3,
    randomness: 0.01,
    avatarShape: 'wing',
    avatarAccent: '#f59e0b',
    rewardWin: 250,
    rewardDraw: 110,
    quote: '특수 기물 활용이 승부를 가를 겁니다.',
    deckName: '바로크 전략 덱 (39점)',
    deck: {
      a1: 'iron_golem', b1: null, c1: 'immobilizer', d1: 'gryphon', e1: 'king', f1: 'phoenix', g1: 'bowman', h1: null,
      a2: 'pawn', b2: 'pawn', c2: 'pawn', d2: 'pawn', e2: 'pawn', f2: 'pawn', g2: 'pawn', h2: 'pawn'
    }
  },
  {
    id: 'bot_omega',
    name: '매그너스',
    title: '그랜드마스터',
    rating: 2400,
    depth: 4,
    randomness: 0,
    avatarShape: 'kraken',
    avatarAccent: '#ef4444',
    rewardWin: 350,
    rewardDraw: 150,
    quote: '최선을 다해 두겠습니다. 좋은 대국 되세요.',
    deckName: '챌린저 덱 (39점)',
    deck: {
      a1: null, b1: 'joker', c1: null, d1: 'amazon', e1: 'king', f1: 'kraken', g1: 'nightrider', h1: null,
      a2: 'pawn', b2: 'pawn', c2: 'pawn', d2: 'pawn', e2: 'pawn', f2: 'pawn', g2: null, h2: null
    }
  }
];

export function generateRandomFairyDeck(budgetCap = 39) {
  const slots = { e1: 'king' };
  let remaining = budgetCap;
  const frontOrder = ['d2', 'e2', 'c2', 'f2', 'b2', 'g2', 'a2', 'h2'];
  const backOrder = ['d1', 'c1', 'f1', 'b1', 'g1', 'a1', 'h1'];

  const pawns = COLLECTIBLE_PIECES.filter(p => p.cost <= 2);
  const majors = COLLECTIBLE_PIECES.filter(p => p.cost >= 3 && p.cost <= 12);

  // Fill 6 to 8 front-rank pieces (cost 1-2)
  const frontCount = 6 + Math.floor(Math.random() * 3);
  for (let i = 0; i < frontCount && remaining >= 1; i++) {
    const affordable = pawns.filter(p => p.cost <= Math.min(2, remaining));
    if (!affordable.length) break;
    const pick = affordable[Math.floor(Math.random() * affordable.length)];
    slots[frontOrder[i]] = pick.id;
    remaining -= pick.cost;
  }

  // Fill back rank within remaining budget
  for (const sq of backOrder) {
    if (remaining <= 0) break;
    const affordable = majors.filter(p => p.cost <= remaining);
    const pool = affordable.length ? affordable : COLLECTIBLE_PIECES.filter(p => p.cost <= remaining);
    if (!pool.length) break;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    slots[sq] = pick.id;
    remaining -= pick.cost;
  }

  // Ensure every key exists
  for (const sq of DECK_SLOT_ORDER) {
    if (!(sq in slots)) slots[sq] = null;
  }
  return slots;
}
