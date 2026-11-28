// Chess.com Neo-inspired crisp SVG vector piece renderer for all 108 Fairy Chess pieces
// Includes 8-Tier Rank Border System with animated multi-stop high-tier SVG gradients!

export const RANK_TIERS = [
  {
    id: 'bronze',
    nameKo: '브론즈',
    minRating: 0,
    sampleRating: 800,
    icon: '🥉',
    isGradient: false,
    stroke: '#cd7f32',
    badgeColor: '#cd7f32',
    ringWidth: 1.8,
    glow: 'rgba(205, 127, 50, 0.28)',
    borderDesc: '브론즈 메탈릭 단색 테두리'
  },
  {
    id: 'silver',
    nameKo: '실버',
    minRating: 1000,
    sampleRating: 1100,
    icon: '🥈',
    isGradient: false,
    stroke: '#cbd5e1',
    badgeColor: '#cbd5e1',
    ringWidth: 1.9,
    glow: 'rgba(203, 213, 225, 0.32)',
    borderDesc: '실버 크롬 단색 테두리'
  },
  {
    id: 'gold',
    nameKo: '골드',
    minRating: 1200,
    sampleRating: 1300,
    icon: '🥇',
    isGradient: false,
    stroke: '#fbbf24',
    badgeColor: '#fbbf24',
    ringWidth: 2.0,
    glow: 'rgba(251, 191, 36, 0.4)',
    borderDesc: '로열 골드 샤인 테두리'
  },
  {
    id: 'platinum',
    nameKo: '플래티넘',
    minRating: 1400,
    sampleRating: 1500,
    icon: '🔷',
    isGradient: true,
    stops: [
      { offset: '0%', color: '#10b981' },
      { offset: '100%', color: '#06b6d4' }
    ],
    badgeColor: '#2dd4bf',
    ringWidth: 2.2,
    glow: 'rgba(6, 182, 212, 0.45)',
    animated: false,
    borderDesc: '에메랄드→시안 듀얼 그라데이션'
  },
  {
    id: 'diamond',
    nameKo: '다이아몬드',
    minRating: 1600,
    sampleRating: 1700,
    icon: '💠',
    isGradient: true,
    stops: [
      { offset: '0%', color: '#38bdf8' },
      { offset: '52%', color: '#6366f1' },
      { offset: '100%', color: '#c084fc' }
    ],
    badgeColor: '#38bdf8',
    ringWidth: 2.4,
    glow: 'rgba(99, 102, 241, 0.55)',
    animated: false,
    borderDesc: '아이스·사파이어·바이올렛 3색 그라데이션'
  },
  {
    id: 'master',
    nameKo: '마스터',
    minRating: 1800,
    sampleRating: 1900,
    icon: '💎',
    isGradient: true,
    stops: [
      { offset: '0%', color: '#a855f7' },
      { offset: '50%', color: '#ec4899' },
      { offset: '100%', color: '#fbbf24' }
    ],
    badgeColor: '#e879f9',
    ringWidth: 2.6,
    glow: 'rgba(236, 72, 153, 0.6)',
    animated: true,
    animDur: '8s',
    borderDesc: '자수정·마젠타·골드 회전 그라데이션'
  },
  {
    id: 'grandmaster',
    nameKo: '그랜드마스터',
    minRating: 2000,
    sampleRating: 2150,
    icon: '🏆',
    isGradient: true,
    stops: [
      { offset: '0%', color: '#ef4444' },
      { offset: '36%', color: '#f97316' },
      { offset: '70%', color: '#facc15' },
      { offset: '100%', color: '#fef08a' }
    ],
    badgeColor: '#f97316',
    ringWidth: 2.8,
    glow: 'rgba(249, 115, 22, 0.72)',
    animated: true,
    animDur: '5.5s',
    borderDesc: '태양화염 크림슨·골드 4색 그라데이션'
  },
  {
    id: 'challenger',
    nameKo: '페어리 챌린저',
    minRating: 2300,
    sampleRating: 2400,
    icon: '👑',
    isGradient: true,
    stops: [
      { offset: '0%', color: '#ff3b5c' },
      { offset: '20%', color: '#ffb800' },
      { offset: '40%', color: '#22c55e' },
      { offset: '60%', color: '#00e5ff' },
      { offset: '80%', color: '#8b5cf6' },
      { offset: '100%', color: '#ff3b5c' }
    ],
    badgeColor: '#00e5ff',
    ringWidth: 3.1,
    glow: 'rgba(0, 229, 255, 0.8)',
    animated: true,
    animDur: '3.8s',
    borderDesc: '프리즘 오로라 6색 무지개 그라데이션'
  }
];

export function getRankBorderTheme(rating = 1200) {
  const r = Number(rating) || 0;
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (r >= RANK_TIERS[i].minRating) return RANK_TIERS[i];
  }
  return RANK_TIERS[0];
}

const BASE_SHAPES = {
  king: (f, s, d, sw = 1.8) => `
    <path d="M22.5 11.6V6M20 8h5" stroke="${s}" stroke-width="${sw + 0.4}" stroke-linecap="round"/>
    <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    ${d ? `<path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" fill="none" stroke="${d}" stroke-width="1.3"/>` : ''}
  `,
  queen: (f, s, d, sw = 1.8) => `
    <circle cx="6" cy="12" r="2.6" fill="${f}" stroke="${s}" stroke-width="${sw - 0.2}"/>
    <circle cx="14" cy="9" r="2.6" fill="${f}" stroke="${s}" stroke-width="${sw - 0.2}"/>
    <circle cx="22.5" cy="8" r="2.6" fill="${f}" stroke="${s}" stroke-width="${sw - 0.2}"/>
    <circle cx="31" cy="9" r="2.6" fill="${f}" stroke="${s}" stroke-width="${sw - 0.2}"/>
    <circle cx="39" cy="12" r="2.6" fill="${f}" stroke="${s}" stroke-width="${sw - 0.2}"/>
    <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    ${d ? `<path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke="${d}" stroke-width="1.3"/>` : ''}
  `,
  rook: (f, s, d, sw = 1.8) => `
    <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <path d="M34 14l-3 3H14l-3-3" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <path d="M31 17v12.5H14V17" fill="${f}" stroke="${s}" stroke-width="${sw}"/>
    <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    ${d ? `<path d="M14 17h17M14 29.5h17" stroke="${d}" stroke-width="1.3"/>` : ''}
  `,
  bishop: (f, s, d, sw = 1.8) => `
    <path d="M9 36c3.4-1 10.1.4 13.5-2 3.4 2.4 10.1 1 13.5 2 0 0 1.6.5 3 2-.7 1-1.6 1-3 .5-3.4-1-10.1.5-13.5-1-3.4 1.5-10.1 0-13.5 1-1.4.5-2.3.5-3-.5 1.4-1.5 3-2 3-2z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <circle cx="22.5" cy="8" r="2.6" fill="${f}" stroke="${s}" stroke-width="${sw - 0.1}"/>
    ${d ? `<path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" fill="none" stroke="${d}" stroke-width="1.5" stroke-linecap="round"/>` : ''}
  `,
  knight: (f, s, d, sw = 1.8) => `
    <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.04-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.99-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.99 2.5-3c1 0 1 3 1 3" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    ${d ? `<circle cx="15" cy="15.5" r="1.4" fill="${d}"/><path d="M9.5 25.5a.8 1.5 30 1 1-1.5-.8" fill="${d}"/>` : ''}
  `,
  pawn: (f, s, d, sw = 1.8) => `
    <path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    ${d ? `<path d="M15 36h15" stroke="${d}" stroke-width="1.3" stroke-linecap="round"/>` : ''}
  `,
  crown_knight: (f, s, d, sw = 1.8) => `
    <path d="M12 11l3-5 4.5 3.5L22.5 5l3 4.5L30 6l3 5z" fill="${f}" stroke="${s}" stroke-width="${sw - 0.2}" stroke-linejoin="round"/>
    <path d="M22 12c10 1 15.5 7.5 15 27H14c0-8.5 9.5-6 7.5-19" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <path d="M23.5 19c.3 2.5-5 6.5-7.5 8-2.8 1.8-2.5 4-4.5 3.5-1-.9 1.2-2.7 0-2.7-.9 0 .2 1.2-.9 1.8-.9 0-3.6.9-3.6-3.6 0-1.8 5.4-10.5 5.4-10.5l2.6-3.2h6.5" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    ${d ? `<circle cx="15.5" cy="17.5" r="1.4" fill="${d}"/>` : ''}
  `,
  cannon: (f, s, d, sw = 1.8) => `
    <path d="M10 21l24-8 3 7-23 9z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <circle cx="16" cy="31" r="7.5" fill="${f}" stroke="${s}" stroke-width="${sw}"/>
    ${d ? `<circle cx="16" cy="31" r="2.8" fill="none" stroke="${d}" stroke-width="1.5"/>` : ''}
    <path d="M23 32h13v5H10v-3" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    ${d ? `<circle cx="37" cy="14" r="2.2" fill="${d}"/>` : ''}
  `,
  hopper: (f, s, d, sw = 1.8) => `
    <path d="M9 38h27v-3.5H9V38z" fill="${f}" stroke="${s}" stroke-width="${sw}"/>
    <path d="M13 34.5L19 22l-7-9 10.5 4L33 13l-7 9 6 12.5z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <path d="M14 14c4-5 13-5 17 0" fill="none" stroke="${s}" stroke-width="${sw + 0.2}" stroke-linecap="round"/>
    <circle cx="22.5" cy="10" r="2.4" fill="${f}" stroke="${s}" stroke-width="${sw - 0.2}"/>
    ${d ? `<path d="M17 28h11" stroke="${d}" stroke-width="1.4"/>` : ''}
  `,
  dragon: (f, s, d, sw = 1.8) => `
    <path d="M8 18c3-7 9-10 14.5-10S34 11 37 18l-6 3 4 7-5 2 3 9H12l3-9-5-2 4-7-6-3z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    ${d ? `<path d="M17 16l2.5 2 3-3 3 3 2.5-2" fill="none" stroke="${d}" stroke-width="1.6" stroke-linecap="round"/><path d="M15 34h15M17 29h11" stroke="${d}" stroke-width="1.4"/>` : ''}
  `,
  wing: (f, s, d, sw = 1.8) => `
    <path d="M6 14c6-2 12 1 16.5 7C27 15 33 12 39 14c-2 8-6 13-11 16l3 8H14l3-8C12 27 8 22 6 14z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <circle cx="22.5" cy="12" r="4" fill="${f}" stroke="${s}" stroke-width="${sw - 0.1}"/>
    ${d ? `<path d="M11 18c4 1 7 3 9 6M34 18c-4 1-7 3-9 6" fill="none" stroke="${d}" stroke-width="1.4"/>` : ''}
  `,
  shogi: (f, s, d, sw = 1.8) => `
    <path d="M22.5 6L35 12.5L38.5 38H6.5L10 12.5z" fill="${f}" stroke="${s}" stroke-width="${sw + 0.2}" stroke-linejoin="round"/>
    ${d ? `<path d="M22.5 11L31.5 15.5L34 34H11L13.5 15.5z" fill="none" stroke="${d}" stroke-width="1.2"/>` : ''}
  `,
  spear: (f, s, d, sw = 1.8) => `
    <path d="M22.5 5l7 11-4.5 2v13l5 3v4H15v-4l5-3V18l-4.5-2 7-11z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <path d="M13 21h19" stroke="${s}" stroke-width="${sw + 0.4}" stroke-linecap="round"/>
    ${d ? `<path d="M22.5 10v19" stroke="${d}" stroke-width="1.3"/>` : ''}
  `,
  shield: (f, s, d, sw = 1.8) => `
    <path d="M22.5 6L36 11v12c0 8.5-5.8 13.5-13.5 16.5C14.8 36.5 9 31.5 9 23V11l13.5-5z" fill="${f}" stroke="${s}" stroke-width="${sw + 0.2}" stroke-linejoin="round"/>
    ${d ? `<path d="M22.5 10.5L31.5 14v8.5c0 6-4 10-9 12.2-5-2.2-9-6.2-9-12.2V14l9-3.5z" fill="none" stroke="${d}" stroke-width="1.3"/>` : ''}
  `,
  orb: (f, s, d, sw = 1.8) => `
    <circle cx="22.5" cy="18.5" r="10.5" fill="${f}" stroke="${s}" stroke-width="${sw + 0.1}"/>
    <path d="M11 38h23l-3-7H14l-3 7z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    <ellipse cx="22.5" cy="18.5" rx="14.5" ry="4.5" fill="none" stroke="${s}" stroke-width="${sw - 0.1}" transform="rotate(-22 22.5 18.5)"/>
    ${d ? `<circle cx="22.5" cy="18.5" r="3.5" fill="${d}"/>` : ''}
  `,
  kraken: (f, s, d, sw = 1.8) => `
    <path d="M14 17c0-6.5 3.8-10.5 8.5-10.5S31 10.5 31 17c0 3.5-1.5 6-3 7.5 3.5 2 8 3 8 7.5 0 3.5-3 5-5.5 3.5-1.5-.9-2-2.5-3.5-2.5s-1.5 4.5-4.5 4.5-3-4.5-4.5-4.5-2 1.6-3.5 2.5C12 37 9 35.5 9 32c0-4.5 4.5-5.5 8-7.5-1.5-1.5-3-4-3-7.5z" fill="${f}" stroke="${s}" stroke-width="${sw}" stroke-linejoin="round"/>
    ${d ? `<circle cx="19" cy="16" r="1.8" fill="${d}"/><circle cx="26" cy="16" r="1.8" fill="${d}"/><path d="M19 21c2 1.5 5 1.5 7 0" fill="none" stroke="${d}" stroke-width="1.4" stroke-linecap="round"/>` : ''}
  `
};

const EMBLEMS = {
  none: () => '',
  star: (c) => `<path d="M22.5 20l1.6 3.2 3.5.5-2.5 2.5.6 3.5-3.2-1.7-3.2 1.7.6-3.5-2.5-2.5 3.5-.5z" fill="${c}"/>`,
  crown: (c) => `<path d="M16 28l1.5-6 5 3 5-3 1.5 6z" fill="${c}"/>`,
  bolt: (c) => `<path d="M24 18l-5 7h4l-2 7 6-8h-4z" fill="${c}"/>`,
  cross: (c) => `<path d="M20.8 19h3.4v4.3h4.3v3.4h-4.3V31h-3.4v-4.3h-4.3v-3.4h4.3z" fill="${c}"/>`,
  diamond: (c) => `<path d="M22.5 18.5l5.5 6-5.5 6-5.5-6z" fill="${c}"/>`,
  ring: (c) => `<circle cx="22.5" cy="24.5" r="4.8" fill="none" stroke="${c}" stroke-width="2.2"/>`,
  ice: (c) => `<path d="M22.5 18v13M16.5 24.5h12M18.3 20.3l8.4 8.4M26.7 20.3l-8.4 8.4" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`,
  flame: (c) => `<path d="M22.5 17c2.5 3 4.5 5.2 4.5 8a4.5 4.5 0 1 1-9 0c0-2.2 1.3-4.2 2.4-5.4.3 1.4 1.1 2 1.1 2s-.6-2.4 1-4.6z" fill="${c}"/>`,
  eye: (c) => `<path d="M15 24.5c2.2-3.5 12.8-3.5 15 0-2.2 3.5-12.8 3.5-15 0z" fill="none" stroke="${c}" stroke-width="1.8"/><circle cx="22.5" cy="24.5" r="2.2" fill="${c}"/>`,
  bow: (c) => `<path d="M17 19c6 2.5 6 8.5 0 11M16 24.5h13M26 21.5l3 3-3 3" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  bomb: (c) => `<circle cx="22" cy="26" r="4.5" fill="${c}"/><path d="M25 22l3-3M27 18l2 1" stroke="${c}" stroke-width="2" stroke-linecap="round"/>`,
  swap: (c) => `<path d="M16 22h11l-2.5-2.5M29 27H18l2.5 2.5" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  arrow_up: (c) => `<path d="M22.5 18l5 5.5h-3.2V30h-3.6v-6.5H17.5z" fill="${c}"/>`,
  fang: (c) => `<path d="M17 20l2.2 8 3.3-5.5 3.3 5.5L28 20z" fill="${c}"/>`,
  shield_mark: (c) => `<path d="M22.5 19l5 2v4.5c0 3-2 4.8-5 6-3-1.2-5-3-5-6V21z" fill="none" stroke="${c}" stroke-width="2"/>`,
  spiral: (c) => `<circle cx="22.5" cy="24.5" r="5" fill="none" stroke="${c}" stroke-width="1.8" stroke-dasharray="6 3"/><circle cx="22.5" cy="24.5" r="1.8" fill="${c}"/>`,
  joker: (c) => `<path d="M16 27c2-5 4-7 6.5-2 2.5-5 4.5-3 6.5 2" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/><circle cx="16" cy="21" r="1.6" fill="${c}"/><circle cx="22.5" cy="18.5" r="1.6" fill="${c}"/><circle cx="29" cy="21" r="1.6" fill="${c}"/>`
};

const RARITY_TINT = {
  COMMON: null,
  RARE: '#3b82f6',
  EPIC: '#a855f7',
  LEGENDARY: '#f59e0b',
  MYTHIC: '#ef4444'
};

let gradSeq = 0;
const templateCache = new Map();

function buildGradientDef(tier) {
  if (!tier || !tier.isGradient || !tier.stops) return '';
  const stopsSvg = tier.stops.map(st => `<stop offset="${st.offset}" stop-color="${st.color}"/>`).join('');
  const anim = tier.animated
    ? `<animateTransform attributeName="gradientTransform" type="rotate" from="0 22.5 22.5" to="360 22.5 22.5" dur="${tier.animDur || '6s'}" repeatCount="indefinite"/>`
    : '';
  return `<defs><linearGradient id="__GID__" gradientUnits="userSpaceOnUse" x1="2" y1="2" x2="43" y2="43">${stopsSvg}${anim}</linearGradient></defs>`;
}

export function renderPieceSvg(pieceDef, color = 'w', options = {}) {
  if (!pieceDef) return '';
  const showBadge = options.showBadge !== false;
  const compact = !!options.compact;
  const shield = options.shield || 0;
  const frozen = !!options.frozen;
  const hasRank = options.ownerRating !== undefined && options.ownerRating !== null;
  const tier = hasRank ? getRankBorderTheme(options.ownerRating) : null;
  const tierKey = tier ? tier.id : 'none';

  const key = `${pieceDef.id}_${color}_${showBadge ? 1 : 0}_${compact ? 1 : 0}_${shield}_${frozen ? 1 : 0}_${tierKey}`;

  let tpl = templateCache.get(key);
  if (!tpl) {
    const isWhite = color === 'w';
    const fill = isWhite ? '#faf9f5' : '#22201d';
    const innerStroke = isWhite ? '#1b1a18' : '#e8e5dc';
    const detail = isWhite ? '#3b3833' : '#d5d1c8';
    const emblemColor = pieceDef.accent || RARITY_TINT[pieceDef.rarity] || (isWhite ? '#4a6b32' : '#9ed468');

    const shapeFn = BASE_SHAPES[pieceDef.svgShape] || BASE_SHAPES.pawn;
    const emblemFn = EMBLEMS[pieceDef.emblem || 'none'] || EMBLEMS.none;
    const isStandard = pieceDef.category === 'standard';

    const tierDefs = tier ? buildGradientDef(tier) : '';
    const tierPaint = tier ? (tier.isGradient ? 'url(#__GID__)' : tier.stroke) : null;

    // Clean rank-tier border applied ONLY to the piece's own silhouette outline (no circular outer ring!)
    const tierSilhouetteBorder = tier
      ? `<g class="rank-silhouette-border">${shapeFn('none', tierPaint, null, tier.isGradient ? 4.8 : 4.1)}</g>`
      : '';

    const symbolBadge = (!isStandard && showBadge && pieceDef.symbol)
      ? `<g>
           <rect x="25.5" y="29" width="17.5" height="12.5" rx="3.5" fill="${isWhite ? '#1f1e1b' : '#f3f1ea'}" stroke="${tierPaint || emblemColor}" stroke-width="1.3"/>
           <text x="34.25" y="38.2" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.2" font-weight="800" fill="${isWhite ? '#ffffff' : '#1b1a18'}">${pieceDef.symbol}</text>
         </g>`
      : '';

    const shieldOverlay = shield > 0
      ? `<g>
           <path d="M9 5l5 2v4.5c0 2.8-2 4.6-5 5.8-3-1.2-5-3-5-5.8V7z" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.2"/>
         </g>`
      : '';

    const frozenOverlay = frozen
      ? `<rect x="2" y="2" width="41" height="41" rx="8" fill="rgba(56, 189, 248, 0.24)" stroke="#7dd3fc" stroke-width="1.6"/>`
      : '';

    tpl = `<svg viewBox="0 0 45 45" class="piece-svg ${tier ? 'tier-' + tier.id : ''}" aria-label="${pieceDef.nameKo}">
      ${tierDefs}
      ${tierSilhouetteBorder}
      ${shapeFn(fill, innerStroke, detail, tier ? 1.2 : 1.8)}
      ${!isStandard ? emblemFn(emblemColor) : ''}
      ${symbolBadge}
      ${shieldOverlay}
      ${frozenOverlay}
    </svg>`;

    templateCache.set(key, tpl);
  }

  if (tier && tier.isGradient) {
    const uid = `rtg_${tier.id}_${++gradSeq}`;
    return tpl.replaceAll('__GID__', uid);
  }
  return tpl;
}
