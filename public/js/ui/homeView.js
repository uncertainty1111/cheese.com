import { ALL_PIECES, getPieceDef, calcDeckCost } from '../pieces/piecesIndex.js';
import { renderPieceSvg, RANK_TIERS, getRankBorderTheme } from '../pieces/pieceSvg.js';
import { store } from '../state/store.js';
import { AI_BOTS } from '../ai/aiProfiles.js';

const PREVIEW_PIECE_IDS = ['queen', 'amazon', 'knight', 'gryphon', 'kraken', 'king'];

export class HomeView {
  constructor(rootEl, actions = {}) {
    this.rootEl = rootEl;
    this.actions = actions; // { navigate }
    this.previewPieceId = 'amazon';
    this.previewColor = 'w';
    this.topLeaderboard = [];
  }

  async loadTopRankings() {
    let entries = [];
    try {
      const resp = await fetch('/api/leaderboard');
      if (resp.ok) entries = await resp.json();
    } catch {}
    if (entries.length === 0) {
      entries = AI_BOTS.map(b => ({
        id: b.id, name: `${b.name} [AI]`, rating: b.rating, wins: 50, losses: 10, draws: 5, isBot: true
      }));
    }
    const prof = store.data.profile;
    const myTop = Math.max(prof.ratings.bullet, prof.ratings.blitz, prof.ratings.rapid);
    if (!entries.some(e => e.id === prof.id)) {
      entries.push({
        id: prof.id,
        name: prof.nickname,
        rating: myTop,
        wins: prof.stats.wins,
        losses: prof.stats.losses,
        draws: prof.stats.draws,
        isBot: false
      });
    }
    entries.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    this.topLeaderboard = entries.slice(0, 6);
  }

  async render() {
    await this.loadTopRankings();

    const d = store.data;
    const prof = d.profile;
    const myRating = Math.max(prof.ratings.bullet, prof.ratings.blitz, prof.ratings.rapid);
    const myTier = getRankBorderTheme(myRating);
    const activeDeck = store.getActiveDeck();
    const deckCost = calcDeckCost(activeDeck.slots);
    const previewDef = getPieceDef(this.previewPieceId) || getPieceDef('queen');
    const heroPieceDef = getPieceDef(activeDeck.slots.d1) || getPieceDef('queen');

    this.rootEl.innerHTML = `
      <!-- Hero Banner -->
      <section class="home-hero">
        <div class="hero-left">
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <span class="badge-green">cheese.com · 108종 확장 변형 체스</span>
            <span class="badge-muted">🌐 P2P 실시간 대전 · PC & 모바일 지원</span>
          </div>
          <h1 class="hero-title">
            정통 39점 체스 위에 펼쳐지는<br/>
            <span class="hero-highlight">108종 페어리 군단 전략 대전</span>
          </h1>
          <p class="hero-sub">
            아마존·그리폰·이모빌라이저·캐논·조커·크라켄까지 108종의 기물을 가챠와 거래소로 수집하고,
            정통 체스 총점 <strong>39점</strong> 내에서 나만의 덱을 편성해 AI 및 친구·전 세계 플레이어와 대결하세요!
            랭킹이 오를수록 말 외곽선 자체가 <strong>고티어 그라데이션</strong>으로 진화합니다.
          </p>
          <div class="hero-cta-row">
            <button class="btn-chess-green btn-hero" id="home-btn-play">⚔️ AI 대국 시작</button>
            <button class="btn-gold btn-hero" id="home-btn-online">🌐 온라인 멀티플레이</button>
            <button class="btn-secondary btn-hero" id="home-btn-deck">🧩 39점 덱 편성</button>
            <button class="btn-secondary btn-hero" id="home-btn-gacha">✨ 기물 뽑기 (${d.tickets}장)</button>
          </div>
        </div>

        <!-- Live Rank Spotlight Card -->
        <div class="hero-spotlight">
          <div class="spotlight-top">
            <span class="muted-sm">내 현재 말 테두리</span>
            <span class="tier-pill" style="border-color:${myTier.badgeColor}; color:${myTier.badgeColor};">
              ${myTier.icon} ${myTier.nameKo} (${myRating})
            </span>
          </div>
          <div class="spotlight-piece-stage">
            <div class="spotlight-svg">${renderPieceSvg(heroPieceDef, 'w', { showBadge: true, ownerRating: myRating })}</div>
            <div class="spotlight-svg">${renderPieceSvg(heroPieceDef, 'b', { showBadge: true, ownerRating: myRating })}</div>
          </div>
          <div style="text-align:center;">
            <div style="font-weight:900; font-size:15px;">
              ${prof.nickname}
              ${d.auth?.loggedIn
                ? '<span class="acc-badge cloud-pill" style="margin-left:5px;">☁️ 저장됨</span>'
                : '<span class="acc-badge guest-pill" style="margin-left:5px;">게스트</span>'}
            </div>
            <div class="muted-sm">${myTier.borderDesc}</div>
            ${d.auth?.loggedIn ? '' : '<button class="btn-auth-open" id="home-btn-auth" style="margin-top:8px;">🧀 치즈닷컴 로그인하고 저장하기</button>'}
          </div>
          <div class="spotlight-stats">
            <div><span class="muted-sm">출전 덱</span><strong>${deckCost}/39점</strong></div>
            <div><span class="muted-sm">도감</span><strong>${d.discovered.length}/${ALL_PIECES.length}</strong></div>
            <div><span class="muted-sm">코인</span><strong style="color:var(--gold);">${d.coins.toLocaleString()}G</strong></div>
          </div>
        </div>
      </section>

      <!-- 8-Tier Rank Piece Border & High-Tier Gradient Showcase -->
      <section class="home-section">
        <div class="section-head">
          <div>
            <h2 class="section-title">🎖️ 랭킹 티어별 말 테두리 & 고티어 그라데이션</h2>
            <p class="muted-sm">둥근 배경 없이 <strong>체스 말 외곽선 자체</strong>에 랭킹 색상이 입혀지며, <strong>플래티넘(1400+) 이상 고티어부터 다중 그라데이션</strong>이 적용됩니다!</p>
          </div>
          <div class="showcase-controls">
            <select id="home-preview-piece" class="input-select" style="width:140px;">
              ${PREVIEW_PIECE_IDS.map(pid => {
                const pd = getPieceDef(pid);
                return `<option value="${pid}" ${pid === this.previewPieceId ? 'selected' : ''}>${pd.nameKo} (${pd.cost}점)</option>`;
              }).join('')}
            </select>
            <button class="btn-secondary-sm" id="home-toggle-color">${this.previewColor === 'w' ? '⚪ 백 기물' : '⚫ 흑 기물'}</button>
          </div>
        </div>

        <div class="tier-showcase-grid">
          ${RANK_TIERS.map(t => {
            const isMine = t.id === myTier.id;
            return `
              <div class="tier-showcase-card ${isMine ? 'is-current-tier' : ''} ${t.isGradient ? 'is-grad-tier' : ''}">
                ${isMine ? '<span class="tier-mine-badge">현재 내 티어</span>' : ''}
                ${t.isGradient ? '<span class="tier-grad-badge">GRADIENT</span>' : '<span class="tier-solid-badge">SOLID</span>'}
                <div class="tier-piece-box">
                  ${renderPieceSvg(previewDef, this.previewColor, { showBadge: true, ownerRating: t.sampleRating })}
                </div>
                <div class="tier-card-name" style="color:${t.badgeColor};">${t.icon} ${t.nameKo}</div>
                <div class="tier-card-elo">${t.minRating === 0 ? '~999' : `${t.minRating}+`} Elo</div>
                <div class="tier-card-desc">${t.borderDesc}</div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Bottom Split: Live Top Rankings + Feature Portal Grid -->
      <section class="home-bottom-grid">
        <div class="home-card">
          <div class="section-head" style="margin-bottom:10px;">
            <h3 style="font-size:16px; font-weight:900;">🏆 TOP 랭킹</h3>
            <button class="btn-secondary-sm" id="home-btn-lb">전체 보기</button>
          </div>
          <div class="home-rank-list">
            ${this.topLeaderboard.map((row, idx) => {
              const rTier = getRankBorderTheme(row.rating);
              const emblemDef = getPieceDef(row.isBot ? 'king' : 'knight');
              return `
                <div class="home-rank-row ${row.id === prof.id ? 'me-row' : ''}">
                  <span class="rank-num">#${idx + 1}</span>
                  <div style="width:32px; height:32px; flex-shrink:0;">
                    ${renderPieceSvg(emblemDef, 'w', { showBadge: false, ownerRating: row.rating })}
                  </div>
                  <div style="flex:1; min-width:0;">
                    <div style="font-weight:800; font-size:13.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                      ${row.name} ${row.id === prof.id ? '<span class="badge-green">나</span>' : ''}
                    </div>
                    <div class="muted-sm" style="font-size:11px; color:${rTier.badgeColor};">${rTier.icon} ${rTier.nameKo}</div>
                  </div>
                  <strong style="font-family:'JetBrains Mono',monospace; color:var(--gold);">${row.rating}</strong>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="home-features-grid">
          <div class="feature-portal-card" data-home-nav="deck">
            <div class="fp-ico">🧩</div>
            <h4>39점 드래그 덱 편성</h4>
            <p class="muted-sm">오른쪽 기물을 왼쪽 체스판 칸으로 드래그해 손쉽게 군단을 편성하세요.</p>
          </div>
          <div class="feature-portal-card" data-home-nav="encyclopedia">
            <div class="fp-ico">📖</div>
            <h4>108종 페어리 도감</h4>
            <p class="muted-sm">아마존, 그리폰, 이모빌라이저 등 모든 기물의 행마도와 특수 능력을 확인하세요.</p>
          </div>
          <div class="feature-portal-card" data-home-nav="gacha">
            <div class="fp-ico">✨</div>
            <h4>기물 소환 & 30회 천장</h4>
            <p class="muted-sm">프리미엄·신화 픽업 소환으로 전설·신화 기물을 획득하세요.</p>
          </div>
          <div class="feature-portal-card" data-home-nav="market">
            <div class="fp-ico">🏪</div>
            <h4>할인 상점 & 고가 매입</h4>
            <p class="muted-sm">매일 최대 40% 할인 특가 구매 및 여분 중복 기물 시세 판매를 지원합니다.</p>
          </div>
        </div>
      </section>

      <footer class="home-footer">
        <div><strong>cheese.com</strong> — 108종 확장 변형 체스 공식 홈페이지</div>
        <div class="muted-sm">글로벌 P2P 온라인 멀티플레이 · 로컬 LAN 대전 · Web Worker AI 엔진</div>
      </footer>
    `;

    this.bindEvents();
  }

  bindEvents() {
    this.rootEl.querySelector('#home-btn-play')?.addEventListener('click', () => this.actions.navigate('play', 'ai'));
    this.rootEl.querySelector('#home-btn-online')?.addEventListener('click', () => this.actions.navigate('play', 'online'));
    this.rootEl.querySelector('#home-btn-deck')?.addEventListener('click', () => this.actions.navigate('deck'));
    this.rootEl.querySelector('#home-btn-gacha')?.addEventListener('click', () => this.actions.navigate('gacha'));
    this.rootEl.querySelector('#home-btn-lb')?.addEventListener('click', () => this.actions.navigate('leaderboard'));
    this.rootEl.querySelector('#home-btn-auth')?.addEventListener('click', () => this.actions.openAuth?.());

    this.rootEl.querySelectorAll('[data-home-nav]').forEach(card => {
      card.addEventListener('click', () => this.actions.navigate(card.dataset.homeNav));
    });

    this.rootEl.querySelector('#home-preview-piece')?.addEventListener('change', (e) => {
      this.previewPieceId = e.target.value;
      this.render();
    });
    this.rootEl.querySelector('#home-toggle-color')?.addEventListener('click', () => {
      this.previewColor = this.previewColor === 'w' ? 'b' : 'w';
      this.render();
    });
  }
}
