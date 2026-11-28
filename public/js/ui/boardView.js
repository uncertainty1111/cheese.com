import { getPieceDef } from '../pieces/piecesIndex.js';
import { renderPieceSvg } from '../pieces/pieceSvg.js';
import {
  FILES,
  idxToRC,
  rcToIdx,
  isInCheck,
  findKing,
  isPieceFrozen,
  resolveEffectiveInfo,
  createPiecePreviewState,
  generatePseudoMovesForSquare
} from '../engine/chessEngine.js';

export class BoardView {
  constructor(boardEl, arrowSvgEl, toastEl, callbacks = {}) {
    this.boardEl = boardEl;
    this.arrowSvgEl = arrowSvgEl;
    this.toastEl = toastEl;
    this.callbacks = callbacks;

    this.state = null;
    this.legalMoves = [];
    this.perspective = 'w';
    this.playerColors = new Set(['w']); // colors local user is allowed to control
    this.playerRatings = { w: 1200, b: 1200 };
    this.canInteract = true;
    this.premoveEnabled = true;
    this.showLegalMoves = true;
    this.showCoordinates = true;
    this.showPieceBadges = true;

    this.selectedIdx = null;
    this.premoveQueue = []; // [{ from, to }]
    this.markedSquares = new Map(); // idx -> 'red'|'orange'|'green'|'blue'
    this.arrows = []; // [{ from, to, color }]

    this.dragState = null;
    this.rightDragFrom = null;
    this.toastTimer = null;

    this.initEvents();
  }

  initEvents() {
    this.boardEl.addEventListener('contextmenu', (e) => e.preventDefault());

    this.boardEl.addEventListener('pointerdown', (e) => {
      const sqEl = e.target.closest('.square');
      if (!sqEl) return;
      const sqIdx = parseInt(sqEl.dataset.idx, 10);

      if (e.button === 2) {
        if (this.premoveQueue.length > 0) {
          this.clearPremoves();
          this.rightDragFrom = null;
          return;
        }
        this.rightDragFrom = { idx: sqIdx, shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey };
        return;
      }

      if (e.button !== 0 && e.pointerType === 'mouse') return;

      if (this.markedSquares.size > 0 || this.arrows.length > 0) {
        this.markedSquares.clear();
        this.arrows = [];
        this.renderArrows();
        this.renderBoard();
      }

      if (!this.state) return;
      const piece = this.state.board[sqIdx];
      if (piece && this.callbacks.onInspectPiece) {
        this.callbacks.onInspectPiece(sqIdx, piece, this.state);
      }

      if (!this.canInteract || this.state.status !== 'playing') return;

      const isMyTurn = this.playerColors.has(this.state.turn);

      // If tapping/clicking a legal target of currently selected piece
      if (this.selectedIdx !== null && sqIdx !== this.selectedIdx) {
        if (isMyTurn) {
          const match = this.findLegalMove(this.selectedIdx, sqIdx);
          if (match) {
            this.selectedIdx = null;
            this.callbacks.onPlayerMove && this.callbacks.onPlayerMove(match);
            return;
          }
        } else if (this.premoveEnabled) {
          const selPiece = this.getEffectivePremovePiece(this.selectedIdx);
          if (selPiece && this.playerColors.has(selPiece.color)) {
            this.enqueuePremove(this.selectedIdx, sqIdx);
            this.selectedIdx = null;
            return;
          }
        }
      }

      // Select or start dragging a controllable piece (mouse or touch!)
      const effPiece = isMyTurn ? piece : this.getEffectivePremovePiece(sqIdx);
      if (effPiece && this.playerColors.has(effPiece.color) && (isMyTurn ? effPiece.color === this.state.turn : this.premoveEnabled)) {
        this.selectedIdx = sqIdx;
        this.renderBoard();
        this.startDrag(e, sqIdx, effPiece);
      } else {
        this.selectedIdx = null;
        this.renderBoard();
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.dragState || e.pointerId !== this.dragState.pointerId) return;
      this.dragState.ghost.style.left = `${e.clientX}px`;
      this.dragState.ghost.style.top = `${e.clientY}px`;
      if (Math.hypot(e.clientX - this.dragState.startX, e.clientY - this.dragState.startY) > 6) {
        this.dragState.moved = true;
      }
    });

    const endDragOrRightClick = (e) => {
      if (e.button === 2 && this.rightDragFrom) {
        const el = document.elementFromPoint(e.clientX, e.clientY);
        const sqEl = el?.closest('.square');
        if (sqEl) {
          const toIdx = parseInt(sqEl.dataset.idx, 10);
          const color = this.rightDragFrom.ctrl ? 'orange'
            : (this.rightDragFrom.shift ? 'green' : (this.rightDragFrom.alt ? 'blue' : 'red'));
          if (toIdx === this.rightDragFrom.idx) {
            if (this.markedSquares.get(toIdx) === color) this.markedSquares.delete(toIdx);
            else this.markedSquares.set(toIdx, color);
            this.renderBoard();
          } else {
            const arrowColor = this.rightDragFrom.shift ? 'rgba(129, 182, 76, 0.82)'
              : (this.rightDragFrom.alt ? 'rgba(56, 189, 248, 0.82)'
              : (this.rightDragFrom.ctrl ? 'rgba(235, 97, 80, 0.82)' : 'rgba(255, 170, 0, 0.82)'));
            const existIdx = this.arrows.findIndex(a => a.from === this.rightDragFrom.idx && a.to === toIdx);
            if (existIdx >= 0) this.arrows.splice(existIdx, 1);
            else this.arrows.push({ from: this.rightDragFrom.idx, to: toIdx, color: arrowColor });
            this.renderArrows();
          }
        }
        this.rightDragFrom = null;
        return;
      }

      if (!this.dragState || e.pointerId !== this.dragState.pointerId) return;
      const ds = this.dragState;
      this.dragState = null;
      ds.ghost.remove();

      const el = document.elementFromPoint(e.clientX, e.clientY);
      const sqEl = el?.closest('.square');
      if (sqEl && ds.moved) {
        const toIdx = parseInt(sqEl.dataset.idx, 10);
        if (toIdx !== ds.fromIdx && this.state && this.state.status === 'playing') {
          const isMyTurn = this.playerColors.has(this.state.turn);
          if (isMyTurn) {
            const match = this.findLegalMove(ds.fromIdx, toIdx);
            if (match) {
              this.selectedIdx = null;
              this.callbacks.onPlayerMove && this.callbacks.onPlayerMove(match);
              return;
            }
          } else if (this.premoveEnabled) {
            this.enqueuePremove(ds.fromIdx, toIdx);
            this.selectedIdx = null;
            return;
          }
        }
      }
      this.renderBoard();
    };

    window.addEventListener('pointerup', endDragOrRightClick);
    window.addEventListener('pointercancel', endDragOrRightClick);

    this.boardEl.addEventListener('mouseover', (e) => {
      if (this.dragState || !this.state) return;
      const sqEl = e.target.closest('.square');
      if (!sqEl) return;
      const idx = parseInt(sqEl.dataset.idx, 10);
      const p = this.state.board[idx];
      if (p && this.callbacks.onInspectPiece) {
        this.callbacks.onInspectPiece(idx, p, this.state);
      }
    });
  }

  startDrag(e, fromIdx, piece) {
    const def = getPieceDef(piece.type);
    const rect = this.boardEl.getBoundingClientRect();
    const sqSize = rect.width / 8;
    const ghost = document.createElement('div');
    ghost.className = 'drag-ghost';
    ghost.style.width = `${sqSize * 0.96}px`;
    ghost.style.height = `${sqSize * 0.96}px`;
    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;
    ghost.innerHTML = renderPieceSvg(def, piece.color, {
      showBadge: this.showPieceBadges,
      shield: piece.shield,
      ownerRating: this.playerRatings[piece.color]
    });
    document.body.appendChild(ghost);

    this.dragState = {
      pointerId: e.pointerId,
      fromIdx,
      piece,
      ghost,
      startX: e.clientX,
      startY: e.clientY,
      moved: false
    };
    const originWrap = this.boardEl.querySelector(`.square[data-idx="${fromIdx}"] .piece-wrap`);
    if (originWrap) originWrap.classList.add('dragging-origin');
  }

  getEffectivePremovePiece(sqIdx) {
    if (!this.state) return null;
    // Simulate virtual positions of queued premoves so multi-premove chaining works!
    const vBoard = [...this.state.board];
    for (const pm of this.premoveQueue) {
      const p = vBoard[pm.from];
      if (p) {
        vBoard[pm.to] = p;
        vBoard[pm.from] = null;
      }
    }
    return vBoard[sqIdx];
  }

  enqueuePremove(from, to) {
    if (from === to) return;
    if (this.premoveQueue.length >= 4) return;
    this.premoveQueue.push({ from, to });
    this.callbacks.onPremoveChanged && this.callbacks.onPremoveChanged(this.premoveQueue);
    this.renderBoard();
  }

  clearPremoves() {
    this.premoveQueue = [];
    this.callbacks.onPremoveChanged && this.callbacks.onPremoveChanged(this.premoveQueue);
    this.renderBoard();
  }

  popPremove() {
    const first = this.premoveQueue.shift() || null;
    this.callbacks.onPremoveChanged && this.callbacks.onPremoveChanged(this.premoveQueue);
    this.renderBoard();
    return first;
  }

  findLegalMove(fromIdx, toIdx) {
    return this.legalMoves.find(m => m.from === fromIdx && m.to === toIdx) || null;
  }

  setSettings(settings) {
    this.premoveEnabled = settings.premoveEnabled !== false;
    this.showLegalMoves = settings.showLegalMoves !== false;
    this.showCoordinates = settings.showCoordinates !== false;
    this.showPieceBadges = settings.showPieceBadges !== false;
    if (!this.premoveEnabled) this.clearPremoves();
    this.renderBoard();
  }

  setState(state, legalMoves = [], opts = {}) {
    this.state = state;
    this.legalMoves = legalMoves;
    if (opts.perspective) this.perspective = opts.perspective;
    if (opts.playerColors) this.playerColors = opts.playerColors;
    if (opts.playerRatings) this.playerRatings = { ...opts.playerRatings };
    if (opts.canInteract !== undefined) this.canInteract = opts.canInteract;
    this.selectedIdx = null;
    this.renderBoard();
    this.renderArrows();
  }

  flip() {
    this.perspective = this.perspective === 'w' ? 'b' : 'w';
    this.renderBoard();
    this.renderArrows();
  }

  showToast(text, duration = 1800) {
    if (!this.toastEl) return;
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, duration);
  }

  renderBoard() {
    if (!this.state) return;
    const isFlipped = this.perspective === 'b';
    const lastMove = this.state.lastMove;
    const checkKingIdx = isInCheck(this.state, this.state.turn) ? findKing(this.state, this.state.turn) : -1;

    // Map legal target moves for selected piece
    const targetsMap = new Map();
    if (this.selectedIdx !== null && this.playerColors.has(this.state.turn) && this.showLegalMoves) {
      for (const m of this.legalMoves) {
        if (m.from === this.selectedIdx) targetsMap.set(m.to, m);
      }
    }

    // Build premove highlight lookup
    const premoveMap = new Map();
    this.premoveQueue.forEach((pm, i) => {
      premoveMap.set(pm.from, i + 1);
      premoveMap.set(pm.to, i + 1);
    });

    const frag = document.createDocumentFragment();
    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = isFlipped ? 7 - vr : vr;
        const c = isFlipped ? 7 - vc : vc;
        const idx = rcToIdx(r, c);
        const isLight = (r + c) % 2 === 0;

        const sq = document.createElement('div');
        sq.className = `square ${isLight ? 'light' : 'dark'}`;
        sq.dataset.idx = idx;

        if (lastMove && (lastMove.from === idx || lastMove.to === idx)) sq.classList.add('last-move');
        if (this.selectedIdx === idx) sq.classList.add('selected');
        if (premoveMap.has(idx)) sq.classList.add('premove-sq');
        if (checkKingIdx === idx) sq.classList.add('in-check');
        if (this.markedSquares.has(idx)) sq.classList.add(`mark-${this.markedSquares.get(idx)}`);

        if (this.showCoordinates) {
          if (vc === 0) {
            const rankSpan = document.createElement('span');
            rankSpan.className = 'sq-coord rank';
            rankSpan.textContent = String(8 - r);
            sq.appendChild(rankSpan);
          }
          if (vr === 7) {
            const fileSpan = document.createElement('span');
            fileSpan.className = 'sq-coord file';
            fileSpan.textContent = FILES[c];
            sq.appendChild(fileSpan);
          }
        }

        if (premoveMap.has(idx) && this.premoveQueue.length > 1) {
          const b = document.createElement('span');
          b.className = 'premove-badge';
          b.textContent = String(premoveMap.get(idx));
          sq.appendChild(b);
        }

        const piece = this.state.board[idx];
        if (piece) {
          const def = getPieceDef(piece.type);
          const frozen = isPieceFrozen(this.state, r, c, piece);
          const wrap = document.createElement('div');
          wrap.className = 'piece-wrap';
          wrap.innerHTML = renderPieceSvg(def, piece.color, {
            showBadge: this.showPieceBadges,
            shield: piece.shield,
            frozen,
            ownerRating: this.playerRatings[piece.color]
          });
          sq.appendChild(wrap);
        }

        const legalTarget = targetsMap.get(idx);
        if (legalTarget) {
          const hint = document.createElement('div');
          if (legalTarget.type === 'shoot') hint.className = 'hint-shoot';
          else if (legalTarget.type === 'break_shield') hint.className = 'hint-shield';
          else if (legalTarget.type === 'swap') hint.className = 'hint-swap';
          else if (piece || legalTarget.type === 'enpassant' || legalTarget.type === 'longleap' || legalTarget.type === 'locust') {
            hint.className = 'hint-capture';
          } else {
            hint.className = 'hint-dot';
          }
          sq.appendChild(hint);
        }

        frag.appendChild(sq);
      }
    }

    this.boardEl.innerHTML = '';
    this.boardEl.appendChild(frag);
  }

  renderArrows() {
    if (!this.arrowSvgEl) return;
    if (this.arrows.length === 0) {
      this.arrowSvgEl.innerHTML = '';
      return;
    }
    const isFlipped = this.perspective === 'b';
    const center = (idx) => {
      const [r, c] = idxToRC(idx);
      const vr = isFlipped ? 7 - r : r;
      const vc = isFlipped ? 7 - c : c;
      return [vc * 100 + 50, vr * 100 + 50];
    };

    let markup = '';
    for (const a of this.arrows) {
      const [x1, y1] = center(a.from);
      const [x2, y2] = center(a.to);
      const dx = Math.abs(x2 - x1);
      const dy = Math.abs(y2 - y1);

      // L-shaped Knight arrow!
      if ((dx === 200 && dy === 100) || (dx === 100 && dy === 200)) {
        const mx = dx === 200 ? x2 : x1;
        const my = dx === 200 ? y1 : y2;
        const ang = Math.atan2(y2 - my, x2 - mx);
        const ex = x2 - Math.cos(ang) * 26;
        const ey = y2 - Math.sin(ang) * 26;
        markup += `<polyline points="${x1},${y1} ${mx},${my} ${ex},${ey}" fill="none" stroke="${a.color}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>`;
        markup += arrowHead(x2, y2, ang, a.color);
      } else {
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const sx = x1 + Math.cos(ang) * 18;
        const sy = y1 + Math.sin(ang) * 18;
        const ex = x2 - Math.cos(ang) * 26;
        const ey = y2 - Math.sin(ang) * 26;
        markup += `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${a.color}" stroke-width="18" stroke-linecap="round"/>`;
        markup += arrowHead(x2, y2, ang, a.color);
      }
    }
    this.arrowSvgEl.innerHTML = markup;
  }
}

function arrowHead(x, y, ang, color) {
  const size = 34;
  const x1 = x - size * Math.cos(ang - 0.55);
  const y1 = y - size * Math.sin(ang - 0.55);
  const x2 = x - size * Math.cos(ang + 0.55);
  const y2 = y - size * Math.sin(ang + 0.55);
  return `<polygon points="${x},${y} ${x1},${y1} ${x2},${y2}" fill="${color}"/>`;
}

// Reusable 8x8 mini movement diagram renderer (for Inspector + Encyclopedia)
export function renderMiniMovementGrid(pieceId) {
  const previewState = createPiecePreviewState(pieceId);
  const centerIdx = rcToIdx(4, 3);
  const moves = generatePseudoMovesForSquare(previewState, centerIdx, false);
  const moveMap = new Map();
  for (const m of moves) moveMap.set(m.to, m);

  let html = '<div class="mini-pattern-grid">';
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const idx = rcToIdx(r, c);
      const isLight = (r + c) % 2 === 0;
      const p = previewState.board[idx];
      const m = moveMap.get(idx);
      let inner = '';
      if (p) {
        const def = getPieceDef(p.type);
        inner += renderPieceSvg(def, p.color, { showBadge: false, compact: true });
      }
      if (m) {
        if (m.type === 'shoot') inner += '<div class="mini-shoot"></div>';
        else if (p || m.type === 'longleap' || m.type === 'locust' || (m.extraCaptures && m.extraCaptures.length)) {
          inner += '<div class="mini-cap"></div>';
        } else {
          inner += '<div class="mini-dot"></div>';
        }
      }
      html += `<div class="mini-sq ${isLight ? 'light' : 'dark'}">${inner}</div>`;
    }
  }
  html += '</div>';
  return html;
}

export function renderInspectorHtml(piece, state = null, sqIdx = -1) {
  const def = getPieceDef(piece.type || piece.id);
  if (!def) return '<div class="empty-hint">기물 정보를 찾을 수 없습니다.</div>';

  let statusBadges = '';
  if (state && sqIdx >= 0) {
    const [r, c] = idxToRC(sqIdx);
    const frozen = isPieceFrozen(state, r, c, piece);
    const eff = resolveEffectiveInfo(state, r, c, piece);
    if (frozen) statusBadges += `<span class="badge-red">❄️ 빙결됨 (이동 불가)</span> `;
    if (piece.shield > 0) statusBadges += `<span class="badge-green">🛡️ 보호막 ${piece.shield}회</span> `;
    if (piece.rebirthLeft > 0) statusBadges += `<span class="badge-green">🔥 부활 가능</span> `;
    if (eff.note) statusBadges += `<span class="badge-green">✨ ${eff.note}</span> `;
  }

  return `
    <div class="insp-header">
      <div class="insp-svg-box">${renderPieceSvg(def, piece.color || 'w', { showBadge: true, shield: piece.shield || 0 })}</div>
      <div>
        <div style="font-size:16px; font-weight:900;">${def.nameKo} <span class="muted-sm">(${def.nameEn})</span></div>
        <div style="display:flex; gap:6px; margin-top:4px; flex-wrap:wrap;">
          <span class="cost-tag">${def.cost}점</span>
          <span class="badge-muted">${def.betza}</span>
        </div>
      </div>
    </div>
    ${statusBadges ? `<div style="display:flex; gap:6px; flex-wrap:wrap;">${statusBadges}</div>` : ''}
    <div class="setup-card" style="line-height:1.55; font-size:13px;">${def.descKo}</div>
    <div>
      <div class="field-label"><span>행마 미리보기 (d4 기준)</span><span class="muted-sm">초록: 이동 · 빨강: 포획 · 주황: 사격</span></div>
      ${renderMiniMovementGrid(def.id)}
    </div>
  `;
}
