import {
  COLLECTIBLE_PIECES,
  CATEGORY_META,
  RARITY_META,
  getPieceDef
} from '../pieces/piecesIndex.js';
import { renderPieceSvg } from '../pieces/pieceSvg.js';
import { store } from '../state/store.js';
import { soundManager } from '../audio/soundManager.js';

export class MarketView {
  constructor(rootEl, toastFn) {
    this.rootEl = rootEl;
    this.toast = toastFn;
    this.activeTab = 'deals'; // 'deals' | 'buy' | 'sell'
    this.filterCat = 'all';
    this.filterRarity = 'all';
    this.searchText = '';
  }

  render() {
    const daily = store.data.dailyShop;

    this.rootEl.innerHTML = `
      <div class="page-header">
        <div class="page-title">🏪 기물 상점 & 거래소</div>
        <div style="display:flex; gap:10px; align-items:center;">
          <span style="font-family:'JetBrains Mono',monospace; font-weight:900; color:var(--gold); font-size:17px;">💰 ${store.data.coins.toLocaleString()} G</span>
        </div>
      </div>

      <div class="market-tabs">
        <button class="deck-tab-btn ${this.activeTab === 'deals' ? 'active' : ''}" data-mtab="deals">🔥 오늘의 할인 특가</button>
        <button class="deck-tab-btn ${this.activeTab === 'buy' ? 'active' : ''}" data-mtab="buy">🛒 전체 기물 구매 (107종)</button>
        <button class="deck-tab-btn ${this.activeTab === 'sell' ? 'active' : ''}" data-mtab="sell">💸 내 기물 판매 / 시세 매각</button>
      </div>

      <div id="market-body">
        ${this.activeTab === 'deals' ? this.renderDeals(daily) : (this.activeTab === 'buy' ? this.renderBuyShop() : this.renderSellShop(daily))}
      </div>
    `;

    this.bindEvents();
  }

  renderDeals(daily) {
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <div class="muted-sm">매일 최대 40% 할인된 특가 기물 6종이 갱신됩니다!</div>
        <button class="btn-secondary-sm" id="mk-refresh-deals">🔄 특가 새로고침 (50 G)</button>
      </div>
      <div class="deal-grid">
        ${daily.deals.map((deal, idx) => {
          const p = getPieceDef(deal.pieceId);
          if (!p) return '';
          const rm = RARITY_META[p.rarity];
          const owned = store.data.inventory[p.id] || 0;
          return `
            <div class="market-card">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span class="discount-badge">-${deal.discountPct}% 특가</span>
                <span class="rarity-tag" style="color:${rm.color}; background:${rm.bg};">${rm.labelKo}</span>
              </div>
              <div style="display:flex; align-items:center; gap:10px;">
                <div style="width:52px;height:52px;">${renderPieceSvg(p, 'w', { showBadge: true })}</div>
                <div>
                  <div style="font-weight:900; font-size:14.5px;">${p.nameKo}</div>
                  <div style="display:flex; gap:5px; margin-top:3px;">
                    <span class="cost-tag">${p.cost}점</span>
                    <span class="muted-sm">보유 ${owned}개</span>
                  </div>
                </div>
              </div>
              <div class="muted-sm" style="font-size:11.5px; min-height:34px;">${p.betza} — ${p.descKo.slice(0, 48)}...</div>
              <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto;">
                <div>
                  <span style="text-decoration:line-through; color:var(--text-muted); font-size:11px;">${p.buyPrice.toLocaleString()}G</span>
                  <div style="color:var(--gold); font-weight:900; font-family:'JetBrains Mono',monospace;">${deal.salePrice.toLocaleString()} G</div>
                </div>
                <button class="btn-chess-green" style="padding:7px 14px; font-size:13px;" data-buydeal="${idx}" ${deal.bought ? 'disabled' : ''}>
                  ${deal.bought ? '구매 완료' : '특가 구매'}
                </button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  renderBuyShop() {
    const list = COLLECTIBLE_PIECES.filter(p => {
      if (this.filterCat !== 'all' && p.category !== this.filterCat) return false;
      if (this.filterRarity !== 'all' && p.rarity !== this.filterRarity) return false;
      if (this.searchText) {
        const q = this.searchText.toLowerCase();
        if (!p.nameKo.toLowerCase().includes(q) && !p.nameEn.toLowerCase().includes(q)) return false;
      }
      return true;
    }).sort((a, b) => a.buyPrice - b.buyPrice);

    return `
      <div class="filter-bar" style="margin-bottom:10px;">
        <input type="text" id="mk-search" class="input-text" style="width:200px;" placeholder="구매할 기물 검색..." value="${this.searchText}" />
        <select id="mk-cat" class="input-select" style="width:150px;">
          ${Object.entries(CATEGORY_META).map(([k, v]) => `<option value="${k}" ${this.filterCat === k ? 'selected' : ''}>${v.labelKo}</option>`).join('')}
        </select>
        <select id="mk-rarity" class="input-select" style="width:120px;">
          <option value="all" ${this.filterRarity === 'all' ? 'selected' : ''}>전체 등급</option>
          ${Object.entries(RARITY_META).map(([k, v]) => `<option value="${k}" ${this.filterRarity === k ? 'selected' : ''}>${v.labelKo}</option>`).join('')}
        </select>
        <span class="muted-sm">총 ${list.length}종 표시 중</span>
      </div>
      <div class="deal-grid">
        ${list.map(p => {
          const rm = RARITY_META[p.rarity];
          const owned = store.data.inventory[p.id] || 0;
          return `
            <div class="market-card">
              <div style="display:flex; align-items:center; gap:10px;">
                <div style="width:46px;height:46px;">${renderPieceSvg(p, 'w', { showBadge: true })}</div>
                <div style="min-width:0;">
                  <div style="font-weight:900; font-size:13.5px;">${p.nameKo}</div>
                  <div style="display:flex; gap:5px; margin-top:2px;">
                    <span class="rarity-tag" style="color:${rm.color}; background:${rm.bg};">${rm.labelKo}</span>
                    <span class="cost-tag">${p.cost}점</span>
                  </div>
                </div>
              </div>
              <div class="muted-sm" style="font-size:11.5px;">${p.betza} · 보유 ${owned}개</div>
              <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto;">
                <span style="color:var(--gold); font-weight:900; font-family:'JetBrains Mono',monospace;">${p.buyPrice.toLocaleString()} G</span>
                <button class="btn-secondary-sm" data-buydirect="${p.id}">구매하기</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  renderSellShop(daily) {
    const ownedList = COLLECTIBLE_PIECES.filter(p => (store.data.inventory[p.id] || 0) > 0)
      .sort((a, b) => {
        const ha = store.getHotSellPrice(a.id).isHot ? 1 : 0;
        const hb = store.getHotSellPrice(b.id).isHot ? 1 : 0;
        if (hb !== ha) return hb - ha;
        return b.sellPrice - a.sellPrice;
      });

    return `
      <div class="setup-card" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
        <div>
          <strong>🔥 오늘의 고가 매입 시세 (정가의 85% 환급!)</strong>
          <div class="muted-sm" style="margin-top:3px;">
            ${daily.hotSell.map(h => {
              const d = getPieceDef(h.pieceId);
              return d ? `<span class="hot-badge" style="margin-right:5px;">${d.nameKo} (${h.sellPrice}G)</span>` : '';
            }).join('')}
          </div>
        </div>
        <button class="btn-gold" id="mk-bulk-sell">💰 여분 중복 기물 일괄 판매</button>
      </div>

      <div class="deal-grid">
        ${ownedList.map(p => {
          const owned = store.data.inventory[p.id] || 0;
          const { price, isHot } = store.getHotSellPrice(p.id);
          const rm = RARITY_META[p.rarity];
          return `
            <div class="market-card">
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span class="rarity-tag" style="color:${rm.color}; background:${rm.bg};">${rm.labelKo}</span>
                ${isHot ? '<span class="hot-badge">🔥 고가 매입 85%</span>' : '<span class="muted-sm">일반 매입 60%</span>'}
              </div>
              <div style="display:flex; align-items:center; gap:10px;">
                <div style="width:46px;height:46px;">${renderPieceSvg(p, 'w', { showBadge: true })}</div>
                <div>
                  <div style="font-weight:900; font-size:14px;">${p.nameKo}</div>
                  <div class="muted-sm">${p.cost}점 · 보유 <strong>${owned}개</strong></div>
                </div>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto;">
                <span style="color:var(--gold); font-weight:900; font-family:'JetBrains Mono',monospace;">+${price.toLocaleString()} G</span>
                <button class="btn-danger-sm" data-sell="${p.id}">1개 판매</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  bindEvents() {
    this.rootEl.querySelectorAll('[data-mtab]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.mtab;
        this.render();
      });
    });

    this.rootEl.querySelector('#mk-refresh-deals')?.addEventListener('click', () => {
      const r = store.refreshDailyShop();
      if (!r.ok) this.toast(r.message, 'error');
      else {
        soundManager.play('coin');
        this.toast('오늘의 할인 특가와 고가 매입 시세를 갱신했습니다!');
        this.render();
      }
    });

    this.rootEl.querySelectorAll('[data-buydeal]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.dataset.buydeal, 10);
        const deal = store.data.dailyShop.deals[idx];
        const r = store.buyPiece(deal.pieceId, deal.salePrice, idx);
        if (!r.ok) this.toast(r.message, 'error');
        else {
          soundManager.play('coin');
          this.toast(`${r.piece.nameKo} 특가 구매 완료! (-${r.price.toLocaleString()}G)`, 'gold');
          this.render();
        }
      });
    });

    this.rootEl.querySelectorAll('[data-buydirect]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.buydirect;
        const r = store.buyPiece(pid);
        if (!r.ok) this.toast(r.message, 'error');
        else {
          soundManager.play('coin');
          this.toast(`${r.piece.nameKo} 구매 완료! (-${r.price.toLocaleString()}G)`, 'gold');
          this.render();
        }
      });
    });

    this.rootEl.querySelectorAll('[data-sell]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.dataset.sell;
        const r = store.sellPiece(pid, 1);
        if (!r.ok) this.toast(r.message, 'error');
        else {
          soundManager.play('coin');
          this.toast(`기물 판매 완료! (+${r.totalGain.toLocaleString()}G)`, 'gold');
          this.render();
        }
      });
    });

    this.rootEl.querySelector('#mk-bulk-sell')?.addEventListener('click', () => {
      const r = store.bulkSellDuplicates();
      if (!r.ok) this.toast(r.message, 'error');
      else {
        soundManager.play('coin');
        this.toast(`여분 중복 기물 ${r.soldCount}개를 일괄 판매하여 +${r.totalCoins.toLocaleString()}G 획득!`, 'gold');
        this.render();
      }
    });

    this.rootEl.querySelector('#mk-search')?.addEventListener('input', (e) => {
      this.searchText = e.target.value;
      this.render();
      const el = this.rootEl.querySelector('#mk-search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });
    this.rootEl.querySelector('#mk-cat')?.addEventListener('change', (e) => { this.filterCat = e.target.value; this.render(); });
    this.rootEl.querySelector('#mk-rarity')?.addEventListener('change', (e) => { this.filterRarity = e.target.value; this.render(); });
  }
}
