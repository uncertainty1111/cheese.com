import {
  ALL_PIECES,
  CATEGORY_META,
  RARITY_META,
  DECK_SLOT_ORDER,
  STANDARD_DECK_SLOTS,
  getPieceDef,
  calcDeckCost,
  validateDeck
} from '../pieces/piecesIndex.js';
import { renderPieceSvg } from '../pieces/pieceSvg.js';
import { renderMiniMovementGrid } from './boardView.js';
import { store } from '../state/store.js';

export class DeckBuilderView {
  constructor(rootEl, toastFn) {
    this.rootEl = rootEl;
    this.toast = toastFn;
    this.editingDeckId = store.data.activeDeckId;
    this.selectedSlot = 'd1';
    this.filterCat = 'all';
    this.filterRarity = 'all';
    this.searchText = '';
    this.onlyOwned = true;
    this.previewPieceId = 'queen';
    this.drag = null; // { source: 'palette'|'slot', pieceId, fromSlot, ghost, startX, startY, moved }
    this.hoveredSlotEl = null;

    this.initGlobalDragListeners();
  }

  initGlobalDragListeners() {
    window.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.pointerId) return;
      const dist = Math.hypot(e.clientX - this.drag.startX, e.clientY - this.drag.startY);
      if (!this.drag.moved && dist > 6) {
        this.drag.moved = true;
        document.body.appendChild(this.drag.ghost);
      }
      if (!this.drag.moved) return;

      this.drag.ghost.style.left = `${e.clientX}px`;
      this.drag.ghost.style.top = `${e.clientY}px`;

      const el = document.elementFromPoint(e.clientX, e.clientY);
      const slotEl = el?.closest('.deck-slot');
      if (this.hoveredSlotEl && this.hoveredSlotEl !== slotEl) {
        this.hoveredSlotEl.classList.remove('drop-target');
        this.hoveredSlotEl = null;
      }
      if (slotEl && slotEl.dataset.slot !== 'e1') {
        slotEl.classList.add('drop-target');
        this.hoveredSlotEl = slotEl;
      }
    });

    const endDrag = (e) => {
      if (!this.drag || e.pointerId !== this.drag.pointerId) return;
      const d = this.drag;
      this.drag = null;

      if (this.hoveredSlotEl) {
        this.hoveredSlotEl.classList.remove('drop-target');
        this.hoveredSlotEl = null;
      }
      if (d.ghost.parentNode) d.ghost.remove();

      if (!d.moved) {
        if (d.source === 'palette') {
          this.placePieceInSlot(d.pieceId, this.selectedSlot, true);
        } else if (d.source === 'slot') {
          if (d.pieceId) this.previewPieceId = d.pieceId;
          if (d.fromSlot !== 'e1') this.selectedSlot = d.fromSlot;
          this.render();
        }
        return;
      }

      const el = document.elementFromPoint(e.clientX, e.clientY);
      const targetSlotEl = el?.closest('.deck-slot');
      const targetSlot = targetSlotEl?.dataset?.slot || null;

      if (d.source === 'palette') {
        if (targetSlot && targetSlot !== 'e1') {
          this.selectedSlot = targetSlot;
          this.placePieceInSlot(d.pieceId, targetSlot, false);
        }
      } else if (d.source === 'slot') {
        if (targetSlot && targetSlot !== 'e1') {
          if (targetSlot !== d.fromSlot) {
            this.swapOrMoveSlots(d.fromSlot, targetSlot);
          }
        } else if (!el?.closest('.deck-board-8x2')) {
          this.clearSlot(d.fromSlot);
        }
      }
    };

    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  }

  beginDrag(e, source, pieceId, fromSlot = null) {
    if ((e.button !== 0 && e.pointerType === 'mouse') || !pieceId || pieceId === 'king') return;
    const def = getPieceDef(pieceId);
    if (!def) return;
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.style.width = '58px';
    ghost.style.height = '58px';
    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;
    ghost.innerHTML = renderPieceSvg(def, 'w', { showBadge: true });

    this.drag = {
      pointerId: e.pointerId,
      source,
      pieceId,
      fromSlot,
      ghost,
      startX: e.clientX,
      startY: e.clientY,
      moved: false
    };
  }

  getEditingDeck() {
    return store.data.decks.find(d => d.id === this.editingDeckId) || store.data.decks[0];
  }

  getUsedCounts(slots) {
    const counts = {};
    for (const sq of DECK_SLOT_ORDER) {
      const pid = slots[sq];
      if (pid) counts[pid] = (counts[pid] || 0) + 1;
    }
    return counts;
  }

  swapOrMoveSlots(fromSq, toSq) {
    if (fromSq === 'e1' || toSq === 'e1' || fromSq === toSq) return;
    const deck = this.getEditingDeck();
    const nextSlots = { ...deck.slots };
    const tmp = nextSlots[toSq];
    nextSlots[toSq] = nextSlots[fromSq];
    nextSlots[fromSq] = tmp;
    store.updateDeck(deck.id, deck.name, nextSlots);
    this.selectedSlot = toSq;
    if (nextSlots[toSq]) this.previewPieceId = nextSlots[toSq];
    this.render();
  }

  placePieceInSlot(pieceId, targetSlot = this.selectedSlot, autoAdvance = false) {
    if (!targetSlot || targetSlot === 'e1') {
      this.toast('e1 칸은 킹 전용 고정 칸입니다. 다른 칸에 놓아주세요.', 'error');
      return;
    }
    const deck = this.getEditingDeck();
    const def = getPieceDef(pieceId);
    if (!def || pieceId === 'king') return;

    const owned = store.data.inventory[pieceId] || 0;
    const usedCounts = this.getUsedCounts(deck.slots);
    const prevInSlot = deck.slots[targetSlot];
    const usedAfter = (usedCounts[pieceId] || 0) - (prevInSlot === pieceId ? 1 : 0) + 1;
    if (usedAfter > owned) {
      this.toast(`${def.nameKo} 보유 수량(${owned}개)이 부족합니다. 가챠나 상점에서 획득하세요!`, 'error');
      return;
    }

    const nextSlots = { ...deck.slots, [targetSlot]: pieceId };
    const newCost = calcDeckCost(nextSlots);
    if (newCost > 39) {
      this.toast(`총 점수가 39점을 초과합니다! (${newCost} / 39점) 다른 칸의 말을 빼거나 저렴한 기물을 배치하세요.`, 'error');
      return;
    }

    store.updateDeck(deck.id, deck.name, nextSlots);
    this.previewPieceId = pieceId;
    this.selectedSlot = targetSlot;
    if (autoAdvance) this.advanceSelectedSlot();
    this.render();
  }

  clearSlot(sq) {
    if (sq === 'e1') return;
    const deck = this.getEditingDeck();
    const nextSlots = { ...deck.slots, [sq]: null };
    store.updateDeck(deck.id, deck.name, nextSlots);
    this.render();
  }

  advanceSelectedSlot() {
    const idx = DECK_SLOT_ORDER.indexOf(this.selectedSlot);
    for (let step = 1; step < DECK_SLOT_ORDER.length; step++) {
      const cand = DECK_SLOT_ORDER[(idx + step) % DECK_SLOT_ORDER.length];
      if (cand !== 'e1') {
        this.selectedSlot = cand;
        return;
      }
    }
  }

  autoFillFromOwned() {
    const inv = store.data.inventory;
    const slots = { e1: 'king' };
    const used = { king: 1 };
    let budget = 39;

    const frontOrder = ['d2', 'e2', 'c2', 'f2', 'b2', 'g2', 'a2', 'h2'];
    const lowPieces = ALL_PIECES.filter(p => p.id !== 'king' && p.cost <= 2 && (inv[p.id] || 0) > 0)
      .sort((a, b) => (b.category === 'standard' ? 0 : 1) - (a.category === 'standard' ? 0 : 1) || b.cost - a.cost);

    for (const sq of frontOrder) {
      const cand = lowPieces.find(p => (used[p.id] || 0) < (inv[p.id] || 0) && p.cost <= budget);
      if (cand) {
        slots[sq] = cand.id;
        used[cand.id] = (used[cand.id] || 0) + 1;
        budget -= cand.cost;
      } else {
        slots[sq] = null;
      }
    }

    const backOrder = ['d1', 'c1', 'f1', 'b1', 'g1', 'a1', 'h1'];
    const highPieces = ALL_PIECES.filter(p => p.id !== 'king' && (inv[p.id] || 0) > 0)
      .sort((a, b) => (b.category !== 'standard' ? 1 : 0) - (a.category !== 'standard' ? 1 : 0) || b.cost - a.cost);

    for (const sq of backOrder) {
      const cand = highPieces.find(p => (used[p.id] || 0) < (inv[p.id] || 0) && p.cost <= budget);
      if (cand) {
        slots[sq] = cand.id;
        used[cand.id] = (used[cand.id] || 0) + 1;
        budget -= cand.cost;
      } else {
        slots[sq] = null;
      }
    }

    const deck = this.getEditingDeck();
    store.updateDeck(deck.id, deck.name, slots);
    this.toast(`보유 기물로 39점 이내 추천 덱(${39 - budget}점)을 자동 편성했습니다!`);
    this.render();
  }

  render() {
    const prevPaletteScroll = this.rootEl.querySelector('.palette-grid')?.scrollTop || 0;
    const prevSecScroll = this.rootEl.closest('.view-section')?.scrollTop || 0;

    const deck = this.getEditingDeck();
    const totalCost = calcDeckCost(deck.slots);
    const valRes = validateDeck(deck.slots, 39, store.data.inventory);
    const usedCounts = this.getUsedCounts(deck.slots);
    const pct = Math.min(100, (totalCost / 39) * 100);
    const myRating = Math.max(store.data.profile.ratings.bullet, store.data.profile.ratings.blitz, store.data.profile.ratings.rapid);

    const filteredPieces = ALL_PIECES.filter(p => {
      if (p.id === 'king') return false;
      const owned = store.data.inventory[p.id] || 0;
      if (this.onlyOwned && owned <= 0) return false;
      if (this.filterCat !== 'all' && p.category !== this.filterCat) return false;
      if (this.filterRarity !== 'all' && p.rarity !== this.filterRarity) return false;
      if (this.searchText) {
        const q = this.searchText.toLowerCase();
        if (!p.nameKo.toLowerCase().includes(q) && !p.nameEn.toLowerCase().includes(q) && !p.descKo.toLowerCase().includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      const oa = store.data.inventory[a.id] || 0;
      const ob = store.data.inventory[b.id] || 0;
      if ((ob > 0) !== (oa > 0)) return ob > 0 ? 1 : -1;
      return b.cost - a.cost;
    });

    const previewDef = getPieceDef(this.previewPieceId) || getPieceDef('queen');

    this.rootEl.innerHTML = `
      <div class="page-header">
        <div class="page-title">🧩 군단 덱 편성기 <span class="badge-green">정통 체스 기준 39점 제한</span></div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <span class="muted-sm">💡 오른쪽 말을 왼쪽 체스판 칸으로 <strong>드래그</strong>해 배치하고, 판 밖으로 빼면 제거됩니다!</span>
          <button class="btn-chess-green" id="db-set-active">${store.data.activeDeckId === deck.id ? '✓ 현재 출전 덱' : '이 덱으로 출전 설정'}</button>
        </div>
      </div>

      <div class="deck-workspace">
        <!-- Left: Sticky 8x2 Board & Presets -->
        <div class="deck-left-panel">
          <div class="deck-slots-tabs">
            ${store.data.decks.map((d, i) => `
              <button class="deck-tab-btn ${d.id === deck.id ? 'active' : ''}" data-deckid="${d.id}">
                슬롯 ${i + 1}${store.data.activeDeckId === d.id ? ' ★' : ''}
              </button>
            `).join('')}
          </div>

          <div style="display:flex; gap:6px;">
            <input type="text" id="db-deck-name" class="input-text" value="${deck.name}" maxlength="22" placeholder="덱 이름" />
            <button class="btn-secondary-sm" id="db-save-name">이름 저장</button>
          </div>

          <div class="budget-meter">
            <div style="display:flex; justify-content:space-between; align-items:center;">
              <strong>총 기물 점수</strong>
              <span style="font-family:'JetBrains Mono',monospace; font-size:16px; font-weight:900; color:${totalCost > 39 ? '#ef4444' : '#81b64c'};">
                ${totalCost} / 39 점 <span class="muted-sm">(잔여 ${Math.max(0, 39 - totalCost)}점)</span>
              </span>
            </div>
            <div class="budget-bar-bg">
              <div class="budget-bar-fill ${totalCost > 39 ? 'over' : ''}" style="width:${pct}%;"></div>
            </div>
            <div class="muted-sm" style="margin-top:6px;">
              ${valRes.valid ? '✓ 즉시 출전 가능! 칸끼리 드래그해 자리 교환도 가능합니다.' : `⚠️ ${valRes.reason}`}
            </div>
          </div>

          <div>
            <div class="field-label">
              <span>내 진영 배치 (2랭크 전위 / 1랭크 후위)</span>
              <span class="muted-sm">드래그: 이동·교환·제거 · 우클릭: 비우기</span>
            </div>
            <div class="deck-board-8x2">
              ${DECK_SLOT_ORDER.map((sq, idx) => {
                const r = idx < 8 ? 6 : 7;
                const c = idx % 8;
                const isLight = (r + c) % 2 === 0;
                const pid = deck.slots[sq];
                const def = pid ? getPieceDef(pid) : null;
                const isSel = this.selectedSlot === sq;
                return `
                  <div class="deck-slot ${isLight ? 'light' : 'dark'} ${isSel ? 'selected-slot' : ''} ${sq === 'e1' ? 'king-locked' : ''}" data-slot="${sq}" title="${sq}${def ? ` - ${def.nameKo} (${def.cost}점)` : ' (빈 칸)'}">
                    <span class="deck-slot-sq">${sq}</span>
                    ${def ? `<div class="deck-slot-piece">${renderPieceSvg(def, 'w', { showBadge: true, ownerRating: myRating })}</div>` : ''}
                    ${def ? `<span class="deck-slot-cost">${def.cost}</span>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
            <button class="btn-secondary-sm" id="db-autofill">✨ 보유 기물 자동 편성</button>
            <button class="btn-secondary-sm" id="db-reset-std">♟ 정통 체스 초기화</button>
            <button class="btn-secondary-sm" id="db-clear-all">🧹 킹 제외 모두 비우기</button>
            <button class="btn-secondary-sm" id="db-export-code">📋 덱 코드 공유</button>
          </div>

          <!-- Selected Piece Quick Preview -->
          <div class="setup-card">
            <div style="display:flex; align-items:center; gap:10px; margin-bottom:6px;">
              <div style="width:42px;height:42px;">${renderPieceSvg(previewDef, 'w', { showBadge: true, ownerRating: myRating })}</div>
              <div>
                <strong>${previewDef.nameKo}</strong> <span class="cost-tag">${previewDef.cost}점</span>
                <div class="muted-sm">${previewDef.betza}</div>
              </div>
            </div>
            <div class="muted-sm" style="margin-bottom:8px;">${previewDef.descKo}</div>
            ${renderMiniMovementGrid(previewDef.id)}
          </div>
        </div>

        <!-- Right: Owned Piece Palette (Drag onto board OR Click!) -->
        <div class="palette-panel">
          <div class="filter-bar">
            <input type="text" id="db-search" class="input-text" style="width:190px;" placeholder="기물 이름/능력 검색..." value="${this.searchText}" />
            <select id="db-cat" class="input-select" style="width:140px;">
              ${Object.entries(CATEGORY_META).map(([k, v]) => `<option value="${k}" ${this.filterCat === k ? 'selected' : ''}>${v.labelKo}</option>`).join('')}
            </select>
            <select id="db-rarity" class="input-select" style="width:110px;">
              <option value="all" ${this.filterRarity === 'all' ? 'selected' : ''}>전체 등급</option>
              ${Object.entries(RARITY_META).map(([k, v]) => `<option value="${k}" ${this.filterRarity === k ? 'selected' : ''}>${v.labelKo}</option>`).join('')}
            </select>
            <label style="display:flex; align-items:center; gap:5px; font-size:12px; cursor:pointer;">
              <input type="checkbox" id="db-only-owned" ${this.onlyOwned ? 'checked' : ''} /> 보유 기물만
            </label>
          </div>

          <div class="muted-sm">말 카드를 <strong>드래그해서 왼쪽 칸에 놓거나</strong>, 클릭해서 선택 칸 <strong>[${this.selectedSlot}]</strong>에 바로 배치하세요.</div>

          <div class="piece-grid palette-grid">
            ${filteredPieces.map(p => {
              const owned = store.data.inventory[p.id] || 0;
              const used = usedCounts[p.id] || 0;
              const rm = RARITY_META[p.rarity];
              const left = Math.max(0, owned - used);
              return `
                <div class="piece-card ${owned <= 0 ? 'disabled-card' : ''}" data-pick="${p.id}">
                  <div class="piece-card-top">
                    <div class="piece-card-svg">${renderPieceSvg(p, 'w', { showBadge: true })}</div>
                    <div style="min-width:0;">
                      <div class="piece-card-name">${p.nameKo}</div>
                      <span class="rarity-tag" style="color:${rm.color}; background:${rm.bg};">${rm.labelKo}</span>
                    </div>
                  </div>
                  <div class="piece-card-meta">
                    <span class="cost-tag">${p.cost}점</span>
                    <span style="color:${left > 0 ? '#81b64c' : '#ef4444'}; font-weight:800;">남음 ${left}/${owned}</span>
                  </div>
                  <div class="muted-sm" style="font-size:11px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${p.betza}</div>
                </div>
              `;
            }).join('') || '<div class="empty-hint">조건에 맞는 기물이 없습니다. 기물 뽑기나 상점에서 새로운 말을 획득해 보세요!</div>'}
          </div>
        </div>
      </div>
    `;

    // Restore scroll smoothly
    const palEl = this.rootEl.querySelector('.palette-grid');
    if (palEl) palEl.scrollTop = prevPaletteScroll;
    const secEl = this.rootEl.closest('.view-section');
    if (secEl) secEl.scrollTop = prevSecScroll;

    this.bindEvents();
  }

  bindEvents() {
    this.rootEl.querySelectorAll('.deck-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.editingDeckId = btn.dataset.deckid;
        this.render();
      });
    });

    this.rootEl.querySelector('#db-set-active')?.addEventListener('click', () => {
      const deck = this.getEditingDeck();
      const v = validateDeck(deck.slots, 39, store.data.inventory);
      if (!v.valid) {
        this.toast(v.reason, 'error');
        return;
      }
      store.setActiveDeck(deck.id);
      this.toast(`"${deck.name}" 덱이 출전 덱으로 설정되었습니다!`);
      this.render();
    });

    this.rootEl.querySelector('#db-save-name')?.addEventListener('click', () => {
      const deck = this.getEditingDeck();
      const val = this.rootEl.querySelector('#db-deck-name').value.trim();
      if (val) {
        store.updateDeck(deck.id, val, deck.slots);
        this.toast('덱 이름이 저장되었습니다.');
        this.render();
      }
    });

    // Drag & right-click on 8x2 deck slots
    this.rootEl.querySelectorAll('.deck-slot').forEach(slotEl => {
      const sq = slotEl.dataset.slot;
      slotEl.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const deck = this.getEditingDeck();
        const pid = deck.slots[sq];
        if (pid && sq !== 'e1') {
          this.beginDrag(e, 'slot', pid, sq);
        } else {
          if (pid) this.previewPieceId = pid;
          if (sq !== 'e1') this.selectedSlot = sq;
          this.render();
        }
      });
      slotEl.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this.clearSlot(sq);
      });
    });

    // Drag (on SVG icon for touch or whole card on mouse) or tap from right piece palette!
    this.rootEl.querySelectorAll('.piece-card[data-pick]').forEach(card => {
      const pid = card.dataset.pick;
      card.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        if (e.pointerType === 'touch' && !e.target.closest('.piece-card-svg')) {
          return; // allow normal vertical scroll when touching card text on mobile
        }
        this.beginDrag(e, 'palette', pid, null);
      });
      card.addEventListener('click', (e) => {
        if (!e.target.closest('.piece-card-svg') && window.matchMedia('(pointer: coarse)').matches) {
          this.placePieceInSlot(pid, this.selectedSlot, true);
        }
      });
    });

    this.rootEl.querySelector('#db-autofill')?.addEventListener('click', () => this.autoFillFromOwned());
    this.rootEl.querySelector('#db-reset-std')?.addEventListener('click', () => {
      const deck = this.getEditingDeck();
      store.updateDeck(deck.id, deck.name, { ...STANDARD_DECK_SLOTS });
      this.toast('정통 체스 39점 기본 배치로 초기화했습니다.');
      this.render();
    });
    this.rootEl.querySelector('#db-clear-all')?.addEventListener('click', () => {
      const deck = this.getEditingDeck();
      const empty = {};
      for (const sq of DECK_SLOT_ORDER) empty[sq] = sq === 'e1' ? 'king' : null;
      store.updateDeck(deck.id, deck.name, empty);
      this.render();
    });
    this.rootEl.querySelector('#db-export-code')?.addEventListener('click', () => {
      const deck = this.getEditingDeck();
      const code = store.exportDeckCode(deck.slots);
      const input = prompt('현재 덱 코드입니다 (복사해 공유하거나, 아래에 다른 덱 코드를 붙여넣고 확인을 누르면 불러옵니다):', code);
      if (input && input.trim() !== code) {
        const parsed = store.importDeckCode(input);
        if (!parsed) {
          this.toast('올바르지 않은 덱 코드입니다.', 'error');
        } else {
          const check = validateDeck(parsed, 39, store.data.inventory);
          if (!check.valid) this.toast(`불러오기 실패: ${check.reason}`, 'error');
          else {
            store.updateDeck(deck.id, deck.name, parsed);
            this.toast('덱 코드를 성공적으로 불러왔습니다!');
            this.render();
          }
        }
      }
    });

    this.rootEl.querySelector('#db-search')?.addEventListener('input', (e) => {
      this.searchText = e.target.value;
      this.render();
      const el = this.rootEl.querySelector('#db-search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });
    this.rootEl.querySelector('#db-cat')?.addEventListener('change', (e) => { this.filterCat = e.target.value; this.render(); });
    this.rootEl.querySelector('#db-rarity')?.addEventListener('change', (e) => { this.filterRarity = e.target.value; this.render(); });
    this.rootEl.querySelector('#db-only-owned')?.addEventListener('change', (e) => { this.onlyOwned = e.target.checked; this.render(); });
  }
}
