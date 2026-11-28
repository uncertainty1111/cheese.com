// Fairy Chess Catalog Part 1 (Pieces 1 - 54)
// Coordinate convention: [dx, df] where dx = file delta, df = forward rank delta (+1 toward opponent)

const ORTHO = [[1,0],[-1,0],[0,1],[0,-1]];
const DIAG = [[1,1],[-1,1],[1,-1],[-1,-1]];
const QUEEN_DIRS = [...ORTHO, ...DIAG];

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

export const PIECES_PART_1 = [
  // ======================== 0. 표준 체스 기물 (6종) ========================
  {
    id: 'king', nameKo: '킹', nameEn: 'King', category: 'standard', rarity: 'COMMON', cost: 0,
    symbol: 'K', svgShape: 'king', emblem: 'none', accent: '#f5c242',
    betza: 'K (필수 로열)',
    descKo: '모든 방향 1칸 이동·포획. 잡히거나 체크메이트 당하면 패배하는 왕 기물. e1 고정 배치이며 캐슬링이 가능합니다.',
    rules: { leaps: QUEEN_DIRS.map(d => [...d, 'mc']), royal: true, canCastle: true }
  },
  {
    id: 'queen', nameKo: '퀸', nameEn: 'Queen', category: 'standard', rarity: 'COMMON', cost: 9,
    symbol: 'Q', svgShape: 'queen', emblem: 'none', accent: '#a855f7',
    betza: 'Q (R+B)',
    descKo: '가로·세로·대각선 8방향으로 막히지 않는 한 원하는 거리만큼 슬라이드하는 정통 체스 최강 기물(9점).',
    rules: { slides: slidesFrom(QUEEN_DIRS, 7) }
  },
  {
    id: 'rook', nameKo: '룩', nameEn: 'Rook', category: 'standard', rarity: 'COMMON', cost: 5,
    symbol: 'R', svgShape: 'rook', emblem: 'none', accent: '#3b82f6',
    betza: 'R',
    descKo: '상하좌우 4방향으로 거리 제한 없이 이동·포획합니다. 킹과 캐슬링이 가능한 공성 탑(5점).',
    rules: { slides: slidesFrom(ORTHO, 7), canCastle: true }
  },
  {
    id: 'bishop', nameKo: '비숍', nameEn: 'Bishop', category: 'standard', rarity: 'COMMON', cost: 3,
    symbol: 'B', svgShape: 'bishop', emblem: 'none', accent: '#22c55e',
    betza: 'B',
    descKo: '대각선 4방향으로 거리 제한 없이 이동·포획하는 장거리 주교 기물(3점).',
    rules: { slides: slidesFrom(DIAG, 7) }
  },
  {
    id: 'knight', nameKo: '나이트', nameEn: 'Knight', category: 'standard', rarity: 'COMMON', cost: 3,
    symbol: 'N', svgShape: 'knight', emblem: 'none', accent: '#f97316',
    betza: 'N (2,1)',
    descKo: '다른 기물을 뛰어넘어 (2,1) L자 형태로 도약하는 정통 기마 기물(3점).',
    rules: { leaps: symLeaps(2, 1) }
  },
  {
    id: 'pawn', nameKo: '폰', nameEn: 'Pawn', category: 'standard', rarity: 'COMMON', cost: 1,
    symbol: 'P', svgShape: 'pawn', emblem: 'none', accent: '#81b64c',
    betza: 'fmWfcF',
    descKo: '정면 1칸(첫 수 2칸) 전진, 대각선 전방 1칸 포획. 앙파상 및 끝 랭크 도달 시 승진 가능(1점).',
    rules: {
      leaps: [[0, 1, 'm'], [1, 1, 'c'], [-1, 1, 'c']],
      pawn: { doubleStep: true, enPassant: true, promotable: true }
    }
  },

  // ======================== 1. 도약 기물 / 리퍼 (18종) ========================
  {
    id: 'wazir', nameKo: '와지르', nameEn: 'Wazir', category: 'leaper', rarity: 'COMMON', cost: 1,
    symbol: 'W', svgShape: 'rook', emblem: 'cross', accent: '#84cc16',
    betza: 'W (1,0)',
    descKo: '샤트란지 계열 기초 기물. 상하좌우 4방향으로 정확히 1칸 이동·포획합니다.',
    rules: { leaps: symLeaps(1, 0) }
  },
  {
    id: 'ferz', nameKo: '퍼즈', nameEn: 'Ferz', category: 'leaper', rarity: 'COMMON', cost: 1,
    symbol: 'F', svgShape: 'bishop', emblem: 'diamond', accent: '#10b981',
    betza: 'F (1,1)',
    descKo: '고대 샤트란지의 재상 기물. 대각선 4방향으로 정확히 1칸 이동·포획합니다.',
    rules: { leaps: symLeaps(1, 1) }
  },
  {
    id: 'mann', nameKo: '만 (커머너)', nameEn: 'Mann', category: 'leaper', rarity: 'COMMON', cost: 3,
    symbol: 'M', svgShape: 'king', emblem: 'ring', accent: '#eab308',
    betza: 'K (비로열)',
    descKo: '킹과 동일하게 8방향 1칸 이동·포획하지만 체크나 체크메이트 대상이 아닌 일반 보병 지휘관.',
    rules: { leaps: QUEEN_DIRS.map(d => [...d, 'mc']) }
  },
  {
    id: 'dabbaba', nameKo: '다바바', nameEn: 'Dabbaba', category: 'leaper', rarity: 'COMMON', cost: 2,
    symbol: 'D', svgShape: 'rook', emblem: 'diamond', accent: '#38bdf8',
    betza: 'D (2,0)',
    descKo: '중세 공성 탑에서 유래한 기물. 상하좌우로 중간 기물을 뛰어넘어 정확히 2칸 도약합니다.',
    rules: { leaps: symLeaps(2, 0) }
  },
  {
    id: 'alfil', nameKo: '알필', nameEn: 'Alfil', category: 'leaper', rarity: 'COMMON', cost: 2,
    symbol: 'AL', svgShape: 'bishop', emblem: 'ring', accent: '#60a5fa',
    betza: 'A (2,2)',
    descKo: '고대 체스의 코끼리 기물. 대각선 4방향으로 중간 기물을 뛰어넘어 정확히 2칸 도약합니다.',
    rules: { leaps: symLeaps(2, 2) }
  },
  {
    id: 'threeleaper', nameKo: '스리리퍼', nameEn: 'Threeleaper', category: 'leaper', rarity: 'COMMON', cost: 2,
    symbol: '3L', svgShape: 'hopper', emblem: 'cross', accent: '#14b8a6',
    betza: 'H (3,0)',
    descKo: '상하좌우 4방향으로 중간 기물을 무시하고 정확히 3칸 직선 도약하는 장거리 점퍼.',
    rules: { leaps: symLeaps(3, 0) }
  },
  {
    id: 'tripper', nameKo: '트리퍼', nameEn: 'Tripper', category: 'leaper', rarity: 'COMMON', cost: 2,
    symbol: 'TR', svgShape: 'hopper', emblem: 'diamond', accent: '#06b6d4',
    betza: 'G (3,3)',
    descKo: '대각선 4방향으로 중간 기물을 뛰어넘어 정확히 3칸 도약하는 대각 점퍼.',
    rules: { leaps: symLeaps(3, 3) }
  },
  {
    id: 'camel', nameKo: '캐멀', nameEn: 'Camel', category: 'leaper', rarity: 'RARE', cost: 3,
    symbol: 'CM', svgShape: 'knight', emblem: 'diamond', accent: '#f59e0b',
    betza: 'C (3,1)',
    descKo: '나이트보다 길게 (3,1) 눈목자로 도약합니다. 항상 같은 색 칸으로만 이동하는 색 구속 기물.',
    rules: { leaps: symLeaps(3, 1) }
  },
  {
    id: 'zebra', nameKo: '제브라', nameEn: 'Zebra', category: 'leaper', rarity: 'RARE', cost: 3,
    symbol: 'ZB', svgShape: 'knight', emblem: 'bolt', accent: '#ec4899',
    betza: 'Z (3,2)',
    descKo: '(3,2) 쓸용자 형태로 멀리 도약하는 기물. 매 수마다 다른 색 칸으로 이동하며 수비벽을 뚫습니다.',
    rules: { leaps: symLeaps(3, 2) }
  },
  {
    id: 'giraffe', nameKo: '지라프', nameEn: 'Giraffe', category: 'leaper', rarity: 'RARE', cost: 3,
    symbol: 'GF', svgShape: 'knight', emblem: 'arrow_up', accent: '#eab308',
    betza: '(4,1)',
    descKo: '긴 목처럼 (4,1) 초장거리로 도약하는 변형 기물. 중앙 배치 시 적진 깊숙이 기습합니다.',
    rules: { leaps: symLeaps(4, 1) }
  },
  {
    id: 'antelope', nameKo: '앤틸로프', nameEn: 'Antelope', category: 'leaper', rarity: 'RARE', cost: 3,
    symbol: 'AT', svgShape: 'wing', emblem: 'bolt', accent: '#a3e635',
    betza: '(4,3)',
    descKo: '(4,3) 초대형 도약을 펼치는 영양이 모티브인 기물. 체스판 반대편으로 단숨에 기동합니다.',
    rules: { leaps: symLeaps(4, 3) }
  },
  {
    id: 'flamingo', nameKo: '플라밍고', nameEn: 'Flamingo', category: 'leaper', rarity: 'RARE', cost: 2,
    symbol: 'FL', svgShape: 'wing', emblem: 'star', accent: '#f472b6',
    betza: '(6,1)',
    descKo: '(6,1) 극단적 장거리 도약! 구석이나 측면에서 순식간에 반대편 랭크를 저격합니다.',
    rules: { leaps: symLeaps(6, 1) }
  },
  {
    id: 'frog', nameKo: '프로그', nameEn: 'Frog', category: 'leaper', rarity: 'RARE', cost: 3,
    symbol: 'FG', svgShape: 'hopper', emblem: 'ring', accent: '#22c55e',
    betza: 'F+H (1,1)+(3,0)',
    descKo: '퍼즈(대각선 1칸)와 스리리퍼(직선 3칸 도약)를 결합한 개구리 기물. 근접전과 기습을 겸합니다.',
    rules: { leaps: [...symLeaps(1, 1), ...symLeaps(3, 0)] }
  },
  {
    id: 'squirrel', nameKo: '스쿼럴', nameEn: 'Squirrel', category: 'leaper', rarity: 'EPIC', cost: 6,
    symbol: 'SQ', svgShape: 'hopper', emblem: 'star', accent: '#fb923c',
    betza: 'N+A+D (반경 2 도약)',
    descKo: '나이트+알필+다바바를 모두 결합! 자신 기준 거리 2 테두리의 16칸 어디든 장애물을 넘어 도약합니다.',
    rules: { leaps: [...symLeaps(2, 1), ...symLeaps(2, 2), ...symLeaps(2, 0)] }
  },
  {
    id: 'alibaba', nameKo: '알리바바', nameEn: 'Alibaba', category: 'leaper', rarity: 'RARE', cost: 3,
    symbol: 'AB', svgShape: 'orb', emblem: 'diamond', accent: '#38bdf8',
    betza: 'A+D (2,2)+(2,0)',
    descKo: '알필(대각선 2칸)과 다바바(직선 2칸)의 결합. 8방향 정확히 2칸을 뛰어넘는 도적 기물.',
    rules: { leaps: [...symLeaps(2, 2), ...symLeaps(2, 0)] }
  },
  {
    id: 'waffle', nameKo: '와플', nameEn: 'Waffle', category: 'leaper', rarity: 'RARE', cost: 3,
    symbol: 'WF', svgShape: 'shield', emblem: 'cross', accent: '#fbbf24',
    betza: 'W+A',
    descKo: '와지르(상하좌우 1칸) + 알필(대각선 2칸 도약). 랄프 베차의 Colorbound Clobberers 핵심 기물.',
    rules: { leaps: [...symLeaps(1, 0), ...symLeaps(2, 2)] }
  },
  {
    id: 'fad', nameKo: '패드', nameEn: 'Fad', category: 'leaper', rarity: 'RARE', cost: 4,
    symbol: 'FD', svgShape: 'bishop', emblem: 'star', accent: '#818cf8',
    betza: 'F+A+D',
    descKo: '퍼즈(1,1) + 알필(2,2) + 다바바(2,0) 결합. 색이 같은 칸을 중심으로 전방위 도약 압박을 가합니다.',
    rules: { leaps: [...symLeaps(1, 1), ...symLeaps(2, 2), ...symLeaps(2, 0)] }
  },
  {
    id: 'mastodon', nameKo: '마스토돈', nameEn: 'Mastodon', category: 'leaper', rarity: 'EPIC', cost: 5,
    symbol: 'MS', svgShape: 'shield', emblem: 'crown', accent: '#f97316',
    betza: 'K+A+D',
    descKo: '만(전방향 1칸) + 알필(대각 2칸) + 다바바(직선 2칸). 근중거리 16방향을 장악하는 중장갑 거수.',
    rules: { leaps: [...QUEEN_DIRS.map(d => [...d, 'mc']), ...symLeaps(2, 2), ...symLeaps(2, 0)] }
  },

  // ======================== 2. 복합 기물 (18종) ========================
  {
    id: 'archbishop', nameKo: '아치비숍 (추기경)', nameEn: 'Archbishop', category: 'compound', rarity: 'EPIC', cost: 7,
    symbol: 'AR', svgShape: 'bishop', emblem: 'crown', accent: '#a855f7',
    betza: 'B+N',
    descKo: '비숍 + 나이트 복합 기물(카파블랑카 체스 대표 기물). 혼자서도 체크메이트를 만들 수 있는 다재다능한 7점 강자.',
    rules: { slides: slidesFrom(DIAG, 7), leaps: symLeaps(2, 1) }
  },
  {
    id: 'chancellor', nameKo: '챈슬러 (엠프레스)', nameEn: 'Chancellor', category: 'compound', rarity: 'LEGENDARY', cost: 8,
    symbol: 'CH', svgShape: 'rook', emblem: 'crown', accent: '#f59e0b',
    betza: 'R+N',
    descKo: '룩 + 나이트 복합 기물(마샬/엠프레스). 캐슬링도 가능하며 퀸에 육박하는 파괴력을 자랑합니다(8점).',
    rules: { slides: slidesFrom(ORTHO, 7), leaps: symLeaps(2, 1), canCastle: true }
  },
  {
    id: 'amazon', nameKo: '아마존', nameEn: 'Amazon', category: 'compound', rarity: 'MYTHIC', cost: 12,
    symbol: 'AM', svgShape: 'crown_knight', emblem: 'star', accent: '#ef4444',
    betza: 'Q+N',
    descKo: '퀸 + 나이트! 나무위키 변형 체스 최강의 대표 기물 중 하나. 8방향 무한 슬라이드와 L자 도약을 모두 구사(12점).',
    rules: { slides: slidesFrom(QUEEN_DIRS, 7), leaps: symLeaps(2, 1) }
  },
  {
    id: 'centaur', nameKo: '켄타우로스', nameEn: 'Centaur', category: 'compound', rarity: 'EPIC', cost: 5,
    symbol: 'CT', svgShape: 'crown_knight', emblem: 'ring', accent: '#f59e0b',
    betza: 'K+N',
    descKo: '만(킹 행마) + 나이트 복합 기물. 인접 8칸 근접전과 L자 도약을 자유자재로 오가는 전천후 기사(5점).',
    rules: { leaps: [...QUEEN_DIRS.map(d => [...d, 'mc']), ...symLeaps(2, 1)] }
  },
  {
    id: 'wildebeest', nameKo: '윌드비스트', nameEn: 'Wildebeest', category: 'compound', rarity: 'EPIC', cost: 5,
    symbol: 'WB', svgShape: 'knight', emblem: 'flame', accent: '#ef4444',
    betza: 'N+C',
    descKo: '나이트(2,1) + 캐멀(3,1) 복합 기물. 16개의 도약 지점으로 상대 수비를 완벽하게 무력화합니다(5점).',
    rules: { leaps: [...symLeaps(2, 1), ...symLeaps(3, 1)] }
  },
  {
    id: 'champion', nameKo: '챔피언', nameEn: 'Champion', category: 'compound', rarity: 'EPIC', cost: 5,
    symbol: 'CP', svgShape: 'shield', emblem: 'star', accent: '#eab308',
    betza: 'W+D+A',
    descKo: '오메가 체스의 대표 기물. 상하좌우 1~2칸(2칸은 도약) 및 대각선 2칸 도약이 가능한 중장거리 투사.',
    rules: { leaps: [...symLeaps(1, 0), ...symLeaps(2, 0), ...symLeaps(2, 2)] }
  },
  {
    id: 'wizard', nameKo: '위저드', nameEn: 'Wizard', category: 'compound', rarity: 'EPIC', cost: 4,
    symbol: 'WZ', svgShape: 'orb', emblem: 'star', accent: '#c084fc',
    betza: 'F+C',
    descKo: '오메가 체스의 마법사 기물. 퍼즈(대각선 1칸) + 캐멀((3,1) 도약)으로 색을 유지하며 전장을 지배합니다.',
    rules: { leaps: [...symLeaps(1, 1), ...symLeaps(3, 1)] }
  },
  {
    id: 'bede', nameKo: '비드', nameEn: 'Bede', category: 'compound', rarity: 'RARE', cost: 5,
    symbol: 'BD', svgShape: 'bishop', emblem: 'cross', accent: '#38bdf8',
    betza: 'B+D',
    descKo: '비숍 + 다바바(직선 2칸 도약). 비숍의 치명적 단점인 색 구속을 다바바 점프로 깨뜨린 기물.',
    rules: { slides: slidesFrom(DIAG, 7), leaps: symLeaps(2, 0) }
  },
  {
    id: 'fortress', nameKo: '포트리스 (워록)', nameEn: 'Fortress', category: 'compound', rarity: 'EPIC', cost: 6,
    symbol: 'FT', svgShape: 'rook', emblem: 'shield_mark', accent: '#6366f1',
    betza: 'R+A',
    descKo: '룩 + 알필(대각선 2칸 도약). 직선 지배력에 대각선 장애물 돌파 능력을 더한 요새 기물.',
    rules: { slides: slidesFrom(ORTHO, 7), leaps: symLeaps(2, 2), canCastle: true }
  },
  {
    id: 'dragon_king', nameKo: '용왕 (드래곤 킹)', nameEn: 'Dragon King', category: 'compound', rarity: 'EPIC', cost: 7,
    symbol: 'DK', svgShape: 'dragon', emblem: 'crown', accent: '#ef4444',
    betza: 'R+F',
    descKo: '쇼기의 승진 비차(용왕). 룩의 상하좌우 무한 이동에 대각선 1칸(퍼즈) 근접 기동력을 겸비합니다(7점).',
    rules: { slides: slidesFrom(ORTHO, 7), leaps: symLeaps(1, 1), canCastle: true }
  },
  {
    id: 'dragon_horse', nameKo: '용마 (드래곤 호스)', nameEn: 'Dragon Horse', category: 'compound', rarity: 'RARE', cost: 5,
    symbol: 'DH', svgShape: 'dragon', emblem: 'cross', accent: '#22c55e',
    betza: 'B+W',
    descKo: '쇼기의 승진 각행(용마). 비숍의 대각선 무한 이동에 상하좌우 1칸(와지르)을 더해 색 전환이 가능합니다(5점).',
    rules: { slides: slidesFrom(DIAG, 7), leaps: symLeaps(1, 0) }
  },
  {
    id: 'paladin', nameKo: '팔라딘', nameEn: 'Paladin', category: 'compound', rarity: 'RARE', cost: 4,
    symbol: 'PL', svgShape: 'knight', emblem: 'cross', accent: '#38bdf8',
    betza: 'N+W',
    descKo: '나이트 + 와지르(상하좌우 1칸). 나이트의 약점인 인접 칸 견제력을 보완한 성기사 기물(4점).',
    rules: { leaps: [...symLeaps(2, 1), ...symLeaps(1, 0)] }
  },
  {
    id: 'templar', nameKo: '템플러', nameEn: 'Templar', category: 'compound', rarity: 'RARE', cost: 4,
    symbol: 'TM', svgShape: 'knight', emblem: 'shield_mark', accent: '#fb7185',
    betza: 'N+F',
    descKo: '나이트 + 퍼즈(대각선 1칸). L자 기습과 대각선 1칸 정밀 타격을 겸하는 기사단 기물(4점).',
    rules: { leaps: [...symLeaps(2, 1), ...symLeaps(1, 1)] }
  },
  {
    id: 'caliph', nameKo: '칼리프', nameEn: 'Caliph', category: 'compound', rarity: 'EPIC', cost: 5,
    symbol: 'CL', svgShape: 'bishop', emblem: 'bolt', accent: '#f59e0b',
    betza: 'B+C',
    descKo: '비숍 + 캐멀((3,1) 도약). 완전히 같은 색 칸에서만 극강의 기동성과 기습력을 발휘하는 군주.',
    rules: { slides: slidesFrom(DIAG, 7), leaps: symLeaps(3, 1) }
  },
  {
    id: 'sultan', nameKo: '술탄', nameEn: 'Sultan', category: 'compound', rarity: 'LEGENDARY', cost: 7,
    symbol: 'SL', svgShape: 'rook', emblem: 'flame', accent: '#f97316',
    betza: 'R+C',
    descKo: '룩 + 캐멀((3,1) 도약). 직선 제압력과 원거리 눈목자 도약을 결합한 제국의 통치자(7점).',
    rules: { slides: slidesFrom(ORTHO, 7), leaps: symLeaps(3, 1) }
  },
  {
    id: 'gnu', nameKo: '누 (Gnu)', nameEn: 'Gnu', category: 'compound', rarity: 'EPIC', cost: 5,
    symbol: 'GN', svgShape: 'knight', emblem: 'spiral', accent: '#a855f7',
    betza: 'C+Z',
    descKo: '캐멀(3,1) + 제브라(3,2) 복합 장거리 도약 기물. 중앙에서 보드 구석구석 16방향을 동시 위협합니다.',
    rules: { leaps: [...symLeaps(3, 1), ...symLeaps(3, 2)] }
  },
  {
    id: 'chimera', nameKo: '키메라', nameEn: 'Chimera', category: 'compound', rarity: 'LEGENDARY', cost: 8,
    symbol: 'KM', svgShape: 'dragon', emblem: 'bolt', accent: '#ec4899',
    betza: 'B+N+C',
    descKo: '비숍 + 나이트 + 캐멀의 삼중 합성수! 대각선 슬라이드와 중·장거리 도약으로 도주할 틈을 주지 않습니다(8점).',
    rules: { slides: slidesFrom(DIAG, 7), leaps: [...symLeaps(2, 1), ...symLeaps(3, 1)] }
  },
  {
    id: 'maharaja', nameKo: '마하라자', nameEn: 'Maharaja', category: 'compound', rarity: 'MYTHIC', cost: 14,
    symbol: 'MJ', svgShape: 'queen', emblem: 'flame', accent: '#ef4444',
    betza: 'Q+N+C (궁극 결전 기물)',
    descKo: '퀸 + 나이트 + 캐멀! 39점 예산의 3분의 1 이상을 차지하지만 단독으로 판 전체를 유린하는 신화급 대왕(14점).',
    rules: { slides: slidesFrom(QUEEN_DIRS, 7), leaps: [...symLeaps(2, 1), ...symLeaps(3, 1)] }
  },

  // ======================== 3. 라이더 & 꺾임 기물 (Part 1: 12종) ========================
  {
    id: 'nightrider', nameKo: '나이트라이더', nameEn: 'Nightrider', category: 'rider', rarity: 'EPIC', cost: 5,
    symbol: 'NN', svgShape: 'crown_knight', emblem: 'bolt', accent: '#38bdf8',
    betza: 'NN (나이트 연속 직선)',
    descKo: '나무위키 대표 라이더 기물! 나이트의 (2,1) 행마를 한 방향으로 막힐 때까지 무한히 연속 도약합니다(5점).',
    rules: { slides: slidesFrom([[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]], 7) }
  },
  {
    id: 'camelrider', nameKo: '캐멀라이더', nameEn: 'Camelrider', category: 'rider', rarity: 'RARE', cost: 4,
    symbol: 'CC', svgShape: 'knight', emblem: 'arrow_up', accent: '#fb923c',
    betza: 'CC ((3,1) 연속)',
    descKo: '캐멀(3,1) 도약을 같은 방향으로 막힐 때까지 연속 도약하는 장거리 라이더.',
    rules: { slides: slidesFrom([[3,1],[3,-1],[-3,1],[-3,-1],[1,3],[1,-3],[-1,3],[-1,-3]], 7) }
  },
  {
    id: 'zebrarider', nameKo: '제브라라이더', nameEn: 'Zebrarider', category: 'rider', rarity: 'RARE', cost: 4,
    symbol: 'ZZ', svgShape: 'knight', emblem: 'ring', accent: '#f472b6',
    betza: 'ZZ ((3,2) 연속)',
    descKo: '제브라(3,2) 도약을 같은 방향으로 연속 수행하는 초장거리 라이더.',
    rules: { slides: slidesFrom([[3,2],[3,-2],[-3,2],[-3,-2],[2,3],[2,-3],[-2,3],[-2,-3]], 7) }
  },
  {
    id: 'dabbabarider', nameKo: '다바바라이더', nameEn: 'Dabbabarider', category: 'rider', rarity: 'RARE', cost: 3,
    symbol: 'DD', svgShape: 'rook', emblem: 'bolt', accent: '#22d3ee',
    betza: 'DD (직선 2칸씩 연속)',
    descKo: '상하좌우로 2칸씩 장애물을 넘으며 연속 도약하는 짝수/홀수 직선 라이더.',
    rules: { slides: slidesFrom([[2,0],[-2,0],[0,2],[0,-2]], 7) }
  },
  {
    id: 'alfilrider', nameKo: '알필라이더', nameEn: 'Alfilrider', category: 'rider', rarity: 'RARE', cost: 3,
    symbol: 'AA', svgShape: 'bishop', emblem: 'bolt', accent: '#34d399',
    betza: 'AA (대각 2칸씩 연속)',
    descKo: '대각선 방향으로 2칸씩 장애물을 뛰어넘으며 연속 도약하는 대각 라이더.',
    rules: { slides: slidesFrom([[2,2],[2,-2],[-2,2],[-2,-2]], 7) }
  },
  {
    id: 'short_rook', nameKo: '쇼트 룩', nameEn: 'Short Rook', category: 'rider', rarity: 'COMMON', cost: 3,
    symbol: 'R4', svgShape: 'rook', emblem: 'ring', accent: '#94a3b8',
    betza: 'R4 (상하좌우 4칸)',
    descKo: '상하좌우로 최대 4칸까지 슬라이드하는 경량 공성 탑. 저렴한 점수(3점)로 가성비가 뛰어납니다.',
    rules: { slides: slidesFrom(ORTHO, 4), canCastle: true }
  },
  {
    id: 'valkyrie', nameKo: '발키리 (쇼트 퀸)', nameEn: 'Valkyrie', category: 'rider', rarity: 'EPIC', cost: 6,
    symbol: 'Q3', svgShape: 'wing', emblem: 'crown', accent: '#f59e0b',
    betza: 'Q3 (8방향 최대 3칸)',
    descKo: '전방향 8방향으로 최대 3칸까지 슬라이드하는 근·중거리 여전사(6점).',
    rules: { slides: slidesFrom(QUEEN_DIRS, 3) }
  },
  {
    id: 'gryphon', nameKo: '그리폰', nameEn: 'Gryphon', category: 'rider', rarity: 'LEGENDARY', cost: 8,
    symbol: 'GR', svgShape: 'wing', emblem: 'flame', accent: '#f59e0b',
    betza: 't[FR] (대각 1칸 후 직선 무한)',
    descKo: '나무위키 명품 변형 기물! 대각선으로 1칸 이동한 뒤 바깥쪽 가로/세로 2방향으로 45도 꺾어 무한 슬라이드합니다(8점).',
    rules: {
      bentSlides: [
        { first: [1, 1], then: [[1, 0], [0, 1]], maxDist: 7 },
        { first: [-1, 1], then: [[-1, 0], [0, 1]], maxDist: 7 },
        { first: [1, -1], then: [[1, 0], [0, -1]], maxDist: 7 },
        { first: [-1, -1], then: [[-1, 0], [0, -1]], maxDist: 7 }
      ]
    }
  },
  {
    id: 'aanca', nameKo: '앙카 (이글)', nameEn: 'Aanca', category: 'rider', rarity: 'LEGENDARY', cost: 8,
    symbol: 'AN', svgShape: 'wing', emblem: 'star', accent: '#38bdf8',
    betza: 't[WB] (직선 1칸 후 대각 무한)',
    descKo: '그리폰의 대칭 짝! 상하좌우로 1칸 이동한 뒤 바깥쪽 대각선 2방향으로 45도 꺾어 무한 슬라이드합니다(8점).',
    rules: {
      bentSlides: [
        { first: [1, 0], then: [[1, 1], [1, -1]], maxDist: 7 },
        { first: [-1, 0], then: [[-1, 1], [-1, -1]], maxDist: 7 },
        { first: [0, 1], then: [[1, 1], [-1, 1]], maxDist: 7 },
        { first: [0, -1], then: [[1, -1], [-1, -1]], maxDist: 7 }
      ]
    }
  },
  {
    id: 'unicorn', nameKo: '유니콘', nameEn: 'Unicorn', category: 'rider', rarity: 'EPIC', cost: 7,
    symbol: 'UN', svgShape: 'crown_knight', emblem: 'diamond', accent: '#c084fc',
    betza: 'B+NN',
    descKo: '비숍 + 나이트라이더! 대각선 슬라이드와 나이트 연속 직선 도약을 모두 지닌 환상 기물(7점).',
    rules: {
      slides: [
        ...slidesFrom(DIAG, 7),
        ...slidesFrom([[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]], 7)
      ]
    }
  },
  {
    id: 'rose', nameKo: '로즈', nameEn: 'Rose', category: 'rider', rarity: 'LEGENDARY', cost: 6,
    symbol: 'RS', svgShape: 'orb', emblem: 'spiral', accent: '#f43f5e',
    betza: 'qN (팔각 원형 나이트 궤도)',
    descKo: '나이트 도약을 시계·반시계 45도씩 휘어가며 원형 궤도로 연속 주행하는 환상적인 변형 기물(6점).',
    rules: { rose: true }
  },
  {
    id: 'mao', nameKo: '마오 (장기 마)', nameEn: 'Mao', category: 'rider', rarity: 'COMMON', cost: 2,
    symbol: 'MA', svgShape: 'shogi', emblem: 'arrow_up', accent: '#fb923c',
    betza: 'nN (직선 멱 검사 마)',
    descKo: '장기/샹치의 마(馬)! 나이트와 도착지는 같지만 상하좌우 1칸 길목(멱)이 비어 있어야 이동할 수 있습니다(2점).',
    rules: {
      lameLeaps: [
        { block: [0, 1], to: [1, 2] }, { block: [0, 1], to: [-1, 2] },
        { block: [0, -1], to: [1, -2] }, { block: [0, -1], to: [-1, -2] },
        { block: [1, 0], to: [2, 1] }, { block: [1, 0], to: [2, -1] },
        { block: [-1, 0], to: [-2, 1] }, { block: [-1, 0], to: [-2, -1] }
      ]
    }
  }
];
