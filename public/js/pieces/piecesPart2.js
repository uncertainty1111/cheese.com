// Fairy Chess Catalog Part 2 (Pieces 55 - 108)
// Coordinate convention: [dx, df] where dx = file delta, df = forward rank delta (+1 toward opponent)

const ORTHO = [[1,0],[-1,0],[0,1],[0,-1]];
const DIAG = [[1,1],[-1,1],[1,-1],[-1,-1]];
const QUEEN_DIRS = [...ORTHO, ...DIAG];
const KNIGHT_DIRS = [[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]];

function symLeaps(a, b, mode = 'mc') {
  const set = new Set();
  const res = [];
  const pairs = [[a,b],[a,-b],[-a,b],[-a,-b],[b,a],[b,-a],[-b,a],[-b,-a]];
  for (const [x, y] of pairs) {
    const k = `${x},${y}`;
    if (!set.has(k)) {
      set.add(k);
      res.push([x, y, mode]);
    }
  }
  return res;
}

function slidesFrom(dirs, maxDist = 7, mode = 'mc') {
  return dirs.map(([dx, df]) => [dx, df, maxDist, mode]);
}

export const PIECES_PART_2 = [
  // ======================== 3. 라이더 & 꺾임 기물 (Part 2: 4종) ========================
  {
    id: 'moa', nameKo: '모아', nameEn: 'Moa', category: 'rider', rarity: 'COMMON', cost: 2,
    symbol: 'MO', svgShape: 'shogi', emblem: 'diamond', accent: '#38bdf8',
    betza: 'nN (대각 멱 검사 마)',
    descKo: '마오의 대각선 버전! 대각선 1칸 길목이 비어 있을 때 그 너머 나이트 위치로 이동합니다(2점).',
    rules: {
      lameLeaps: [
        { block: [1, 1], to: [2, 1] }, { block: [1, 1], to: [1, 2] },
        { block: [-1, 1], to: [-2, 1] }, { block: [-1, 1], to: [-1, 2] },
        { block: [1, -1], to: [2, -1] }, { block: [1, -1], to: [1, -2] },
        { block: [-1, -1], to: [-2, -1] }, { block: [-1, -1], to: [-1, -2] }
      ]
    }
  },
  {
    id: 'elephant_xq', nameKo: '상 (샹치 코끼리)', nameEn: 'Xiangqi Elephant', category: 'rider', rarity: 'COMMON', cost: 2,
    symbol: 'EL', svgShape: 'shogi', emblem: 'ring', accent: '#10b981',
    betza: 'nA (대각 멱 검사 2칸)',
    descKo: '샹치의 상(象)! 대각선 1칸이 비어 있을 때 대각선 2칸(2,2)으로 이동·포획합니다(2점).',
    rules: {
      lameLeaps: [
        { block: [1, 1], to: [2, 2] }, { block: [-1, 1], to: [-2, 2] },
        { block: [1, -1], to: [2, -2] }, { block: [-1, -1], to: [-2, -2] }
      ]
    }
  },
  {
    id: 'rhino', nameKo: '라이노', nameEn: 'Rhino', category: 'rider', rarity: 'EPIC', cost: 6,
    symbol: 'RH', svgShape: 'dragon', emblem: 'arrow_up', accent: '#f97316',
    betza: 't[NB] (나이트 후 대각 슬라이드)',
    descKo: '나이트로 1칸 도약한 뒤 바깥쪽 대각선으로 거침없이 돌진하는 코뿔소 기물(6점).',
    rules: {
      bentSlides: [
        { first: [2, 1], then: [[1, 1]], maxDist: 6 },
        { first: [1, 2], then: [[1, 1]], maxDist: 6 },
        { first: [-2, 1], then: [[-1, 1]], maxDist: 6 },
        { first: [-1, 2], then: [[-1, 1]], maxDist: 6 },
        { first: [2, -1], then: [[1, -1]], maxDist: 6 },
        { first: [1, -2], then: [[1, -1]], maxDist: 6 },
        { first: [-2, -1], then: [[-1, -1]], maxDist: 6 },
        { first: [-1, -2], then: [[-1, -1]], maxDist: 6 }
      ]
    }
  },
  {
    id: 'night_queen', nameKo: '나이트퀸', nameEn: 'Night-Queen', category: 'rider', rarity: 'MYTHIC', cost: 13,
    symbol: 'NQ', svgShape: 'queen', emblem: 'bolt', accent: '#ef4444',
    betza: 'Q+NN (퀸+나이트라이더)',
    descKo: '퀸의 8방향 슬라이드와 나이트라이더의 연속 L자 직선 도약을 융합한 초월급 신화 기물(13점).',
    rules: { slides: [...slidesFrom(QUEEN_DIRS, 7), ...slidesFrom(KNIGHT_DIRS, 7)] }
  },

  // ======================== 4. 호퍼 & 포(Cannon) 계열 (12종) ========================
  {
    id: 'cannon', nameKo: '캐논 (포)', nameEn: 'Cannon', category: 'hopper', rarity: 'RARE', cost: 5,
    symbol: 'CN', svgShape: 'cannon', emblem: 'none', accent: '#f97316',
    betza: 'mRcpR (샹치 포)',
    descKo: '이동은 룩처럼 빈칸을 달리지만, 포획할 때는 반드시 직선상 기물 1개(포다리)를 뛰어넘어 적을 타격합니다(5점).',
    rules: {
      slides: slidesFrom(ORTHO, 7, 'm'),
      hoppers: [{ dirs: ORTHO, screens: [1], land: 'any_capture' }]
    }
  },
  {
    id: 'vao', nameKo: '바오', nameEn: 'Vao', category: 'hopper', rarity: 'RARE', cost: 3,
    symbol: 'VO', svgShape: 'cannon', emblem: 'diamond', accent: '#38bdf8',
    betza: 'mBcpB (대각 포)',
    descKo: '비숍 방향의 캐논! 대각선 빈칸을 슬라이드하며 대각선 포다리 1개를 뛰어넘어 적을 포격합니다(3점).',
    rules: {
      slides: slidesFrom(DIAG, 7, 'm'),
      hoppers: [{ dirs: DIAG, screens: [1], land: 'any_capture' }]
    }
  },
  {
    id: 'leo', nameKo: '레오', nameEn: 'Leo', category: 'hopper', rarity: 'EPIC', cost: 7,
    symbol: 'LO', svgShape: 'cannon', emblem: 'crown', accent: '#a855f7',
    betza: 'mQcpQ (퀸 포)',
    descKo: '캐논 + 바오! 퀸처럼 8방향 빈칸을 자유롭게 이동하고, 8방향 어디든 포다리 1개를 넘어 적을 포획합니다(7점).',
    rules: {
      slides: slidesFrom(QUEEN_DIRS, 7, 'm'),
      hoppers: [{ dirs: QUEEN_DIRS, screens: [1], land: 'any_capture' }]
    }
  },
  {
    id: 'grasshopper', nameKo: '그래스호퍼 (메뚜기)', nameEn: 'Grasshopper', category: 'hopper', rarity: 'RARE', cost: 3,
    symbol: 'GH', svgShape: 'hopper', emblem: 'none', accent: '#81b64c',
    betza: 'gQ (8방향 1기물 넘어 착지)',
    descKo: '페어리 체스 최고 인기 기물! 퀸 방향의 기물 1개를 뛰어넘어 바로 그 다음 칸에 착지(이동·포획)합니다(3점).',
    rules: { hoppers: [{ dirs: QUEEN_DIRS, screens: [1], land: 'immediate_mc' }] }
  },
  {
    id: 'rookhopper', nameKo: '룩호퍼', nameEn: 'Rook-Hopper', category: 'hopper', rarity: 'COMMON', cost: 2,
    symbol: 'RHp', svgShape: 'hopper', emblem: 'cross', accent: '#22c55e',
    betza: 'gR (직선 메뚜기)',
    descKo: '상하좌우 직선상의 기물 1개를 뛰어넘어 바로 다음 칸에 착지·포획합니다(2점).',
    rules: { hoppers: [{ dirs: ORTHO, screens: [1], land: 'immediate_mc' }] }
  },
  {
    id: 'bishopshopper', nameKo: '비숍호퍼', nameEn: 'Bishop-Hopper', category: 'hopper', rarity: 'COMMON', cost: 2,
    symbol: 'BHp', svgShape: 'hopper', emblem: 'diamond', accent: '#10b981',
    betza: 'gB (대각 메뚜기)',
    descKo: '대각선 방향의 기물 1개를 뛰어넘어 바로 다음 칸에 착지·포획합니다(2점).',
    rules: { hoppers: [{ dirs: DIAG, screens: [1], land: 'immediate_mc' }] }
  },
  {
    id: 'kangaroo', nameKo: '캥거루', nameEn: 'Kangaroo', category: 'hopper', rarity: 'RARE', cost: 4,
    symbol: 'KG', svgShape: 'hopper', emblem: 'bolt', accent: '#f59e0b',
    betza: 'gQ2 (2기물 넘어 착지)',
    descKo: '퀸 방향으로 기물 1개 또는 2개를 연속으로 뛰어넘어 그 직후 칸에 착지·포획하는 이단 도약 기물(4점).',
    rules: { hoppers: [{ dirs: QUEEN_DIRS, screens: [1, 2], land: 'immediate_mc' }] }
  },
  {
    id: 'cannon_knight', nameKo: '캐논 나이트', nameEn: 'Cannon-Knight', category: 'hopper', rarity: 'EPIC', cost: 7,
    symbol: 'CNK', svgShape: 'cannon', emblem: 'star', accent: '#fb7185',
    betza: 'Cannon+N',
    descKo: '캐논(포)의 원거리 포격과 나이트의 L자 도약을 합친 기동 포병 기물(7점).',
    rules: {
      slides: slidesFrom(ORTHO, 7, 'm'),
      leaps: symLeaps(2, 1),
      hoppers: [{ dirs: ORTHO, screens: [1], land: 'any_capture' }]
    }
  },
  {
    id: 'siege_cannon', nameKo: '시즈 캐논 (중포)', nameEn: 'Siege Cannon', category: 'hopper', rarity: 'EPIC', cost: 6,
    symbol: 'SC', svgShape: 'cannon', emblem: 'flame', accent: '#ef4444',
    betza: 'mRcp1-2R (이중 포다리)',
    descKo: '상하좌우 빈칸 이동 + 포다리 1개 또는 2개를 뛰어넘어 적 진영 깊숙이 폭격하는 중포(6점).',
    rules: {
      slides: slidesFrom(ORTHO, 7, 'm'),
      hoppers: [{ dirs: ORTHO, screens: [1, 2], land: 'any_capture' }]
    }
  },
  {
    id: 'locust', nameKo: '로커스트 (식충 메뚜기)', nameEn: 'Locust', category: 'hopper', rarity: 'EPIC', cost: 4,
    symbol: 'LC', svgShape: 'hopper', emblem: 'fang', accent: '#84cc16',
    betza: '체커식 8방향 도약 포획',
    descKo: '퀸 방향으로 적 기물 바로 너머 빈칸에 뛰어넘어 착지하면서, 뛰어넘은 적 기물을 잡아먹습니다! (근접 1칸 빈칸 이동 겸비)',
    rules: {
      leaps: QUEEN_DIRS.map(d => [...d, 'm']),
      hoppers: [{ dirs: QUEEN_DIRS, screens: [1], land: 'locust' }]
    }
  },
  {
    id: 'nighthopper', nameKo: '나이트호퍼', nameEn: 'Night-Hopper', category: 'hopper', rarity: 'RARE', cost: 3,
    symbol: 'NH', svgShape: 'knight', emblem: 'spiral', accent: '#06b6d4',
    betza: 'gNN (나이트 발판 도약)',
    descKo: '나이트 위치(2,1)에 기물이 있으면 그것을 발판 삼아 같은 방향으로 한 번 더 나이트 도약(4,2)합니다. 기본 1칸 이동 포함.',
    rules: {
      leaps: symLeaps(1, 0, 'm'),
      hoppers: [{ dirs: KNIGHT_DIRS, screens: [1], land: 'nighthopper' }]
    }
  },
  {
    id: 'dragon_cannon', nameKo: '드래곤 캐논', nameEn: 'Dragon Cannon', category: 'hopper', rarity: 'LEGENDARY', cost: 8,
    symbol: 'DC', svgShape: 'cannon', emblem: 'bolt', accent: '#f59e0b',
    betza: 'Leo+K',
    descKo: '레오(8방향 포격)에 만(8방향 1칸 직접 포획)을 결합해 근접전 약점을 완전히 없앤 전설 포병(8점).',
    rules: {
      slides: slidesFrom(QUEEN_DIRS, 7, 'm'),
      leaps: QUEEN_DIRS.map(d => [...d, 'mc']),
      hoppers: [{ dirs: QUEEN_DIRS, screens: [1], land: 'any_capture' }]
    }
  },

  // ======================== 5. 쇼기 & 동양 전통 변형 기물 (12종) ========================
  {
    id: 'gold_general', nameKo: '금장 (Gold General)', nameEn: 'Gold General', category: 'eastern', rarity: 'COMMON', cost: 3,
    symbol: '금', svgShape: 'shogi', emblem: 'crown', accent: '#eab308',
    betza: 'WfF (전방 3+좌우+후방 1)',
    descKo: '쇼기의 금장! 전방 3방향, 좌우, 후방 직선 등 총 6방향으로 1칸 이동·포획합니다(3점).',
    rules: { leaps: [[0,1,'mc'],[1,1,'mc'],[-1,1,'mc'],[1,0,'mc'],[-1,0,'mc'],[0,-1,'mc']] }
  },
  {
    id: 'silver_general', nameKo: '은장 (Silver General)', nameEn: 'Silver General', category: 'eastern', rarity: 'COMMON', cost: 2,
    symbol: '은', svgShape: 'shogi', emblem: 'diamond', accent: '#94a3b8',
    betza: 'FfW (전방 3+후방 대각 2)',
    descKo: '쇼기의 은장! 전방 3방향과 후방 대각선 2방향 등 5방향으로 1칸 이동·포획합니다(2점).',
    rules: { leaps: [[0,1,'mc'],[1,1,'mc'],[-1,1,'mc'],[1,-1,'mc'],[-1,-1,'mc']] }
  },
  {
    id: 'copper_general', nameKo: '동장 (Copper General)', nameEn: 'Copper General', category: 'eastern', rarity: 'COMMON', cost: 2,
    symbol: '동', svgShape: 'shogi', emblem: 'cross', accent: '#d97706',
    betza: 'fFvW (전방 3+후방 1)',
    descKo: '주쇼기의 동장! 전방 3방향과 후방 직선 1칸 등 4방향으로 움직이는 견실한 전위 기물(2점).',
    rules: { leaps: [[0,1,'mc'],[1,1,'mc'],[-1,1,'mc'],[0,-1,'mc']] }
  },
  {
    id: 'lance', nameKo: '향차 (랜스)', nameEn: 'Lance', category: 'eastern', rarity: 'COMMON', cost: 2,
    symbol: '향', svgShape: 'spear', emblem: 'arrow_up', accent: '#38bdf8',
    betza: 'fR (정면 무한 돌격)',
    descKo: '쇼기의 향차! 오직 정면 직선 방향으로만 무한히 돌격합니다. 끝 랭크 도달 시 승진 가능(2점).',
    rules: { slides: [[0, 1, 7, 'mc']], pawn: { promotable: true } }
  },
  {
    id: 'reverse_chariot', nameKo: '반차', nameEn: 'Reverse Chariot', category: 'eastern', rarity: 'COMMON', cost: 3,
    symbol: '반', svgShape: 'shogi', emblem: 'swap', accent: '#22c55e',
    betza: 'vR (전후 무한 슬라이드)',
    descKo: '주쇼기의 반차! 파일(세로줄)을 따라 전후방으로 거리 제한 없이 오가는 전차 기물(3점).',
    rules: { slides: [[0, 1, 7, 'mc'], [0, -1, 7, 'mc']] }
  },
  {
    id: 'side_mover', nameKo: '횡행', nameEn: 'Side Mover', category: 'eastern', rarity: 'RARE', cost: 4,
    symbol: '횡', svgShape: 'shogi', emblem: 'bolt', accent: '#3b82f6',
    betza: 'sRvW (좌우 무한+전후 1칸)',
    descKo: '주쇼기의 횡행! 좌우로는 무한 슬라이드하고 전후로는 1칸 이동하는 랭크 지배자(4점).',
    rules: { slides: [[1, 0, 7, 'mc'], [-1, 0, 7, 'mc']], leaps: [[0, 1, 'mc'], [0, -1, 'mc']] }
  },
  {
    id: 'vertical_mover', nameKo: '종행', nameEn: 'Vertical Mover', category: 'eastern', rarity: 'RARE', cost: 4,
    symbol: '종', svgShape: 'shogi', emblem: 'arrow_up', accent: '#8b5cf6',
    betza: 'vRsW (전후 무한+좌우 1칸)',
    descKo: '주쇼기의 종행! 전후방으로 무한 슬라이드하고 좌우로는 1칸 이동하는 파일 관통 기물(4점).',
    rules: { slides: [[0, 1, 7, 'mc'], [0, -1, 7, 'mc']], leaps: [[1, 0, 'mc'], [-1, 0, 'mc']] }
  },
  {
    id: 'shogi_knight', nameKo: '계마 (쇼기 나이트)', nameEn: 'Shogi Knight', category: 'eastern', rarity: 'COMMON', cost: 1,
    symbol: '계', svgShape: 'knight', emblem: 'arrow_up', accent: '#84cc16',
    betza: 'ffN (전방 (1,2) 도약)',
    descKo: '쇼기의 계마! 전방 2칸 앞 좌우 1칸으로만 도약하는 초저가 기습 기물. 끝 랭크 도달 시 승진 가능(1점).',
    rules: { leaps: [[1, 2, 'mc'], [-1, 2, 'mc']], pawn: { promotable: true } }
  },
  {
    id: 'kirin', nameKo: '기린 (Kirin)', nameEn: 'Kirin', category: 'eastern', rarity: 'RARE', cost: 3,
    symbol: '기', svgShape: 'dragon', emblem: 'diamond', accent: '#f59e0b',
    betza: 'F+D',
    descKo: '주쇼기의 전설 영수 기린! 대각선 1칸(퍼즈)과 상하좌우 2칸 도약(다바바)을 구사합니다(3점).',
    rules: { leaps: [...symLeaps(1, 1), ...symLeaps(2, 0)] }
  },
  {
    id: 'ho_oh', nameKo: '봉황 (Ho-oh)', nameEn: 'Ho-oh', category: 'eastern', rarity: 'RARE', cost: 3,
    symbol: '봉', svgShape: 'wing', emblem: 'ring', accent: '#fb7185',
    betza: 'W+A',
    descKo: '주쇼기의 영수 봉황! 상하좌우 1칸(와지르)과 대각선 2칸 도약(알필)으로 날아오릅니다(3점).',
    rules: { leaps: [...symLeaps(1, 0), ...symLeaps(2, 2)] }
  },
  {
    id: 'blind_tiger', nameKo: '맹호 (Blind Tiger)', nameEn: 'Blind Tiger', category: 'eastern', rarity: 'COMMON', cost: 2,
    symbol: '호', svgShape: 'shogi', emblem: 'fang', accent: '#f97316',
    betza: 'K-fW (정면 제외 7방향 1칸)',
    descKo: '주쇼기의 맹호! 정면 바로 앞 1칸만 못 가고 나머지 7방향 모두 1칸 이동·포획합니다(2점).',
    rules: { leaps: [[1,1,'mc'],[-1,1,'mc'],[1,0,'mc'],[-1,0,'mc'],[0,-1,'mc'],[1,-1,'mc'],[-1,-1,'mc']] }
  },
  {
    id: 'lion_dog', nameKo: '사자견 (코마이누)', nameEn: 'Lion Dog', category: 'eastern', rarity: 'LEGENDARY', cost: 7,
    symbol: '사', svgShape: 'dragon', emblem: 'star', accent: '#f59e0b',
    betza: 'Q3+N (사자 돌격)',
    descKo: '대쇼기의 명물 사자견을 체스 밸런스에 맞춰 구현! 8방향 최대 2칸 슬라이드 + 나이트 도약으로 근중거리를 제패합니다(7점).',
    rules: { slides: slidesFrom(QUEEN_DIRS, 2), leaps: symLeaps(2, 1) }
  },

  // ======================== 6. 특수 보병 / 폰 변형 (12종) ========================
  {
    id: 'berolina_pawn', nameKo: '베롤리나 폰', nameEn: 'Berolina Pawn', category: 'pawn', rarity: 'COMMON', cost: 1,
    symbol: 'BP', svgShape: 'pawn', emblem: 'diamond', accent: '#22c55e',
    betza: 'fmFfcW (대각 전진·정면 포획)',
    descKo: '나무위키 단골 변형 폰! 일반 폰과 반대로 대각선 전방 1칸(첫 수 2칸)으로 이동하고 정면 1칸을 포획합니다. 승진 가능(1점).',
    rules: {
      leaps: [[1, 1, 'm'], [-1, 1, 'm'], [0, 1, 'c']],
      pawn: { berolinaDouble: true, promotable: true }
    }
  },
  {
    id: 'sergeant', nameKo: '서전트', nameEn: 'Sergeant', category: 'pawn', rarity: 'COMMON', cost: 2,
    symbol: 'SG', svgShape: 'pawn', emblem: 'arrow_up', accent: '#3b82f6',
    betza: 'fK (전방 3방향 이동·포획)',
    descKo: '폰 + 베롤리나 폰 통합형 하사관! 전방 3방향 어디로든 이동하고 포획하며 첫 수 정면 2칸 및 승진이 가능합니다(2점).',
    rules: {
      leaps: [[0, 1, 'mc'], [1, 1, 'mc'], [-1, 1, 'mc']],
      pawn: { doubleStep: true, promotable: true }
    }
  },
  {
    id: 'soldier', nameKo: '병졸 (장기 졸)', nameEn: 'Soldier', category: 'pawn', rarity: 'COMMON', cost: 1,
    symbol: '졸', svgShape: 'shogi', emblem: 'none', accent: '#81b64c',
    betza: 'fW (+적진 좌우 해금)',
    descKo: '샹치의 병/졸! 정면 1칸 이동·포획하며, 보드 중앙(5랭크 이상)을 넘으면 좌우 1칸 이동·포획이 해금됩니다. 승진 가능(1점).',
    rules: {
      leaps: [[0, 1, 'mc']],
      pawn: { soldierRiver: true, promotable: true }
    }
  },
  {
    id: 'pikeman', nameKo: '파이크맨 (창병)', nameEn: 'Pikeman', category: 'pawn', rarity: 'RARE', cost: 2,
    symbol: 'PK', svgShape: 'spear', emblem: 'none', accent: '#38bdf8',
    betza: 'Pawn + 정면 2칸 찌르기',
    descKo: '일반 폰 행마에 더해 긴 창으로 정면 2칸 앞의 적을(중간이 비어 있으면) 찔러 포획합니다! 승진 가능(2점).',
    rules: {
      leaps: [[0, 1, 'm'], [1, 1, 'c'], [-1, 1, 'c']],
      slides: [[0, 1, 2, 'c']],
      pawn: { doubleStep: true, promotable: true }
    }
  },
  {
    id: 'torpedo_pawn', nameKo: '토페도 폰', nameEn: 'Torpedo Pawn', category: 'pawn', rarity: 'RARE', cost: 2,
    symbol: 'TP', svgShape: 'pawn', emblem: 'bolt', accent: '#f59e0b',
    betza: '항상 정면 1~2칸 이동',
    descKo: '첫 수뿐만 아니라 경기 내내 언제든 정면 1~2칸 쾌속 전진하는 어뢰 보병! 대각선 포획 및 승진 가능(2점).',
    rules: {
      leaps: [[0, 1, 'm'], [1, 1, 'c'], [-1, 1, 'c']],
      pawn: { alwaysDouble: true, enPassant: true, promotable: true }
    }
  },
  {
    id: 'iron_pawn', nameKo: '아이언 폰', nameEn: 'Iron Pawn', category: 'pawn', rarity: 'RARE', cost: 2,
    symbol: 'IP', svgShape: 'shield', emblem: 'shield_mark', accent: '#38bdf8',
    betza: 'Pawn + 보호막 1회',
    descKo: '단단한 철갑 보호막(1회)을 두른 중장갑 폰! 첫 번째 피격 시 파괴되지 않고 보호막만 깨집니다. 승진 가능(2점).',
    rules: {
      leaps: [[0, 1, 'm'], [1, 1, 'c'], [-1, 1, 'c']],
      pawn: { doubleStep: true, promotable: true },
      shield: 1
    }
  },
  {
    id: 'scout_pawn', nameKo: '스카우트 폰', nameEn: 'Scout Pawn', category: 'pawn', rarity: 'COMMON', cost: 2,
    symbol: 'SP', svgShape: 'pawn', emblem: 'swap', accent: '#a3e635',
    betza: 'Pawn + 후방 1칸 후퇴',
    descKo: '일반 폰 능력에 후방 직선 1칸 비포획 후퇴를 추가해 폰 구조를 유연하게 재정비하는 정찰병! 승진 가능(2점).',
    rules: {
      leaps: [[0, 1, 'm'], [0, -1, 'm'], [1, 1, 'c'], [-1, 1, 'c']],
      pawn: { doubleStep: true, promotable: true }
    }
  },
  {
    id: 'lancer_pawn', nameKo: '랜서 폰', nameEn: 'Lancer Pawn', category: 'pawn', rarity: 'RARE', cost: 2,
    symbol: 'LP', svgShape: 'spear', emblem: 'bolt', accent: '#fb923c',
    betza: 'fmW + 전방 나이트 포획',
    descKo: '정면 1칸(첫 수 2칸) 전진하되, 포획은 전방 나이트 위치(±1, +2)로 기습 창격을 날립니다! 승진 가능(2점).',
    rules: {
      leaps: [[0, 1, 'm'], [1, 2, 'c'], [-1, 2, 'c']],
      pawn: { doubleStep: true, promotable: true }
    }
  },
  {
    id: 'prince', nameKo: '프린스 (왕자)', nameEn: 'Prince', category: 'pawn', rarity: 'EPIC', cost: 3,
    symbol: 'PR', svgShape: 'king', emblem: 'arrow_up', accent: '#c084fc',
    betza: 'K + 첫 수 2칸 + 승진',
    descKo: '전방향 1칸 이동·포획(만 행마)에 첫 수 정면 2칸 돌격 및 끝 랭크 승진 능력까지 갖춘 정예 왕자(3점).',
    rules: {
      leaps: QUEEN_DIRS.map(d => [...d, 'mc']),
      pawn: { doubleStep: true, promotable: true }
    }
  },
  {
    id: 'vanguard', nameKo: '뱅가드 (선봉대)', nameEn: 'Vanguard', category: 'pawn', rarity: 'RARE', cost: 2,
    symbol: 'VG', svgShape: 'pawn', emblem: 'star', accent: '#ec4899',
    betza: '대각 1~2칸 전진 + 전방 3방향 포획',
    descKo: '전방 대각선으로 1~2칸 매끄럽게 파고들며 전방 3방향 1칸의 적을 베어버리는 선봉 보병! 승진 가능(2점).',
    rules: {
      slides: [[1, 1, 2, 'm'], [-1, 1, 2, 'm']],
      leaps: [[0, 1, 'c'], [1, 1, 'c'], [-1, 1, 'c']],
      pawn: { promotable: true }
    }
  },
  {
    id: 'petard', nameKo: '페타드 (폭탄병)', nameEn: 'Petard', category: 'pawn', rarity: 'EPIC', cost: 2,
    symbol: 'PT', svgShape: 'pawn', emblem: 'bomb', accent: '#ef4444',
    betza: 'Pawn + 동귀어진 자폭',
    descKo: '폭약을 짊어진 결사대! 비로열 적 기물을 포획하거나 적에게 잡힐 때 폭발하여 공격자와 함께 전장에서 사라집니다(킹 제외, 2점).',
    rules: {
      leaps: [[0, 1, 'm'], [1, 1, 'c'], [-1, 1, 'c']],
      pawn: { doubleStep: true, promotable: true },
      explosive: true
    }
  },
  {
    id: 'banner_pawn', nameKo: '기수병 (배너 폰)', nameEn: 'Banner Pawn', category: 'pawn', rarity: 'RARE', cost: 2,
    symbol: 'BN', svgShape: 'pawn', emblem: 'cross', accent: '#fbbf24',
    betza: 'Pawn + 좌우 1칸 이동',
    descKo: '폰 능력에 좌우 1칸 수평 이동(비포획)을 추가해 상대 폰 체인을 옆으로 우회 돌파합니다! 승진 가능(2점).',
    rules: {
      leaps: [[0, 1, 'm'], [1, 0, 'm'], [-1, 0, 'm'], [1, 1, 'c'], [-1, 1, 'c']],
      pawn: { doubleStep: true, promotable: true }
    }
  },

  // ======================== 7. 바로크(Ultima) & 신화 특수능력 기물 (14종) ========================
  {
    id: 'immobilizer', nameKo: '이모빌라이저', nameEn: 'Immobilizer', category: 'baroque', rarity: 'LEGENDARY', cost: 6,
    symbol: 'IM', svgShape: 'orb', emblem: 'ice', accent: '#38bdf8',
    betza: 'mQ + 인접 8칸 적 빙결',
    descKo: '나무위키 최고 인기 바로크 기물! 퀸처럼 빈칸으로 이동(직접 포획 불가)하며, 인접 8칸의 모든 적 기물을 완전히 얼려 움직이지 못하게 봉쇄합니다(6점).',
    rules: { slides: slidesFrom(QUEEN_DIRS, 7, 'm'), immobilizer: 'all' }
  },
  {
    id: 'withdrawer', nameKo: '위드드로워', nameEn: 'Withdrawer', category: 'baroque', rarity: 'EPIC', cost: 4,
    symbol: 'WD', svgShape: 'orb', emblem: 'swap', accent: '#a855f7',
    betza: 'mQ + 후퇴 원격 포획',
    descKo: '바로크 체스의 후퇴 암살자! 퀸처럼 빈칸으로 이동하며, 인접한 적 기물에게서 정반대 일직선으로 멀어질 때 그 적 기물을 제거합니다(4점).',
    rules: { slides: slidesFrom(QUEEN_DIRS, 7, 'm'), withdrawer: true }
  },
  {
    id: 'longleaper', nameKo: '롱리퍼', nameEn: 'Long Leaper', category: 'baroque', rarity: 'EPIC', cost: 5,
    symbol: 'LL', svgShape: 'hopper', emblem: 'flame', accent: '#f97316',
    betza: 'mQ + 직선 적 넘어 포획',
    descKo: '바로크 체스의 장거리 도약수! 퀸처럼 빈칸을 달리며, 8방향 일직선상의 적 기물 1개를 뛰어넘어 뒤쪽 빈칸 어디든 착지해 그 적을 제거합니다(5점).',
    rules: {
      slides: slidesFrom(QUEEN_DIRS, 7, 'm'),
      hoppers: [{ dirs: QUEEN_DIRS, screens: [1], land: 'longleaper' }]
    }
  },
  {
    id: 'coordinator', nameKo: '코디네이터', nameEn: 'Coordinator', category: 'baroque', rarity: 'EPIC', cost: 5,
    symbol: 'CO', svgShape: 'orb', emblem: 'cross', accent: '#22d3ee',
    betza: 'mQ + 아군 킹 좌표 교차 격추',
    descKo: '바로크 체스의 좌표 지휘관! 퀸처럼 빈칸으로 이동한 직후, 아군 킹과 직사각형을 이루는 두 대각 꼭짓점 좌표에 있는 적 기물을 즉시 제거합니다(5점).',
    rules: { slides: slidesFrom(QUEEN_DIRS, 7, 'm'), coordinator: true }
  },
  {
    id: 'pincer', nameKo: '핀서 (협공병)', nameEn: 'Pincer', category: 'baroque', rarity: 'RARE', cost: 3,
    symbol: 'PN', svgShape: 'rook', emblem: 'fang', accent: '#fbbf24',
    betza: 'mR + 양옆 협공 포획',
    descKo: '바로크 체스의 협공 기물! 룩처럼 빈칸을 이동한 뒤 상하좌우 인접한 적을 다른 아군 기물과 양옆에서 끼워 넣으면(샌드위치) 즉시 포획합니다(3점).',
    rules: { slides: slidesFrom(ORTHO, 7, 'm'), pincer: true }
  },
  {
    id: 'joker', nameKo: '조커', nameEn: 'Joker', category: 'baroque', rarity: 'LEGENDARY', cost: 6,
    symbol: 'JK', svgShape: 'orb', emblem: 'joker', accent: '#ec4899',
    betza: '상대 직전 기물 행마 복제',
    descKo: '변칙 전술의 끝판왕! 상대가 직전 턴에 움직인 기물의 행마법을 그대로 복제해 사용합니다(첫 턴에는 켄타우로스 행마, 6점).',
    rules: { joker: true }
  },
  {
    id: 'mimic', nameKo: '미믹 (도플갱어)', nameEn: 'Mimic', category: 'baroque', rarity: 'EPIC', cost: 5,
    symbol: 'MM', svgShape: 'orb', emblem: 'eye', accent: '#a855f7',
    betza: '인접 최고점수 기물 행마 복제',
    descKo: '자신 주변 8칸에 인접한 기물(아군·적군 불문) 중 가장 점수가 높은 기물의 행마법을 실시간으로 복제합니다(주변에 없으면 용마 행마, 5점).',
    rules: { mimic: true }
  },
  {
    id: 'bowman', nameKo: '보우맨 (스나이퍼)', nameEn: 'Bowman', category: 'baroque', rarity: 'EPIC', cost: 4,
    symbol: 'BW', svgShape: 'spear', emblem: 'bow', accent: '#81b64c',
    betza: 'mK + 거리 2 제자리 저격',
    descKo: '원거리 궁수! 8방향 1칸 이동하며, 이동 대신 직선·대각선 정확히 2칸 거리의 적을 장애물을 넘어 제자리 사격으로 제거합니다(4점).',
    rules: {
      leaps: QUEEN_DIRS.map(d => [...d, 'm']),
      rangedShots: [...symLeaps(2, 0).map(([x,y]) => [x,y]), ...symLeaps(2, 2).map(([x,y]) => [x,y])]
    }
  },
  {
    id: 'catapult', nameKo: '캐터펄트 (투석기)', nameEn: 'Catapult', category: 'baroque', rarity: 'EPIC', cost: 5,
    symbol: 'CTp', svgShape: 'cannon', emblem: 'bomb', accent: '#f97316',
    betza: 'mW + 직선 3~4칸 곡사 포격',
    descKo: '공성 투석기! 상하좌우 1칸 이동하며, 이동 대신 상하좌우 정확히 3~4칸 거리의 적을 장애물 너머 제자리 곡사 포격으로 제거합니다(5점).',
    rules: {
      leaps: symLeaps(1, 0, 'm'),
      rangedShots: [[3,0],[-3,0],[0,3],[0,-3],[4,0],[-4,0],[0,4],[0,-4]]
    }
  },
  {
    id: 'iron_golem', nameKo: '아이언 골렘', nameEn: 'Iron Golem', category: 'baroque', rarity: 'EPIC', cost: 6,
    symbol: 'IG', svgShape: 'shield', emblem: 'shield_mark', accent: '#38bdf8',
    betza: 'R5 + 보호막 1회',
    descKo: '상하좌우 최대 5칸 슬라이드하며 단단한 강철 보호막(1회)을 보유해 첫 공격을 무효화하는 강철 거병(6점).',
    rules: { slides: slidesFrom(ORTHO, 5), shield: 1 }
  },
  {
    id: 'phoenix', nameKo: '불사조 피닉스', nameEn: 'Phoenix', category: 'baroque', rarity: 'LEGENDARY', cost: 7,
    symbol: 'PX', svgShape: 'wing', emblem: 'flame', accent: '#f97316',
    betza: 'B+W + 1회 본진 부활',
    descKo: '용마(비숍+와지르) 행마를 구사하며, 경기 중 최초 1회 포획당할 때 아군 1랭크 빈칸에서 화려하게 부활합니다(7점).',
    rules: { slides: slidesFrom(DIAG, 7), leaps: symLeaps(1, 0), rebirth: 1 }
  },
  {
    id: 'vampire', nameKo: '뱀파이어 로드', nameEn: 'Vampire Lord', category: 'baroque', rarity: 'LEGENDARY', cost: 7,
    symbol: 'VP', svgShape: 'dragon', emblem: 'fang', accent: '#e11d48',
    betza: 'K+N + 포획 기물 행마 흡수',
    descKo: '켄타우로스(킹+나이트) 행마로 시작해, 비로열 적 기물을 직접 포획하면 그 기물의 이동 능력을 영구 흡수·진화합니다(7점).',
    rules: { leaps: [...QUEEN_DIRS.map(d => [...d, 'mc']), ...symLeaps(2, 1)], vampire: true }
  },
  {
    id: 'warper', nameKo: '아케인 워퍼', nameEn: 'Arcane Warper', category: 'baroque', rarity: 'EPIC', cost: 4,
    symbol: 'WP', svgShape: 'orb', emblem: 'swap', accent: '#818cf8',
    betza: 'F+A + 아군 위치 교환',
    descKo: '퍼즈(대각 1칸) + 알필(대각 2칸) 이동·포획에 더해, 보드 위 어떤 아군 비로열 기물과도 순식간에 자리를 맞바꿀 수 있습니다(4점).',
    rules: { leaps: [...symLeaps(1, 1), ...symLeaps(2, 2)], swapper: true }
  },
  {
    id: 'kraken', nameKo: '심해의 크라켄', nameEn: 'Kraken', category: 'baroque', rarity: 'MYTHIC', cost: 10,
    symbol: 'KR', svgShape: 'kraken', emblem: 'ice', accent: '#ef4444',
    betza: 'N+A+D + R3 + 경량기물 봉쇄',
    descKo: '심해의 촉수 괴수! 나이트·알필·다바바 도약과 상하좌우 3칸 촉수 공격을 구사하며, 인접한 적 보병/경량기물(2점 이하)을 봉쇄합니다(10점).',
    rules: {
      leaps: [...symLeaps(2, 1), ...symLeaps(2, 2), ...symLeaps(2, 0)],
      slides: slidesFrom(ORTHO, 3),
      immobilizer: 'minor'
    }
  }
];
