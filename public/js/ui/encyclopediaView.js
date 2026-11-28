import {
  ALL_PIECES,
  CATEGORY_META,
  RARITY_META,
  getPieceDef
} from '../pieces/piecesIndex.js';
import { renderPieceSvg, getRankBorderTheme } from '../pieces/pieceSvg.js';
import { renderMiniMovementGrid } from './boardView.js';
import { store, getTierInfo } from '../state/store.js';
import { soundManager } from '../audio/soundManager.js';
import { AI_BOTS } from '../ai/aiProfiles.js';

export class EncyclopediaView {
  constructor(rootEl, toastFn) {
    this.rootEl = rootEl;
    this.toast = toastFn;
    this.filterCat = 'all';
    this.filterRarity = 'all';
    this.searchText = '';
    this.selectedId = 'amazon';
  }

  buildDetailHtml(sel) {
    const selRm = RARITY_META[sel.rarity];
    const selOwned = store.data.inventory[sel.id] || 0;
    return `
      <div style="display:flex; align-items:center; gap:14px;">
        <div style="width:66px; height:66px; flex-shrink:0;">${renderPieceSvg(sel, 'w', { showBadge: true })}</div>
        <div style="width:66px; height:66px; flex-shrink:0;">${renderPieceSvg(sel, 'b', { showBadge: true })}</div>
        <div>
          <div style="font-size:18px; font-weight:900;">${sel.nameKo}</div>
          <div class="muted-sm">${sel.nameEn} · ${CATEGORY_META[sel.category]?.labelKo || ''}</div>
          <div style="display:flex; gap:6px; margin-top:5px; flex-wrap:wrap;">
            <span class="rarity-tag" style="color:${selRm.color}; background:${selRm.bg};">${selRm.labelKo}</span>
            <span class="cost-tag">${sel.cost}점</span>
            <span class="badge-muted">보유 ${selOwned}개</span>
          </div>
        </div>
      </div>

      <div class="setup-card">
        <div class="field-label"><span>행마 표기 (Betza / 특성)</span><strong>${sel.betza}</strong></div>
        <p style="line-height:1.6; font-size:13px; margin-top:6px;">${sel.descKo}</p>
      </div>

      <div>
        <div class="field-label"><span>행마 미리보기 (d4 기준)</span></div>
        ${renderMiniMovementGrid(sel.id)}
        <div class="muted-sm" style="text-align:center; margin-top:4px;">초록 점: 이동 · 빨간 링: 포획/점프포획 · 주황 점선: 원거리 사격</div>
      </div>

      ${sel.id !== 'king' ? `
        <div style="display:flex; justify-content:space-between; align-items:center; padding-top:6px; border-top:1px solid var(--border-subtle);">
          <div>
            <div class="muted-sm">상점 정가</div>
            <strong style="color:var(--gold); font-family:'JetBrains Mono',monospace;">${sel.buyPrice.toLocaleString()} G</strong>
          </div>
          <button class="btn-chess-green" id="enc-quick-buy" style="padding:8px 16px; font-size:13.5px;">즉시 구매</button>
        </div>
      ` : ''}
    `;
  }

  updateDetailOnly() {
    const sel = getPieceDef(this.selectedId) || ALL_PIECES[0];
    const detailEl = this.rootEl.querySelector('#encyclo-detail-panel');
    if (!detailEl) return;

    // Highlight selected card in-place WITHOUT touching scrollTop!
    this.rootEl.querySelectorAll('[data-encid]').forEach(card => {
      const isSel = card.dataset.encid === sel.id;
      card.classList.toggle('selected-slot', isSel);
      card.style.borderColor = isSel ? 'var(--green-primary)' : '';
      card.style.background = isSel ? 'rgba(129,182,76,0.12)' : '';
    });

    detailEl.innerHTML = this.buildDetailHtml(sel);
    this.bindDetailEvents(sel);
  }

  bindDetailEvents(sel) {
    this.rootEl.querySelector('#enc-quick-buy')?.addEventListener('click', () => {
      const r = store.buyPiece(sel.id);
      if (!r.ok) {
        this.toast(r.message, 'error');
        return;
      }
      soundManager.play('coin');
      this.toast(`${sel.nameKo} 구매 완료! (-${r.price.toLocaleString()}G)`, 'gold');
      // Update badge count in-place & detail panel without jumping scroll!
      const cardOwned = this.rootEl.querySelector(`[data-encid="${sel.id}"] .enc-owned-label`);
      if (cardOwned) cardOwned.textContent = `보유 ${store.data.inventory[sel.id] || 0}`;
      const colBadge = this.rootEl.querySelector('#enc-collection-badge');
      if (colBadge) {
        const dc = store.data.discovered.length;
        colBadge.textContent = `수집률: ${dc} / ${ALL_PIECES.length}종 (${Math.round(dc / ALL_PIECES.length * 100)}%)`;
      }
      this.updateDetailOnly();
    });
  }

  render() {
    const prevGridScroll = this.rootEl.querySelector('.piece-grid')?.scrollTop || 0;
    const prevSectionScroll = this.rootEl.closest('.view-section')?.scrollTop || 0;

    const discoveredCount = store.data.discovered.length;
    const totalCount = ALL_PIECES.length;
    const list = ALL_PIECES.filter(p => {
      if (this.filterCat !== 'all' && p.category !== this.filterCat) return false;
      if (this.filterRarity !== 'all' && p.rarity !== this.filterRarity) return false;
      if (this.searchText) {
        const q = this.searchText.toLowerCase();
        if (!p.nameKo.toLowerCase().includes(q) && !p.nameEn.toLowerCase().includes(q) && !p.descKo.toLowerCase().includes(q)) return false;
      }
      return true;
    });

    const sel = getPieceDef(this.selectedId) || ALL_PIECES[0];

    this.rootEl.innerHTML = `
      <div class="page-header">
        <div class="page-title">📖 페어리 체스 108종 기물 도감</div>
        <div style="display:flex; align-items:center; gap:10px;">
          <span class="badge-green" id="enc-collection-badge">수집률: ${discoveredCount} / ${totalCount}종 (${Math.round(discoveredCount / totalCount * 100)}%)</span>
        </div>
      </div>

      <div class="filter-bar">
        <input type="text" id="enc-search" class="input-text" style="width:220px;" placeholder="기물 이름·행마·특수능력 검색..." value="${this.searchText}" />
        <select id="enc-cat" class="input-select" style="width:160px;">
          ${Object.entries(CATEGORY_META).map(([k, v]) => `<option value="${k}" ${this.filterCat === k ? 'selected' : ''}>${v.labelKo}</option>`).join('')}
        </select>
        <select id="enc-rarity" class="input-select" style="width:120px;">
          <option value="all" ${this.filterRarity === 'all' ? 'selected' : ''}>전체 등급</option>
          ${Object.entries(RARITY_META).map(([k, v]) => `<option value="${k}" ${this.filterRarity === k ? 'selected' : ''}>${v.labelKo}</option>`).join('')}
        </select>
        <span class="muted-sm">검색 결과: <strong>${list.length}</strong>종</span>
      </div>

      <div class="encyclo-layout">
        <div class="piece-grid enc-piece-grid">
          ${list.map(p => {
            const rm = RARITY_META[p.rarity];
            const owned = store.data.inventory[p.id] || 0;
            const isSel = p.id === sel.id;
            return `
              <div class="piece-card ${isSel ? 'selected-slot' : ''}" data-encid="${p.id}" style="${isSel ? 'border-color:var(--green-primary); background:rgba(129,182,76,0.12);' : ''}">
                <div class="piece-card-top">
                  <div class="piece-card-svg">${renderPieceSvg(p, 'w', { showBadge: true })}</div>
                  <div style="min-width:0;">
                    <div class="piece-card-name">${p.nameKo}</div>
                    <span class="rarity-tag" style="color:${rm.color}; background:${rm.bg};">${rm.labelKo}</span>
                  </div>
                </div>
                <div class="piece-card-meta">
                  <span class="cost-tag">${p.cost}점</span>
                  <span class="muted-sm enc-owned-label">${owned > 0 ? `보유 ${owned}` : '미보유'}</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <!-- Sticky Detailed Inspector -->
        <div class="encyclo-detail" id="encyclo-detail-panel">
          ${this.buildDetailHtml(sel)}
        </div>
      </div>
    `;

    // Restore scroll positions cleanly
    const gridEl = this.rootEl.querySelector('.piece-grid');
    if (gridEl) gridEl.scrollTop = prevGridScroll;
    const secEl = this.rootEl.closest('.view-section');
    if (secEl) secEl.scrollTop = prevSectionScroll;

    // Bind in-place card click (NEVER resets scroll!)
    this.rootEl.querySelectorAll('[data-encid]').forEach(el => {
      el.addEventListener('click', () => {
        this.selectedId = el.dataset.encid;
        this.updateDetailOnly();
      });
    });

    this.bindDetailEvents(sel);

    this.rootEl.querySelector('#enc-search')?.addEventListener('input', (e) => {
      this.searchText = e.target.value;
      this.render();
      const el = this.rootEl.querySelector('#enc-search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });
    this.rootEl.querySelector('#enc-cat')?.addEventListener('change', (e) => { this.filterCat = e.target.value; this.render(); });
    this.rootEl.querySelector('#enc-rarity')?.addEventListener('change', (e) => { this.filterRarity = e.target.value; this.render(); });
  }
}

export async function renderLeaderboardView(rootEl) {
  const prof = store.data.profile;
  const topRating = Math.max(prof.ratings.bullet, prof.ratings.blitz, prof.ratings.rapid);
  const tier = getTierInfo(topRating);

  let serverEntries = [];
  try {
    const resp = await fetch('/api/leaderboard');
    if (resp.ok) serverEntries = await resp.json();
  } catch {}

  for (const b of AI_BOTS) {
    if (!serverEntries.some(e => e.id === b.id)) {
      serverEntries.push({
        id: b.id, name: `${b.name} [AI]`, rating: b.rating, wins: 50, losses: 10, draws: 5, isBot: true, tier: getTierInfo(b.rating).name
      });
    }
  }

  if (!serverEntries.some(e => e.id === prof.id)) {
    serverEntries.push({
      id: prof.id,
      name: prof.nickname,
      rating: topRating,
      wins: prof.stats.wins,
      losses: prof.stats.losses,
      draws: prof.stats.draws,
      isBot: false,
      tier: tier.name
    });
  }
  serverEntries.sort((a, b) => (b.rating || 0) - (a.rating || 0));

  const totalGames = prof.stats.wins + prof.stats.losses + prof.stats.draws;
  const winRate = totalGames > 0 ? Math.round((prof.stats.wins / totalGames) * 100) : 0;

  rootEl.innerHTML = `
    <div class="page-header">
      <div class="page-title">🏆 레이팅 랭킹 & 전적</div>
      <div style="display:flex; gap:8px; align-items:center;">
        <span class="badge-green" style="font-size:13px;">${tier.icon} ${tier.name} · 최고 레이팅 ${prof.stats.bestRating}</span>
      </div>
    </div>

    <div class="lb-grid">
      <div>
        <table class="lb-table">
          <thead>
            <tr>
              <th>순위</th>
              <th>플레이어</th>
              <th>티어</th>
              <th>레이팅</th>
              <th>전적 (승/무/패)</th>
            </tr>
          </thead>
          <tbody>
            ${serverEntries.map((row, i) => {
              const rt = getRankBorderTheme(row.rating);
              const badgePiece = getPieceDef(row.isBot ? 'king' : 'queen');
              return `
              <tr class="${row.id === prof.id ? 'me-row' : ''}">
                <td><strong>#${i + 1}</strong></td>
                <td>
                  <div style="display:flex; align-items:center; gap:8px;">
                    <div style="width:28px; height:28px; flex-shrink:0;">${renderPieceSvg(badgePiece, 'w', { showBadge: false, ownerRating: row.rating })}</div>
                    <span>${row.name} ${row.id === prof.id ? '<span class="badge-green">나</span>' : ''}</span>
                  </div>
                </td>
                <td style="color:${rt.badgeColor}; font-weight:800;">${rt.icon} ${row.tier || rt.nameKo}</td>
                <td style="font-family:'JetBrains Mono',monospace; font-weight:900; color:var(--gold);">${row.rating}</td>
                <td class="muted-sm">${row.wins}승 ${row.draws}무 ${row.losses}패</td>
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>
      </div>

      <div style="display:flex; flex-direction:column; gap:12px;">
        <div class="setup-card">
          <div style="font-size:16px; font-weight:900; margin-bottom:8px;">${tier.icon} ${prof.nickname}님의 프로필</div>
          <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:8px; text-align:center;">
            <div class="setup-card">
              <div class="muted-sm">⚡ 불릿</div>
              <strong style="font-family:'JetBrains Mono',monospace; font-size:16px;">${prof.ratings.bullet}</strong>
            </div>
            <div class="setup-card">
              <div class="muted-sm">🔥 블리츠</div>
              <strong style="font-family:'JetBrains Mono',monospace; font-size:16px;">${prof.ratings.blitz}</strong>
            </div>
            <div class="setup-card">
              <div class="muted-sm">⏱ 래피드</div>
              <strong style="font-family:'JetBrains Mono',monospace; font-size:16px;">${prof.ratings.rapid}</strong>
            </div>
          </div>
          <div class="muted-sm" style="margin-top:10px;">
            총 ${totalGames}전 · ${prof.stats.wins}승 ${prof.stats.draws}무 ${prof.stats.losses}패 (승률 ${winRate}%) · 수집 기물 ${store.data.discovered.length}/108종
          </div>
        </div>

        <div class="setup-card">
          <div class="field-label"><span>최근 대국 기록</span></div>
          <div style="display:flex; flex-direction:column; gap:6px; max-height:320px; overflow-y:auto;">
            ${prof.matchHistory.length === 0 ? '<div class="empty-hint">아직 완료된 대국이 없습니다.</div>' : prof.matchHistory.map(m => {
              const badgeCls = m.result === 'win' ? 'badge-green' : (m.result === 'loss' ? 'badge-red' : 'badge-muted');
              const resLabel = m.result === 'win' ? '승리' : (m.result === 'loss' ? '패배' : '무승부');
              const deltaStr = m.delta >= 0 ? `+${m.delta}` : `${m.delta}`;
              return `
                <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 8px; background:var(--bg-sidebar); border-radius:6px;">
                  <div>
                    <span class="${badgeCls}">${resLabel}</span>
                    <strong style="margin-left:5px;">vs ${m.opponentName}</strong>
                    <div class="muted-sm" style="font-size:11px;">${m.mode} · ${m.movesCount}수 · +${m.rewardCoins}G</div>
                  </div>
                  <div style="text-align:right; font-family:'JetBrains Mono',monospace;">
                    <strong>${m.newRating}</strong>
                    <div style="font-size:11px; color:${m.delta >= 0 ? '#81b64c' : '#ef4444'};">${deltaStr}</div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}
