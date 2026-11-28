import {
  ALL_PIECES,
  COLLECTIBLE_PIECES,
  RARITY_META,
  PICKUP_IDS,
  STANDARD_DECK_SLOTS,
  STARTER_INVENTORY,
  BASELINE_PROTECTED,
  DECK_SLOT_ORDER,
  getPieceDef
} from '../pieces/piecesIndex.js';

const SAVE_KEY = 'fairy_chess_online_v1';
const AUTH_TOKEN_KEY = 'cheese_com_auth_token_v1';
const LOCAL_VAULT_KEY = 'cheese_com_accounts_vault_v1';

export function generateGuestNickname() {
  return 'user' + String(Math.floor(10000000 + Math.random() * 90000000));
}

function loadVault() {
  try {
    const raw = localStorage.getItem(LOCAL_VAULT_KEY);
    if (!raw) return {};
    const obj = JSON.parse(raw);
    return obj && typeof obj === 'object' ? obj : {};
  } catch {
    return {};
  }
}

function saveVault(vault) {
  try {
    localStorage.setItem(LOCAL_VAULT_KEY, JSON.stringify(vault));
  } catch {}
}

function validateCredentials(username, password) {
  const u = String(username || '').trim();
  const p = String(password || '');
  if (u.length < 2 || u.length > 18) {
    return { ok: false, message: '아이디는 2~18자로 입력해 주세요.' };
  }
  if (!/^[a-zA-Z0-9가-힣_-]+$/.test(u)) {
    return { ok: false, message: '아이디는 한글, 영문, 숫자, _, - 만 사용할 수 있습니다.' };
  }
  if (p.length < 4 || p.length > 64) {
    return { ok: false, message: '비밀번호는 4자 이상 입력해 주세요.' };
  }
  return { ok: true, username: u, password: p };
}

function randomHex(byteLen = 8) {
  if (window.crypto?.getRandomValues) {
    const arr = new Uint8Array(byteLen);
    window.crypto.getRandomValues(arr);
    return Array.from(arr, b => b.toString(16).padStart(2, '0')).join('');
  }
  let out = '';
  for (let i = 0; i < byteLen; i++) {
    out += Math.floor(Math.random() * 256).toString(16).padStart(2, '0');
  }
  return out;
}

async function hashLocalPassword(password, saltHex = null) {
  const salt = saltHex || randomHex(8);
  const input = `${salt}:${password}`;
  try {
    if (window.crypto?.subtle) {
      const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
      const hex = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
      return `${salt}:${hex}`;
    }
  } catch {}
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${salt}:${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

async function verifyLocalPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const salt = stored.split(':')[0];
  const expected = await hashLocalPassword(password, salt);
  return expected === stored;
}

function isBackendMissing(resp) {
  if (!resp) return true;
  if ([404, 405, 501, 502, 503, 504].includes(resp.status)) return true;
  const ct = String(resp.headers.get('content-type') || '').toLowerCase();
  return !ct.includes('application/json');
}

export function getTierInfo(rating) {
  if (rating >= 2300) return { name: '페어리 챌린저', color: '#ef4444', icon: '👑' };
  if (rating >= 2000) return { name: '그랜드마스터', color: '#f59e0b', icon: '🏆' };
  if (rating >= 1800) return { name: '마스터', color: '#a855f7', icon: '💎' };
  if (rating >= 1600) return { name: '다이아몬드', color: '#38bdf8', icon: '💠' };
  if (rating >= 1400) return { name: '플래티넘', color: '#2dd4bf', icon: '🔷' };
  if (rating >= 1200) return { name: '골드', color: '#fbbf24', icon: '🥇' };
  if (rating >= 1000) return { name: '실버', color: '#cbd5e1', icon: '🥈' };
  return { name: '브론즈', color: '#d97706', icon: '🥉' };
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

function generateDailyShopData() {
  const pool = [...COLLECTIBLE_PIECES];
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const picked = shuffle(pool).slice(0, 6);
  const deals = picked.map(p => {
    const discountPct = [25, 30, 35, 40][Math.floor(Math.random() * 4)];
    const salePrice = Math.max(50, Math.round(p.buyPrice * (1 - discountPct / 100) / 10) * 10);
    return { pieceId: p.id, discountPct, salePrice, bought: false };
  });

  const hotSell = shuffle(pool).slice(0, 4).map(p => ({
    pieceId: p.id,
    bonusPct: 85,
    sellPrice: Math.round(p.buyPrice * 0.85 / 5) * 5
  }));

  return { dateKey: todayKey(), deals, hotSell };
}

function makeDefaultState() {
  const uid = 'U_' + Math.random().toString(36).slice(2, 10).toUpperCase();
  const starterFairyDeck = {
    ...STANDARD_DECK_SLOTS,
    a1: 'cannon',
    c1: 'grasshopper',
    b1: 'camel',
    a2: 'berolina_pawn',
    h2: 'berolina_pawn'
  };
  return {
    version: 1,
    auth: {
      loggedIn: false,
      username: null,
      userId: null,
      lastSyncedAt: null
    },
    profile: {
      id: uid,
      nickname: generateGuestNickname(),
      avatar: 'knight',
      ratings: { bullet: 1200, blitz: 1200, rapid: 1200, overall: 1200 },
      stats: { wins: 0, losses: 0, draws: 0, bestRating: 1200, streak: 0 },
      matchHistory: []
    },
    coins: 1500,
    tickets: 3,
    lastDailyClaim: null,
    pity: { normal: 0, premium: 0, pickup: 0 },
    totalPulls: 0,
    inventory: { ...STARTER_INVENTORY },
    discovered: Object.keys(STARTER_INVENTORY),
    activeDeckId: 'deck_1',
    decks: [
      { id: 'deck_1', name: '정통 클래식 39점', budgetCap: 39, slots: { ...STANDARD_DECK_SLOTS } },
      { id: 'deck_2', name: '스타터 변형 덱 (39점)', budgetCap: 39, slots: starterFairyDeck },
      { id: 'deck_3', name: '커스텀 덱 3', budgetCap: 39, slots: { ...STANDARD_DECK_SLOTS } },
      { id: 'deck_4', name: '커스텀 덱 4', budgetCap: 39, slots: { ...STANDARD_DECK_SLOTS } },
      { id: 'deck_5', name: '자유 덱 5', budgetCap: 39, slots: { ...STANDARD_DECK_SLOTS } }
    ],
    dailyShop: generateDailyShopData(),
    settings: {
      boardTheme: 'green',
      showLegalMoves: true,
      premoveEnabled: true,
      autoQueen: false,
      soundEnabled: true,
      showCoordinates: true,
      showPieceBadges: true
    }
  };
}

class GameStore {
  constructor() {
    this.listeners = new Set();
    this.syncTimer = null;
    this.syncing = false;
    this.data = this.load();
  }

  getAuthToken() {
    try { return localStorage.getItem(AUTH_TOKEN_KEY) || ''; } catch { return ''; }
  }

  setAuthToken(token) {
    try {
      if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
      else localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch {}
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return makeDefaultState();
      const parsed = JSON.parse(raw);
      const def = makeDefaultState();
      const merged = {
        ...def,
        ...parsed,
        auth: { ...def.auth, ...(parsed.auth || {}) },
        profile: { ...def.profile, ...(parsed.profile || {}), ratings: { ...def.profile.ratings, ...(parsed.profile?.ratings || {}) }, stats: { ...def.profile.stats, ...(parsed.profile?.stats || {}) } },
        pity: { ...def.pity, ...(parsed.pity || {}) },
        inventory: { ...def.inventory, ...(parsed.inventory || {}), king: 1 },
        settings: { ...def.settings, ...(parsed.settings || {}) }
      };
      if (!this.getAuthToken()) {
        merged.auth = { loggedIn: false, username: null, userId: null, lastSyncedAt: null };
      }
      if (!merged.auth.loggedIn && (!merged.profile.nickname || merged.profile.nickname === '체스 기사' || merged.profile.nickname === '기사')) {
        merged.profile.nickname = generateGuestNickname();
        try { localStorage.setItem(SAVE_KEY, JSON.stringify(merged)); } catch {}
      }
      if (!merged.dailyShop || merged.dailyShop.dateKey !== todayKey()) {
        merged.dailyShop = generateDailyShopData();
      }
      if (!Array.isArray(merged.decks) || merged.decks.length === 0) {
        merged.decks = def.decks;
      }
      if (!Array.isArray(merged.discovered)) {
        merged.discovered = Object.keys(merged.inventory).filter(k => merged.inventory[k] > 0);
      }
      return merged;
    } catch {
      return makeDefaultState();
    }
  }

  save(skipCloud = false) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {}
    for (const fn of this.listeners) fn(this.data);
    if (!skipCloud && this.data.auth?.loggedIn && this.getAuthToken()) {
      this.scheduleCloudSync();
    }
  }

  getCloudPayload() {
    const d = this.data;
    return {
      version: d.version,
      profile: d.profile,
      coins: d.coins,
      tickets: d.tickets,
      lastDailyClaim: d.lastDailyClaim,
      pity: d.pity,
      totalPulls: d.totalPulls,
      inventory: d.inventory,
      discovered: d.discovered,
      activeDeckId: d.activeDeckId,
      decks: d.decks,
      dailyShop: d.dailyShop,
      settings: d.settings
    };
  }

  getSummaryStats() {
    const p = this.data.profile;
    return {
      summaryName: p.nickname,
      summaryRating: Math.max(p.ratings.bullet, p.ratings.blitz, p.ratings.rapid),
      summaryWins: p.stats.wins || 0,
      summaryLosses: p.stats.losses || 0,
      summaryDraws: p.stats.draws || 0
    };
  }

  applyCloudPayload(cloudData, user) {
    const def = makeDefaultState();
    const src = cloudData && typeof cloudData === 'object' ? cloudData : {};
    const merged = {
      ...def,
      ...src,
      profile: {
        ...def.profile,
        ...(src.profile || {}),
        id: user.id,
        nickname: (src.profile?.nickname && !/^user\d{6,}$/.test(src.profile.nickname) && src.profile.nickname !== '체스 기사')
          ? src.profile.nickname
          : user.username,
        ratings: { ...def.profile.ratings, ...(src.profile?.ratings || {}) },
        stats: { ...def.profile.stats, ...(src.profile?.stats || {}) }
      },
      pity: { ...def.pity, ...(src.pity || {}) },
      inventory: { ...def.inventory, ...(src.inventory || {}), king: 1 },
      settings: { ...def.settings, ...(src.settings || {}) },
      auth: {
        loggedIn: true,
        username: user.username,
        userId: user.id,
        lastSyncedAt: Date.now()
      }
    };
    if (!merged.dailyShop || merged.dailyShop.dateKey !== todayKey()) {
      merged.dailyShop = generateDailyShopData();
    }
    if (!Array.isArray(merged.decks) || merged.decks.length === 0) {
      merged.decks = def.decks;
    }
    if (!Array.isArray(merged.discovered)) {
      merged.discovered = Object.keys(merged.inventory).filter(k => merged.inventory[k] > 0);
    }
    this.data = merged;
    this.save(true);
  }

  scheduleCloudSync() {
    clearTimeout(this.syncTimer);
    this.syncTimer = setTimeout(() => {
      this.syncCloudNow();
    }, 700);
  }

  async syncCloudNow() {
    const token = this.getAuthToken();
    if (!token || !this.data.auth?.loggedIn) return { ok: false, message: '로그인 상태가 아닙니다.' };
    if (this.syncing) return { ok: true };
    this.syncing = true;
    try {
      const payload = this.getCloudPayload();
      if (token.startsWith('LOCAL:')) {
        const lower = token.slice(6);
        const vault = loadVault();
        if (vault[lower]) {
          vault[lower].gameState = payload;
          vault[lower].updatedAt = Date.now();
          saveVault(vault);
        }
        this.data.auth.lastSyncedAt = Date.now();
        this.save(true);
        return { ok: true, localVault: true };
      }

      let resp = null;
      try {
        resp = await fetch('/api/cloud/save', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify({
            ...this.getSummaryStats(),
            gameState: payload
          })
        });
      } catch {}

      if (isBackendMissing(resp)) {
        const lower = String(this.data.auth.username || '').trim().toLowerCase();
        if (lower) {
          const vault = loadVault();
          if (vault[lower]) {
            vault[lower].gameState = payload;
            vault[lower].updatedAt = Date.now();
            saveVault(vault);
          }
        }
        this.data.auth.lastSyncedAt = Date.now();
        this.save(true);
        return { ok: true, localVault: true };
      }

      const json = await resp.json().catch(() => ({}));
      if (resp.status === 401) {
        this.setAuthToken('');
        this.data.auth = { loggedIn: false, username: null, userId: null, lastSyncedAt: null };
        this.save(true);
        return { ok: false, message: '로그인 세션이 만료되었습니다.' };
      }
      if (!resp.ok || !json.ok) {
        return { ok: false, message: json.message || '클라우드 저장에 실패했습니다.' };
      }
      this.data.auth.lastSyncedAt = Date.now();
      this.save(true);
      return { ok: true };
    } finally {
      this.syncing = false;
    }
  }

  async signupAccount(username, password) {
    const check = validateCredentials(username, password);
    if (!check.ok) return check;

    const cleanName = check.username;
    const lower = cleanName.toLowerCase();
    const payload = this.getCloudPayload();
    payload.profile = { ...payload.profile, nickname: cleanName };
    const stats = this.getSummaryStats();
    stats.summaryName = cleanName;

    let resp = null;
    try {
      resp = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: cleanName,
          password: check.password,
          ...stats,
          initialState: payload
        })
      });
    } catch {}

    if (!isBackendMissing(resp)) {
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || !json.ok) {
        return { ok: false, message: json.message || '회원가입에 실패했습니다.' };
      }
      this.setAuthToken(json.token);
      this.applyCloudPayload(json.gameState, json.user);
      return { ok: true, user: json.user };
    }

    // Static Netlify Drop / Offline Browser Account Vault Fallback
    const vault = loadVault();
    if (vault[lower]) {
      return { ok: false, message: '이미 사용 중인 아이디입니다.' };
    }
    const id = 'U_' + randomHex(6).toUpperCase();
    payload.profile.id = id;
    const passwordHash = await hashLocalPassword(check.password);
    vault[lower] = {
      id,
      username: cleanName,
      passwordHash,
      gameState: payload,
      updatedAt: Date.now()
    };
    saveVault(vault);
    this.setAuthToken('LOCAL:' + lower);
    this.applyCloudPayload(payload, { id, username: cleanName });
    return { ok: true, user: { id, username: cleanName }, localVault: true };
  }

  async loginAccount(username, password) {
    const cleanName = String(username || '').trim();
    const pw = String(password || '');
    if (!cleanName || !pw) {
      return { ok: false, message: '아이디와 비밀번호를 입력해 주세요.' };
    }
    const lower = cleanName.toLowerCase();

    let resp = null;
    try {
      resp = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: cleanName, password: pw })
      });
    } catch {}

    if (!isBackendMissing(resp)) {
      const json = await resp.json().catch(() => ({}));
      if (resp.ok && json.ok) {
        this.setAuthToken(json.token);
        this.applyCloudPayload(json.gameState, json.user);
        return { ok: true, user: json.user };
      }
      // If server returned 401, check if the account only exists in the pre-CD browser vault
      if (resp.status === 401) {
        const vault = loadVault();
        const rec = vault[lower];
        if (rec && await verifyLocalPassword(pw, rec.passwordHash)) {
          this.setAuthToken('LOCAL:' + lower);
          this.applyCloudPayload(rec.gameState, { id: rec.id, username: rec.username });
          return { ok: true, user: { id: rec.id, username: rec.username }, localVault: true };
        }
      }
      return { ok: false, message: json.message || '로그인에 실패했습니다.' };
    }

    // Static Netlify Drop / Offline Browser Account Vault Fallback
    const vault = loadVault();
    const rec = vault[lower];
    if (!rec || !(await verifyLocalPassword(pw, rec.passwordHash))) {
      return { ok: false, message: '아이디 또는 비밀번호가 일치하지 않습니다.' };
    }
    this.setAuthToken('LOCAL:' + lower);
    this.applyCloudPayload(rec.gameState, { id: rec.id, username: rec.username });
    return { ok: true, user: { id: rec.id, username: rec.username }, localVault: true };
  }

  async logoutAccount() {
    const token = this.getAuthToken();
    clearTimeout(this.syncTimer);
    if (token && !token.startsWith('LOCAL:')) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` }
        });
      } catch {}
    }
    this.setAuthToken('');
    this.data = makeDefaultState();
    this.save(true);
    return { ok: true, guestName: this.data.profile.nickname };
  }

  async restoreSessionFromServer() {
    const token = this.getAuthToken();
    if (!token) return { ok: false, loggedIn: false };

    if (token.startsWith('LOCAL:')) {
      const rec = loadVault()[token.slice(6)];
      if (rec) {
        this.applyCloudPayload(rec.gameState, { id: rec.id, username: rec.username });
        return { ok: true, loggedIn: true, user: { id: rec.id, username: rec.username }, localVault: true };
      }
      this.setAuthToken('');
      this.data.auth = { loggedIn: false, username: null, userId: null, lastSyncedAt: null };
      if (!this.data.profile.nickname || this.data.profile.nickname === '체스 기사') {
        this.data.profile.nickname = generateGuestNickname();
      }
      this.save(true);
      return { ok: false, loggedIn: false };
    }

    try {
      const resp = await fetch('/api/cloud/me', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (isBackendMissing(resp)) {
        return { ok: false, loggedIn: !!this.data.auth?.loggedIn };
      }
      if (resp.status === 401) {
        this.setAuthToken('');
        this.data.auth = { loggedIn: false, username: null, userId: null, lastSyncedAt: null };
        if (!this.data.profile.nickname || this.data.profile.nickname === '체스 기사') {
          this.data.profile.nickname = generateGuestNickname();
        }
        this.save(true);
        return { ok: false, loggedIn: false };
      }
      const json = await resp.json().catch(() => ({}));
      if (resp.ok && json.ok && json.user) {
        this.applyCloudPayload(json.gameState, json.user);
        return { ok: true, loggedIn: true, user: json.user };
      }
      return { ok: false, loggedIn: false };
    } catch {
      return { ok: false, loggedIn: !!this.data.auth?.loggedIn };
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  getActiveDeck() {
    return this.data.decks.find(d => d.id === this.data.activeDeckId) || this.data.decks[0];
  }

  setActiveDeck(deckId) {
    if (this.data.decks.some(d => d.id === deckId)) {
      this.data.activeDeckId = deckId;
      this.save();
    }
  }

  updateDeck(deckId, name, slots) {
    const d = this.data.decks.find(x => x.id === deckId);
    if (!d) return;
    if (name !== undefined) d.name = name;
    if (slots !== undefined) d.slots = { ...slots, e1: 'king' };
    this.save();
  }

  updateSettings(patch) {
    this.data.settings = { ...this.data.settings, ...patch };
    this.save();
  }

  updateProfile(nickname, avatar) {
    if (nickname && nickname.trim()) this.data.profile.nickname = nickname.trim().slice(0, 18);
    if (avatar) this.data.profile.avatar = avatar;
    this.save();
    this.syncLeaderboardToServer();
  }

  canClaimDaily() {
    return this.data.lastDailyClaim !== todayKey();
  }

  claimDailyBonus() {
    if (!this.canClaimDaily()) return { ok: false, message: '오늘의 출석 보상을 이미 받았습니다.' };
    this.data.lastDailyClaim = todayKey();
    this.data.coins += 300;
    this.data.tickets += 1;
    this.save();
    return { ok: true, coins: 300, tickets: 1 };
  }

  addPiece(pieceId, qty = 1) {
    if (!getPieceDef(pieceId)) return false;
    const isNew = !this.data.discovered.includes(pieceId);
    this.data.inventory[pieceId] = (this.data.inventory[pieceId] || 0) + qty;
    if (isNew) this.data.discovered.push(pieceId);
    return isNew;
  }

  buyPiece(pieceId, priceOverride = null, dealIndex = -1) {
    const def = getPieceDef(pieceId);
    if (!def || pieceId === 'king') return { ok: false, message: '구매할 수 없는 기물입니다.' };
    const price = priceOverride !== null ? priceOverride : def.buyPrice;
    if (this.data.coins < price) return { ok: false, message: '코인이 부족합니다.' };
    this.data.coins -= price;
    const isNew = this.addPiece(pieceId, 1);
    if (dealIndex >= 0 && this.data.dailyShop.deals[dealIndex]) {
      this.data.dailyShop.deals[dealIndex].bought = true;
    }
    this.save();
    return { ok: true, piece: def, price, isNew };
  }

  getHotSellPrice(pieceId) {
    const hot = this.data.dailyShop?.hotSell?.find(h => h.pieceId === pieceId);
    if (hot) return { price: hot.sellPrice, isHot: true };
    const def = getPieceDef(pieceId);
    return { price: def ? def.sellPrice : 0, isHot: false };
  }

  getProtectedCount(pieceId) {
    let maxUsed = BASELINE_PROTECTED[pieceId] || 0;
    for (const deck of this.data.decks) {
      let countInDeck = 0;
      for (const sq of DECK_SLOT_ORDER) {
        if (deck.slots[sq] === pieceId) countInDeck++;
      }
      if (countInDeck > maxUsed) maxUsed = countInDeck;
    }
    return maxUsed;
  }

  sellPiece(pieceId, qty = 1) {
    if (pieceId === 'king') return { ok: false, message: '킹은 판매할 수 없습니다.' };
    const owned = this.data.inventory[pieceId] || 0;
    const baseMin = BASELINE_PROTECTED[pieceId] || 0;
    if (owned - qty < baseMin) {
      return { ok: false, message: `기본 체스 세트 유지 수량(${baseMin}개) 미만으로는 판매할 수 없습니다.` };
    }
    const { price, isHot } = this.getHotSellPrice(pieceId);
    const totalGain = price * qty;
    this.data.inventory[pieceId] = owned - qty;
    if (this.data.inventory[pieceId] <= 0) delete this.data.inventory[pieceId];
    this.data.coins += totalGain;

    // Trim any deck referencing more than now owned
    for (const deck of this.data.decks) {
      let seen = 0;
      const maxNow = this.data.inventory[pieceId] || 0;
      for (const sq of DECK_SLOT_ORDER) {
        if (deck.slots[sq] === pieceId) {
          seen++;
          if (seen > maxNow) deck.slots[sq] = null;
        }
      }
    }

    this.save();
    return { ok: true, totalGain, isHot };
  }

  bulkSellDuplicates() {
    let soldCount = 0;
    let totalCoins = 0;
    for (const p of COLLECTIBLE_PIECES) {
      const owned = this.data.inventory[p.id] || 0;
      if (owned <= 1) continue;
      const keep = Math.max(1, this.getProtectedCount(p.id));
      const excess = owned - keep;
      if (excess > 0) {
        const { price } = this.getHotSellPrice(p.id);
        this.data.inventory[p.id] = keep;
        soldCount += excess;
        totalCoins += price * excess;
      }
    }
    if (soldCount === 0) return { ok: false, message: '판매할 여분 중복 기물이 없습니다. (덱 배치 기물 및 기본 세트 보호됨)' };
    this.data.coins += totalCoins;
    this.save();
    return { ok: true, soldCount, totalCoins };
  }

  refreshDailyShop() {
    if (this.data.coins < 50) return { ok: false, message: '새로고침에 필요한 50 코인이 부족합니다.' };
    this.data.coins -= 50;
    this.data.dailyShop = generateDailyShopData();
    this.save();
    return { ok: true };
  }

  rollGacha(banner = 'normal', count = 1, useTicket = false) {
    const costs = {
      normal: { single: 100, multi: 1000 },
      premium: { single: 250, multi: 2500 },
      pickup: { single: 300, multi: 3000 }
    };
    const cfg = costs[banner] || costs.normal;
    const isMulti = count > 1;
    const actualCount = isMulti ? 11 : 1;

    if (useTicket && !isMulti && banner === 'premium') {
      if (this.data.tickets < 1) return { ok: false, message: '프리미엄 소환 티켓이 부족합니다.' };
      this.data.tickets -= 1;
    } else {
      const price = isMulti ? cfg.multi : cfg.single;
      if (this.data.coins < price) return { ok: false, message: `코인이 부족합니다 (필요: ${price.toLocaleString()} G).` };
      this.data.coins -= price;
    }

    const weightKey = banner === 'normal' ? 'weightNormal' : (banner === 'premium' ? 'weightPremium' : 'weightPickup');
    const rarities = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];

    const pickRarity = (minRarityIdx = 0, forceHigh = false) => {
      if (forceHigh) {
        return Math.random() < 0.25 ? 'MYTHIC' : 'LEGENDARY';
      }
      const allowed = rarities.slice(minRarityIdx);
      const totalW = allowed.reduce((s, r) => s + RARITY_META[r][weightKey], 0);
      let roll = Math.random() * totalW;
      for (const r of allowed) {
        roll -= RARITY_META[r][weightKey];
        if (roll <= 0) return r;
      }
      return allowed[allowed.length - 1];
    };

    const pickPieceOfRarity = (rarity) => {
      const candidates = COLLECTIBLE_PIECES.filter(p => p.rarity === rarity);
      if (!candidates.length) return COLLECTIBLE_PIECES[0];
      if (banner === 'pickup') {
        const weighted = [];
        for (const c of candidates) {
          weighted.push(c);
          if (PICKUP_IDS.has(c.id)) weighted.push(c, c); // 3x weight on pickup banner
        }
        return weighted[Math.floor(Math.random() * weighted.length)];
      }
      return candidates[Math.floor(Math.random() * candidates.length)];
    };

    const results = [];
    for (let i = 0; i < actualCount; i++) {
      this.data.totalPulls += 1;
      let pityHit = false;

      if (banner === 'premium' || banner === 'pickup') {
        this.data.pity[banner] = (this.data.pity[banner] || 0) + 1;
        if (this.data.pity[banner] >= 30) {
          pityHit = true;
          this.data.pity[banner] = 0;
        }
      }

      const isLastOfMulti = isMulti && i === actualCount - 1;
      const minIdx = isLastOfMulti ? (banner === 'normal' ? 1 : 2) : 0;
      const rarity = pickRarity(minIdx, pityHit);

      if ((banner === 'premium' || banner === 'pickup') && (rarity === 'LEGENDARY' || rarity === 'MYTHIC')) {
        this.data.pity[banner] = 0;
      }

      const piece = pickPieceOfRarity(rarity);
      const isNew = this.addPiece(piece.id, 1);
      results.push({ piece, isNew, pityHit });
    }

    this.save();
    return { ok: true, results, pityNow: this.data.pity[banner] || 0 };
  }

  recordMatchResult({ mode, opponentName, opponentRating, result, timeCategory = 'blitz', isRated = true, rewardCoins = 0, movesCount = 0, forcedNewRating = null, forcedDelta = null }) {
    const prof = this.data.profile;
    const cat = ['bullet', 'blitz', 'rapid'].includes(timeCategory) ? timeCategory : 'blitz';
    const oldRating = prof.ratings[cat] || 1200;
    let delta = 0;
    let newRating = oldRating;

    if (forcedNewRating !== null && forcedDelta !== null) {
      newRating = forcedNewRating;
      delta = forcedDelta;
    } else if (isRated) {
      const expected = 1 / (1 + Math.pow(10, ((opponentRating || 1200) - oldRating) / 400));
      const score = result === 'win' ? 1 : (result === 'draw' ? 0.5 : 0);
      delta = Math.round(32 * (score - expected));
      newRating = Math.max(100, oldRating + delta);
    }

    prof.ratings[cat] = newRating;
    prof.ratings.overall = Math.round((prof.ratings.bullet + prof.ratings.blitz + prof.ratings.rapid) / 3);
    if (newRating > prof.stats.bestRating) prof.stats.bestRating = newRating;

    if (result === 'win') {
      prof.stats.wins += 1;
      prof.stats.streak = Math.max(1, prof.stats.streak + 1);
    } else if (result === 'loss') {
      prof.stats.losses += 1;
      prof.stats.streak = 0;
    } else {
      prof.stats.draws += 1;
    }

    if (rewardCoins > 0) this.data.coins += rewardCoins;

    prof.matchHistory.unshift({
      ts: Date.now(),
      mode,
      opponentName,
      opponentRating: opponentRating || 1200,
      result,
      timeCategory: cat,
      delta,
      newRating,
      rewardCoins,
      movesCount
    });
    if (prof.matchHistory.length > 30) prof.matchHistory.length = 30;

    this.save();
    this.syncLeaderboardToServer();
    return { oldRating, newRating, delta, rewardCoins };
  }

  exportDeckCode(slots) {
    const compact = DECK_SLOT_ORDER.map(sq => slots[sq] || '').join(',');
    return btoa(unescape(encodeURIComponent(compact)));
  }

  importDeckCode(code) {
    try {
      const decoded = decodeURIComponent(escape(atob(code.trim())));
      const parts = decoded.split(',');
      if (parts.length !== DECK_SLOT_ORDER.length) return null;
      const slots = {};
      for (let i = 0; i < DECK_SLOT_ORDER.length; i++) {
        const sq = DECK_SLOT_ORDER[i];
        const pid = parts[i].trim() || null;
        if (pid && !getPieceDef(pid)) return null;
        slots[sq] = pid;
      }
      slots.e1 = 'king';
      return slots;
    } catch {
      return null;
    }
  }

  async syncLeaderboardToServer() {
    try {
      const p = this.data.profile;
      const topRating = Math.max(p.ratings.bullet, p.ratings.blitz, p.ratings.rapid);
      await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: p.id,
          name: p.nickname,
          rating: topRating,
          wins: p.stats.wins,
          losses: p.stats.losses,
          draws: p.stats.draws
        })
      });
    } catch {}
  }
}

export const store = new GameStore();
