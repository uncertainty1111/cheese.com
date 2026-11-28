import { RARITY_META, PICKUP_IDS, getPieceDef } from '../pieces/piecesIndex.js';
import { renderPieceSvg } from '../pieces/pieceSvg.js';
import { store } from '../state/store.js';
import { soundManager } from '../audio/soundManager.js';

const BANNERS = [
  {
    id: 'normal',
    cls: 'normal',
    title: '🎲 스탠다드 기물 소환',
    subtitle: '가성비 좋은 기본 소환 · 11연차 시 희귀(RARE)+ 확정',
    singleCost: 100,
    multiCost: 1000,
    rates: '일반 62% · 희귀 26% · 영웅 9.5% · 전설 2.1% · 신화 0.4%',
    hasPity: false
  },
  {
    id: 'premium',
    cls: 'premium',
    title: '✨ 페어리 프리미엄 소환',
    subtitle: '고등급 확률 대폭 상승 · 30회 천장 전설/신화 100% 확정!',
    singleCost: 250,
    multiCost: 2500,
    rates: '일반 28% · 희귀 36% · 영웅 24% · 전설 9.5% · 신화 2.5%',
    hasPity: true
  },
  {
    id: 'pickup',
    cls: 'pickup',
    title: '👑 신화 & 특수능력 픽업',
    subtitle: '아마존·크라켄·마하라자·이모빌라이저·그리폰·조커 확률 3배!',
    singleCost: 300,
    multiCost: 3000,
    rates: '일반 26% · 희귀 34% · 영웅 25% · 전설 11.5% · 신화 3.5%',
    hasPity: true
  }
];

export class GachaView {
  constructor(rootEl, toastFn) {
    this.rootEl = rootEl;
    this.toast = toastFn;
    this.selectedBanner = 'premium';
    this.lastResults = []; // [{ piece, isNew, pityHit, revealed }]
  }

  doRoll(count, useTicket = false) {
    const res = store.rollGacha(this.selectedBanner, count, useTicket);
    if (!res.ok) {
      this.toast(res.message, 'error');
      return;
    }
    soundManager.play('gachaRoll');
    this.lastResults = res.results.map(r => ({
      ...r,
      revealed: count === 1
    }));

    if (count === 1) {
      this.playRaritySound(this.lastResults[0].piece.rarity);
    }
    this.render();
  }

  playRaritySound(rarity) {
    if (rarity === 'MYTHIC') soundManager.play('gachaMythic');
    else if (rarity === 'LEGENDARY') soundManager.play('gachaLegendary');
    else if (rarity === 'EPIC') soundManager.play('gachaEpic');
    else if (rarity === 'RARE') soundManager.play('gachaRare');
    else soundManager.play('coin');
  }

  revealCard(idx) {
    const item = this.lastResults[idx];
    if (!item || item.revealed) return;
    item.revealed = true;
    this.playRaritySound(item.piece.rarity);
    this.render();
  }

  revealAll() {
    let highest = 'COMMON';
    const order = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
    for (const item of this.lastResults) {
      item.revealed = true;
      if (order.indexOf(item.piece.rarity) > order.indexOf(highest)) {
        highest = item.piece.rarity;
      }
    }
    this.playRaritySound(highest);
    this.render();
  }

  render() {
    const banner = BANNERS.find(b => b.id === this.selectedBanner) || BANNERS[0];
    const pityCount = store.data.pity[banner.id] || 0;
    const unrevealed = this.lastResults.some(r => !r.revealed);

    this.rootEl.innerHTML = `
      <div class="page-header">
        <div class="page-title">✨ 기물 소환 (가챠)</div>
        <div style="display:flex; gap:12px; align-items:center;">
          <span class="badge-muted">총 누적 소환: ${store.data.totalPulls}회</span>
          <span style="font-family:'JetBrains Mono',monospace; font-weight:900; color:var(--gold); font-size:16px;">💰 ${store.data.coins.toLocaleString()} G</span>
          <span style="font-family:'JetBrains Mono',monospace; font-weight:900; color:#c084fc; font-size:15px;">🎟️ 티켓 ${store.data.tickets}장</span>
        </div>
      </div>

      <div class="gacha-banners">
        ${BANNERS.map(b => `
          <div class="gacha-banner-card ${b.cls} ${b.id === this.selectedBanner ? 'active' : ''}" data-banner="${b.id}">
            <div style="font-size:16px; font-weight:900;">${b.title}</div>
            <div class="muted-sm">${b.subtitle}</div>
            <div style="font-size:11px; color:var(--text-secondary); margin-top:4px;">${b.rates}</div>
            <div style="display:flex; justify-content:space-between; margin-top:auto; padding-top:6px; font-weight:800; font-size:12.5px;">
              <span style="color:var(--gold);">1회 ${b.singleCost}G / 11연 ${b.multiCost.toLocaleString()}G</span>
              ${b.hasPity ? `<span style="color:#f59e0b;">천장 ${store.data.pity[b.id] || 0}/30</span>` : ''}
            </div>
          </div>
        `).join('')}
      </div>

      <div class="gacha-stage">
        <div style="text-align:center;">
          <h2 style="font-size:20px; font-weight:900;">${banner.title}</h2>
          <p class="muted-sm" style="margin-top:4px;">${banner.subtitle}</p>
          ${banner.hasPity ? `<div style="margin-top:6px;"><span class="badge-green">전설/신화 확정 천장 카운터: ${pityCount} / 30 (남은 횟수: ${30 - pityCount}회)</span></div>` : ''}
          ${banner.id === 'pickup' ? `<div class="muted-sm" style="margin-top:6px; color:#fbbf24;">픽업 대상: ${Array.from(PICKUP_IDS).map(id => getPieceDef(id)?.nameKo).filter(Boolean).join(' · ')}</div>` : ''}
        </div>

        <div style="display:flex; gap:10px; flex-wrap:wrap; justify-content:center;">
          ${banner.id === 'premium' && store.data.tickets > 0 ? `
            <button class="btn-gold" id="gc-roll-ticket">🎟️ 티켓 1회 무료 소환 (${store.data.tickets}장)</button>
          ` : ''}
          <button class="btn-secondary" id="gc-roll-1">1회 소환 (${banner.singleCost.toLocaleString()} G)</button>
          <button class="btn-chess-green" id="gc-roll-11">✨ 10+1연차 소환 (${banner.multiCost.toLocaleString()} G)</button>
          ${unrevealed ? `<button class="btn-gold" id="gc-reveal-all">⚡ 카드 전체 열기</button>` : ''}
        </div>

        <div class="gacha-cards-grid">
          ${this.lastResults.length === 0 ? `
            <div class="empty-hint" style="padding:36px;">
              위 버튼을 눌러 108종의 페어리 체스 기물을 소환하세요!<br/>
              뽑은 기물은 <strong>[덱 편성]</strong>에서 39점 이내로 자유롭게 조합하거나 <strong>[상점/거래소]</strong>에서 판매할 수 있습니다.
            </div>
          ` : this.lastResults.map((item, i) => {
            const p = item.piece;
            const rm = RARITY_META[p.rarity];
            if (!item.revealed) {
              return `
                <div class="gacha-card face-down r-${p.rarity}" data-reveal="${i}">
                  <div style="font-size:34px;">🃏</div>
                  <div class="rarity-tag" style="color:${rm.color}; background:${rm.bg};">${rm.labelKo} 기운</div>
                  <div class="muted-sm" style="font-size:11px;">클릭하여 확인</div>
                </div>
              `;
            }
            return `
              <div class="gacha-card r-${p.rarity}">
                ${item.isNew ? '<span class="new-ribbon">NEW!</span>' : ''}
                ${item.pityHit ? '<span class="new-ribbon" style="left:auto; right:6px; background:#f59e0b; color:#1b1916;">천장!</span>' : ''}
                <div style="width:62px; height:62px;">${renderPieceSvg(p, 'w', { showBadge: true })}</div>
                <div style="font-weight:900; font-size:13.5px;">${p.nameKo}</div>
                <div style="display:flex; gap:4px; align-items:center;">
                  <span class="rarity-tag" style="color:${rm.color}; background:${rm.bg};">${rm.labelKo}</span>
                  <span class="cost-tag">${p.cost}점</span>
                </div>
                <div class="muted-sm" style="font-size:10.5px;">${p.betza}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    this.rootEl.querySelectorAll('.gacha-banner-card').forEach(el => {
      el.addEventListener('click', () => {
        this.selectedBanner = el.dataset.banner;
        this.render();
      });
    });
    this.rootEl.querySelector('#gc-roll-1')?.addEventListener('click', () => this.doRoll(1, false));
    this.rootEl.querySelector('#gc-roll-11')?.addEventListener('click', () => this.doRoll(11, false));
    this.rootEl.querySelector('#gc-roll-ticket')?.addEventListener('click', () => this.doRoll(1, true));
    this.rootEl.querySelector('#gc-reveal-all')?.addEventListener('click', () => this.revealAll());
    this.rootEl.querySelectorAll('[data-reveal]').forEach(el => {
      el.addEventListener('click', () => this.revealCard(parseInt(el.dataset.reveal, 10)));
    });
  }
}
