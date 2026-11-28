import { getPieceDef, DECK_SLOT_ORDER, STANDARD_DECK_SLOTS } from '../pieces/piecesIndex.js';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export function rcToIdx(r, c) { return r * 8 + c; }
export function idxToRC(i) { return [i >> 3, i & 7]; }
export function inBounds(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
export function sqToIdx(sq) {
  const c = FILES.indexOf(sq[0]);
  const r = 8 - parseInt(sq[1], 10);
  return rcToIdx(r, c);
}
export function idxToSq(i) {
  const [r, c] = idxToRC(i);
  return FILES[c] + (8 - r);
}
export function oppColor(color) { return color === 'w' ? 'b' : 'w'; }

const ROSE_RING = [
  [1, 2], [2, 1], [2, -1], [1, -2],
  [-1, -2], [-2, -1], [-2, 1], [-1, 2]
];

const ADJ8 = [
  [-1,-1], [-1,0], [-1,1],
  [0,-1],          [0,1],
  [1,-1],  [1,0],  [1,1]
];

const ORTHO4 = [[-1,0], [1,0], [0,-1], [0,1]];

function makePieceInstance(type, color) {
  const def = getPieceDef(type);
  const rules = def ? def.rules : {};
  return {
    type,
    color,
    moved: false,
    shield: rules.shield || 0,
    rebirthLeft: rules.rebirth || 0,
    absorbedType: null
  };
}

function buildPromotionPool(slots) {
  const pool = new Set(['queen', 'rook', 'bishop', 'knight']);
  if (slots) {
    for (const sq of DECK_SLOT_ORDER) {
      const pid = slots[sq];
      if (!pid || pid === 'king') continue;
      const def = getPieceDef(pid);
      if (def && def.cost >= 3 && def.cost <= 9 && !def.rules?.pawn?.promotable) {
        pool.add(pid);
      }
    }
  }
  return Array.from(pool).sort((a, b) => (getPieceDef(b)?.cost || 0) - (getPieceDef(a)?.cost || 0)).slice(0, 8);
}

export function createGameFromDecks(whiteDeckSlots = STANDARD_DECK_SLOTS, blackDeckSlots = STANDARD_DECK_SLOTS) {
  const board = new Array(64).fill(null);

  const wSlots = { ...whiteDeckSlots, e1: 'king' };
  const bSlots = { ...blackDeckSlots, e1: 'king' };

  for (const sq of DECK_SLOT_ORDER) {
    const wPid = wSlots[sq];
    if (wPid && getPieceDef(wPid)) {
      board[sqToIdx(sq)] = makePieceInstance(wPid, 'w');
    }
    const bPid = bSlots[sq];
    if (bPid && getPieceDef(bPid)) {
      // Mirror rank 1 -> rank 8, rank 2 -> rank 7 (preserving file a..h so e8 faces e1, d8 faces d1)
      const file = sq[0];
      const rank = sq[1] === '1' ? '8' : '7';
      board[sqToIdx(file + rank)] = makePieceInstance(bPid, 'b');
    }
  }

  const state = {
    board,
    turn: 'w',
    enPassantSq: null,
    enPassantPawnSq: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    lastMove: null,
    lastMovedPieceType: { w: null, b: null },
    captured: { w: [], b: [] }, // pieces captured BY w / BY b
    promotionPool: {
      w: buildPromotionPool(wSlots),
      b: buildPromotionPool(bSlots)
    },
    positionCounts: {},
    status: 'playing', // 'playing' | 'checkmate' | 'stalemate' | 'draw_50' | 'draw_rep' | 'draw_material'
    winner: null,
    history: []
  };

  const hash = computePositionHash(state);
  state.positionCounts[hash] = 1;
  return state;
}

export function cloneState(state, keepHistory = false) {
  const board = new Array(64);
  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    board[i] = p ? { ...p } : null;
  }
  return {
    board,
    turn: state.turn,
    enPassantSq: state.enPassantSq,
    enPassantPawnSq: state.enPassantPawnSq,
    halfMoveClock: state.halfMoveClock,
    fullMoveNumber: state.fullMoveNumber,
    lastMove: state.lastMove ? { ...state.lastMove } : null,
    lastMovedPieceType: { ...state.lastMovedPieceType },
    captured: { w: [...state.captured.w], b: [...state.captured.b] },
    promotionPool: state.promotionPool,
    positionCounts: keepHistory ? { ...state.positionCounts } : state.positionCounts,
    status: state.status,
    winner: state.winner,
    history: keepHistory ? [...state.history] : []
  };
}

export function computePositionHash(state) {
  let s = state.turn + '|';
  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (p) s += `${i}:${p.color}${p.type}${p.shield ? 's' : ''}${p.absorbedType ? '+' + p.absorbedType : ''},`;
  }
  if (state.enPassantSq !== null) s += `|ep${state.enPassantSq}`;
  return s;
}

export function findKing(state, color) {
  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (p && p.color === color && p.type === 'king') return i;
  }
  return -1;
}

export function isPieceFrozen(state, r, c, piece) {
  if (!piece) return false;
  const opp = oppColor(piece.color);
  const myDef = getPieceDef(piece.type);
  const myCost = myDef ? myDef.cost : 0;

  for (const [dr, dc] of ADJ8) {
    const nr = r + dr;
    const nc = c + dc;
    if (!inBounds(nr, nc)) continue;
    const adj = state.board[rcToIdx(nr, nc)];
    if (!adj || adj.color !== opp) continue;
    const adjDef = getPieceDef(adj.type);
    const imm = adjDef?.rules?.immobilizer;
    if (imm === 'all') return true;
    if (imm === 'minor' && piece.type !== 'king' && myCost <= 2) return true;
  }
  return false;
}

function mergeRules(r1, r2) {
  return {
    leaps: [...(r1.leaps || []), ...(r2.leaps || [])],
    slides: [...(r1.slides || []), ...(r2.slides || [])],
    bentSlides: [...(r1.bentSlides || []), ...(r2.bentSlides || [])],
    lameLeaps: [...(r1.lameLeaps || []), ...(r2.lameLeaps || [])],
    hoppers: [...(r1.hoppers || []), ...(r2.hoppers || [])],
    rangedShots: [...(r1.rangedShots || []), ...(r2.rangedShots || [])],
    rose: !!(r1.rose || r2.rose),
    withdrawer: !!(r1.withdrawer || r2.withdrawer),
    coordinator: !!(r1.coordinator || r2.coordinator),
    pincer: !!(r1.pincer || r2.pincer),
    swapper: !!(r1.swapper || r2.swapper),
    vampire: !!(r1.vampire || r2.vampire)
  };
}

export function resolveEffectiveInfo(state, r, c, piece) {
  const baseDef = getPieceDef(piece.type);
  if (!baseDef) return { rules: {}, note: null };
  const baseRules = baseDef.rules || {};

  if (baseRules.joker) {
    const opp = oppColor(piece.color);
    const lastId = state.lastMovedPieceType[opp];
    const targetId = (lastId && lastId !== 'joker' && lastId !== 'mimic' && lastId !== 'king') ? lastId : 'centaur';
    const copyDef = getPieceDef(targetId) || getPieceDef('centaur');
    return { rules: copyDef.rules || {}, note: `복제 중: ${copyDef.nameKo}` };
  }

  if (baseRules.mimic) {
    let bestDef = null;
    for (const [dr, dc] of ADJ8) {
      const nr = r + dr;
      const nc = c + dc;
      if (!inBounds(nr, nc)) continue;
      const adj = state.board[rcToIdx(nr, nc)];
      if (!adj) continue;
      if (adj.type === 'mimic' || adj.type === 'joker' || adj.type === 'king') continue;
      const d = getPieceDef(adj.type);
      if (d && (!bestDef || d.cost > bestDef.cost)) bestDef = d;
    }
    const copyDef = bestDef || getPieceDef('dragon_horse');
    return { rules: copyDef.rules || {}, note: `모방 중: ${copyDef.nameKo}` };
  }

  if (baseRules.vampire && piece.absorbedType) {
    const absDef = getPieceDef(piece.absorbedType);
    if (absDef && absDef.rules) {
      return { rules: mergeRules(baseRules, absDef.rules), note: `흡수됨: ${absDef.nameKo}` };
    }
  }

  return { rules: baseRules, note: null };
}

function attachExoticCaptures(state, piece, fromIdx, toIdx, rules) {
  const extras = [];
  const opp = oppColor(piece.color);
  const [fr, fc] = idxToRC(fromIdx);
  const [tr, tc] = idxToRC(toIdx);

  if (rules.withdrawer) {
    const stepR = Math.sign(tr - fr);
    const stepC = Math.sign(tc - fc);
    const br = fr - stepR;
    const bc = fc - stepC;
    if (inBounds(br, bc)) {
      const behind = state.board[rcToIdx(br, bc)];
      if (behind && behind.color === opp) {
        extras.push(rcToIdx(br, bc));
      }
    }
  }

  if (rules.coordinator) {
    const kingIdx = findKing(state, piece.color);
    if (kingIdx >= 0) {
      const [kr, kc] = idxToRC(kingIdx);
      const cands = [rcToIdx(tr, kc), rcToIdx(kr, tc)];
      for (const ci of cands) {
        if (ci === toIdx || ci === kingIdx) continue;
        const t = state.board[ci];
        if (t && t.color === opp && !extras.includes(ci)) {
          extras.push(ci);
        }
      }
    }
  }

  if (rules.pincer) {
    for (const [dr, dc] of ORTHO4) {
      const er = tr + dr;
      const ec = tc + dc;
      const ar = tr + dr * 2;
      const ac = tc + dc * 2;
      if (!inBounds(ar, ac)) continue;
      const enemyIdx = rcToIdx(er, ec);
      const allyIdx = rcToIdx(ar, ac);
      const enemy = state.board[enemyIdx];
      const ally = state.board[allyIdx];
      if (enemy && enemy.color === opp && ally && ally.color === piece.color && allyIdx !== fromIdx) {
        if (!extras.includes(enemyIdx)) extras.push(enemyIdx);
      }
    }
  }

  return extras;
}

export function generatePseudoMovesForSquare(state, fromIdx, includeCastling = true) {
  const piece = state.board[fromIdx];
  if (!piece) return [];
  const [r, c] = idxToRC(fromIdx);
  if (isPieceFrozen(state, r, c, piece)) return [];

  const { rules } = resolveEffectiveInfo(state, r, c, piece);
  const color = piece.color;
  const opp = oppColor(color);
  const fSign = color === 'w' ? -1 : 1;
  const moves = [];
  const seen = new Set();

  const pushMove = (toIdx, type, capturedIdx = null) => {
    const key = `${toIdx}_${type}_${capturedIdx ?? -1}`;
    if (seen.has(key)) return;
    seen.add(key);

    const m = { from: fromIdx, to: toIdx, type };
    if (capturedIdx !== null) m.capturedIdx = capturedIdx;

    if (type === 'move' && (rules.withdrawer || rules.coordinator || rules.pincer)) {
      const extras = attachExoticCaptures(state, piece, fromIdx, toIdx, rules);
      if (extras.length > 0) m.extraCaptures = extras;
    }

    // Promotion flag
    const toRow = toIdx >> 3;
    const promoRow = color === 'w' ? 0 : 7;
    if (rules.pawn?.promotable && toRow === promoRow && type !== 'break_shield' && type !== 'shoot') {
      m.needsPromotion = true;
    }

    moves.push(m);
  };

  const tryTarget = (nr, nc, mode) => {
    if (!inBounds(nr, nc)) return 'oob';
    const ti = rcToIdx(nr, nc);
    const target = state.board[ti];
    if (!target) {
      if (mode !== 'c') pushMove(ti, 'move');
      return 'empty';
    }
    if (target.color === opp) {
      if (mode !== 'm') {
        pushMove(ti, target.shield > 0 ? 'break_shield' : 'capture', ti);
      }
      return 'enemy';
    }
    return 'ally';
  };

  // 1. Leaps
  if (rules.leaps) {
    for (const leap of rules.leaps) {
      const dx = leap[0];
      const df = leap[1];
      const mode = leap[2] || 'mc';
      tryTarget(r + df * fSign, c + dx, mode);
    }
  }

  // 2. Slides & Riders
  if (rules.slides) {
    for (const sl of rules.slides) {
      const dx = sl[0];
      const df = sl[1];
      const maxDist = sl[2] || 7;
      const mode = sl[3] || 'mc';
      for (let step = 1; step <= maxDist; step++) {
        const res = tryTarget(r + df * fSign * step, c + dx * step, mode);
        if (res !== 'empty') break;
      }
    }
  }

  // 3. Bent Slides (Gryphon, Aanca, Rhino)
  if (rules.bentSlides) {
    for (const bs of rules.bentSlides) {
      const r1 = r + bs.first[1] * fSign;
      const c1 = c + bs.first[0];
      const res1 = tryTarget(r1, c1, 'mc');
      if (res1 === 'empty') {
        const maxD = bs.maxDist || 7;
        for (const [dx2, df2] of bs.then) {
          for (let step = 1; step <= maxD; step++) {
            const res2 = tryTarget(r1 + df2 * fSign * step, c1 + dx2 * step, 'mc');
            if (res2 !== 'empty') break;
          }
        }
      }
    }
  }

  // 4. Lame Leaps (Mao, Moa, Xiangqi Elephant)
  if (rules.lameLeaps) {
    for (const ll of rules.lameLeaps) {
      const br = r + ll.block[1] * fSign;
      const bc = c + ll.block[0];
      if (!inBounds(br, bc) || state.board[rcToIdx(br, bc)] !== null) continue;
      tryTarget(r + ll.to[1] * fSign, c + ll.to[0], 'mc');
    }
  }

  // 5. Rose (Circular Knight Orbit)
  if (rules.rose) {
    for (let startIdx = 0; startIdx < 8; startIdx++) {
      for (const dir of [1, -1]) {
        let cr = r;
        let cc = c;
        for (let step = 0; step < 7; step++) {
          const [dx, df] = ROSE_RING[(startIdx + dir * step + 16) % 8];
          cr += df * fSign;
          cc += dx;
          const res = tryTarget(cr, cc, 'mc');
          if (res !== 'empty') break;
        }
      }
    }
  }

  // 6. Hoppers (Cannon, Vao, Leo, Grasshopper, Kangaroo, Siege Cannon, Locust, Long Leaper, Nighthopper)
  if (rules.hoppers) {
    for (const h of rules.hoppers) {
      const screens = h.screens || [1];
      const maxScreen = Math.max(...screens);
      for (const [dx, df] of h.dirs) {
        const dr = df * fSign;
        if (h.land === 'nighthopper') {
          const mr = r + dr;
          const mc = c + dx;
          if (inBounds(mr, mc) && state.board[rcToIdx(mr, mc)] !== null) {
            tryTarget(r + dr * 2, c + dx * 2, 'mc');
          }
          continue;
        }

        let screensSeen = 0;
        let firstEnemyIdx = -1;
        for (let step = 1; step <= 7; step++) {
          const nr = r + dr * step;
          const nc = c + dx * step;
          if (!inBounds(nr, nc)) break;
          const ti = rcToIdx(nr, nc);
          const cell = state.board[ti];

          if (h.land === 'locust') {
            if (cell) {
              if (cell.color === opp) {
                const br = nr + dr;
                const bc = nc + dx;
                if (inBounds(br, bc) && state.board[rcToIdx(br, bc)] === null) {
                  pushMove(rcToIdx(br, bc), 'locust', ti);
                }
              }
              break;
            }
          } else if (h.land === 'longleaper') {
            if (firstEnemyIdx === -1) {
              if (cell) {
                if (cell.color === opp) firstEnemyIdx = ti;
                else break;
              }
            } else {
              if (cell) break;
              pushMove(ti, 'longleap', firstEnemyIdx);
            }
          } else if (h.land === 'immediate_mc') {
            if (cell) {
              screensSeen++;
              if (screens.includes(screensSeen)) {
                tryTarget(nr + dr, nc + dx, 'mc');
              }
              if (screensSeen >= maxScreen) break;
            }
          } else if (h.land === 'any_capture') {
            if (cell) {
              if (screens.includes(screensSeen) && cell.color === opp) {
                pushMove(ti, cell.shield > 0 ? 'break_shield' : 'capture', ti);
              }
              screensSeen++;
              if (screensSeen > maxScreen) break;
            }
          }
        }
      }
    }
  }

  // 7. Ranged Shots (Bowman, Catapult)
  if (rules.rangedShots) {
    for (const [dx, df] of rules.rangedShots) {
      const nr = r + df * fSign;
      const nc = c + dx;
      if (!inBounds(nr, nc)) continue;
      const ti = rcToIdx(nr, nc);
      const target = state.board[ti];
      if (target && target.color === opp) {
        pushMove(ti, target.shield > 0 ? 'break_shield' : 'shoot', ti);
      }
    }
  }

  // 8. Pawn special moves
  if (rules.pawn) {
    const startRow = color === 'w' ? 6 : 1;
    const canDouble = rules.pawn.alwaysDouble || (rules.pawn.doubleStep && !piece.moved && r === startRow);
    if (canDouble) {
      const r1 = r + fSign;
      const r2 = r + 2 * fSign;
      if (inBounds(r2, c) && state.board[rcToIdx(r1, c)] === null && state.board[rcToIdx(r2, c)] === null) {
        pushMove(rcToIdx(r2, c), 'move');
      }
    }
    if (rules.pawn.berolinaDouble && !piece.moved && r === startRow) {
      for (const dx of [-1, 1]) {
        const r1 = r + fSign, c1 = c + dx;
        const r2 = r + 2 * fSign, c2 = c + 2 * dx;
        if (inBounds(r2, c2) && state.board[rcToIdx(r1, c1)] === null && state.board[rcToIdx(r2, c2)] === null) {
          pushMove(rcToIdx(r2, c2), 'move');
        }
      }
    }
    if (rules.pawn.enPassant && state.enPassantSq !== null) {
      const [epr, epc] = idxToRC(state.enPassantSq);
      if (epr === r + fSign && Math.abs(epc - c) === 1) {
        pushMove(state.enPassantSq, 'enpassant', state.enPassantPawnSq);
      }
    }
    if (rules.pawn.soldierRiver) {
      const crossed = (color === 'w' && r <= 3) || (color === 'b' && r >= 4);
      if (crossed) {
        tryTarget(r, c - 1, 'mc');
        tryTarget(r, c + 1, 'mc');
      }
    }
  }

  // 9. Swapper (Arcane Warper)
  if (rules.swapper) {
    for (let i = 0; i < 64; i++) {
      if (i === fromIdx) continue;
      const ally = state.board[i];
      if (ally && ally.color === color && ally.type !== 'king' && ally.type !== 'warper') {
        pushMove(i, 'swap');
      }
    }
  }

  // 10. Castling (King with unmoved back-rank canCastle piece at h1/a1)
  if (includeCastling && piece.type === 'king' && !piece.moved && c === 4) {
    const homeRow = color === 'w' ? 7 : 0;
    if (r === homeRow) {
      const kRook = state.board[rcToIdx(homeRow, 7)];
      if (kRook && kRook.color === color && !kRook.moved && getPieceDef(kRook.type)?.rules?.canCastle) {
        if (state.board[rcToIdx(homeRow, 5)] === null && state.board[rcToIdx(homeRow, 6)] === null) {
          pushMove(rcToIdx(homeRow, 6), 'castle_k');
        }
      }
      const qRook = state.board[rcToIdx(homeRow, 0)];
      if (qRook && qRook.color === color && !qRook.moved && getPieceDef(qRook.type)?.rules?.canCastle) {
        if (state.board[rcToIdx(homeRow, 1)] === null && state.board[rcToIdx(homeRow, 2)] === null && state.board[rcToIdx(homeRow, 3)] === null) {
          pushMove(rcToIdx(homeRow, 2), 'castle_q');
        }
      }
    }
  }

  return moves;
}

export function isSquareAttackedBy(state, targetIdx, attackerColor) {
  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (!p || p.color !== attackerColor) continue;
    const pm = generatePseudoMovesForSquare(state, i, false);
    for (let j = 0; j < pm.length; j++) {
      const m = pm[j];
      if (m.capturedIdx === targetIdx) return true;
      if (m.extraCaptures && m.extraCaptures.includes(targetIdx)) return true;
      if ((m.type === 'capture' || m.type === 'break_shield' || m.type === 'shoot') && m.to === targetIdx) return true;
    }
  }
  return false;
}

export function isInCheck(state, color) {
  const kIdx = findKing(state, color);
  if (kIdx < 0) return true;
  return isSquareAttackedBy(state, kIdx, oppColor(color));
}

function respawnPhoenix(board, piece) {
  const homeRow = piece.color === 'w' ? 7 : 0;
  // Find empty square on home rank (preferring closer to center)
  const order = [3, 5, 2, 6, 1, 7, 0, 4];
  for (const col of order) {
    const idx = rcToIdx(homeRow, col);
    if (board[idx] === null) {
      board[idx] = { ...piece, rebirthLeft: 0, moved: true };
      return idx;
    }
  }
  return -1;
}

export function applyMove(state, move, trackHistory = false) {
  const next = cloneState(state, trackHistory);
  const board = next.board;
  const piece = board[move.from];
  if (!piece) return next;

  const color = piece.color;
  const opp = oppColor(color);
  const def = getPieceDef(piece.type);
  const removedTypes = [];
  let didCapture = false;
  let rebirthSq = -1;

  const removePieceAt = (sqIdx, allowRebirth = true) => {
    const victim = board[sqIdx];
    if (!victim) return null;
    if (victim.shield > 0) {
      victim.shield -= 1;
      return { shielded: true, victim };
    }
    board[sqIdx] = null;
    didCapture = true;
    removedTypes.push(victim.type);
    if (allowRebirth && victim.rebirthLeft > 0) {
      rebirthSq = respawnPhoenix(board, victim);
    }
    return { shielded: false, victim };
  };

  next.enPassantSq = null;
  next.enPassantPawnSq = null;

  if (move.type === 'break_shield') {
    const target = board[move.to];
    if (target && target.shield > 0) {
      target.shield -= 1;
    }
    piece.moved = true;
  } else if (move.type === 'shoot') {
    removePieceAt(move.to);
    piece.moved = true;
  } else if (move.type === 'swap') {
    const ally = board[move.to];
    board[move.to] = piece;
    board[move.from] = ally;
    piece.moved = true;
    if (ally) ally.moved = true;
  } else if (move.type === 'castle_k') {
    const r = move.from >> 3;
    const rookIdx = rcToIdx(r, 7);
    const rook = board[rookIdx];
    board[move.from] = null;
    board[rookIdx] = null;
    board[rcToIdx(r, 6)] = piece;
    board[rcToIdx(r, 5)] = rook;
    piece.moved = true;
    if (rook) rook.moved = true;
  } else if (move.type === 'castle_q') {
    const r = move.from >> 3;
    const rookIdx = rcToIdx(r, 0);
    const rook = board[rookIdx];
    board[move.from] = null;
    board[rookIdx] = null;
    board[rcToIdx(r, 2)] = piece;
    board[rcToIdx(r, 3)] = rook;
    piece.moved = true;
    if (rook) rook.moved = true;
  } else if (move.type === 'enpassant') {
    removePieceAt(move.capturedIdx);
    board[move.from] = null;
    board[move.to] = piece;
    piece.moved = true;
  } else if (move.type === 'longleap' || move.type === 'locust') {
    removePieceAt(move.capturedIdx);
    board[move.from] = null;
    board[move.to] = piece;
    piece.moved = true;
  } else {
    // Standard move or capture
    const targetBefore = board[move.to];
    let victimRes = null;
    if (targetBefore && targetBefore.color === opp) {
      victimRes = removePieceAt(move.to);
    }

    board[move.from] = null;

    // Explosive check (Petard capturing or being captured by non-royal)
    const attackerExplosive = !!def?.rules?.explosive;
    const victimExplosive = !!(victimRes && !victimRes.shielded && getPieceDef(victimRes.victim.type)?.rules?.explosive);
    if (victimRes && !victimRes.shielded && (attackerExplosive || victimExplosive) && piece.type !== 'king' && victimRes.victim.type !== 'king') {
      // Both destroyed!
      next.captured[opp].push(piece.type);
    } else {
      board[move.to] = piece;
      piece.moved = true;

      // Vampire absorption
      if (def?.rules?.vampire && victimRes && !victimRes.shielded && victimRes.victim.type !== 'king') {
        const vDef = getPieceDef(victimRes.victim.type);
        const curAbsDef = piece.absorbedType ? getPieceDef(piece.absorbedType) : null;
        if (vDef && (!curAbsDef || vDef.cost >= curAbsDef.cost)) {
          piece.absorbedType = vDef.id;
        }
      }

      // En Passant setup for 2-square vertical pawn advance
      const [fr, fc] = idxToRC(move.from);
      const [tr, tc] = idxToRC(move.to);
      if (def?.rules?.pawn?.enPassant && fc === tc && Math.abs(tr - fr) === 2) {
        next.enPassantSq = rcToIdx((fr + tr) >> 1, fc);
        next.enPassantPawnSq = move.to;
      }

      // Promotion
      if (move.needsPromotion || move.promotion) {
        const promoType = move.promotion || (next.promotionPool[color]?.[0]) || 'queen';
        const promoDef = getPieceDef(promoType);
        if (promoDef) {
          piece.type = promoType;
          piece.shield = promoDef.rules?.shield || 0;
          piece.rebirthLeft = promoDef.rules?.rebirth || 0;
        }
      }
    }

    // Extra Baroque captures (withdrawer, coordinator, pincer)
    if (move.extraCaptures && move.extraCaptures.length > 0) {
      for (const ei of move.extraCaptures) {
        removePieceAt(ei);
      }
    }
  }

  for (const t of removedTypes) {
    next.captured[color].push(t);
  }

  next.lastMovedPieceType[color] = piece.type;
  next.lastMove = {
    from: move.from,
    to: move.to,
    type: move.type,
    pieceType: piece.type,
    capturedTypes: removedTypes,
    promotion: move.promotion || null,
    rebirthSq
  };

  if (didCapture || def?.category === 'pawn') next.halfMoveClock = 0;
  else next.halfMoveClock += 1;

  if (color === 'b') next.fullMoveNumber += 1;
  next.turn = opp;

  if (trackHistory) {
    const san = formatMoveNotation(state, move, piece.type, removedTypes.length > 0);
    next.lastMove.san = san;
    next.history.push({ ...next.lastMove, color });
    const h = computePositionHash(next);
    next.positionCounts[h] = (next.positionCounts[h] || 0) + 1;
    evaluateTerminalStatus(next);
  }

  return next;
}

export function getLegalMoves(state, forColor = state.turn) {
  const legal = [];
  const opp = oppColor(forColor);
  const inCheckNow = isInCheck(state, forColor);

  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (!p || p.color !== forColor) continue;
    const pseudo = generatePseudoMovesForSquare(state, i, true);
    for (let j = 0; j < pseudo.length; j++) {
      const m = pseudo[j];

      // Castling check-through validation
      if (m.type === 'castle_k' || m.type === 'castle_q') {
        if (inCheckNow) continue;
        const r = i >> 3;
        const passCol = m.type === 'castle_k' ? 5 : 3;
        if (isSquareAttackedBy(state, rcToIdx(r, passCol), opp)) continue;
      }

      const sim = applyMove(state, m, false);
      const myKingIdx = findKing(sim, forColor);
      if (myKingIdx < 0) continue;
      if (isSquareAttackedBy(sim, myKingIdx, opp)) continue;

      legal.push(m);
    }
  }
  return legal;
}

export function evaluateTerminalStatus(state) {
  const legal = getLegalMoves(state, state.turn);
  if (legal.length === 0) {
    if (isInCheck(state, state.turn)) {
      state.status = 'checkmate';
      state.winner = oppColor(state.turn);
    } else {
      state.status = 'stalemate';
      state.winner = 'draw';
    }
    return state.status;
  }

  // Bare kings insufficient material check
  let nonKings = 0;
  for (let i = 0; i < 64; i++) {
    if (state.board[i] && state.board[i].type !== 'king') nonKings++;
  }
  if (nonKings === 0) {
    state.status = 'draw_material';
    state.winner = 'draw';
    return state.status;
  }

  if (state.halfMoveClock >= 100) {
    state.status = 'draw_50';
    state.winner = 'draw';
    return state.status;
  }

  const h = computePositionHash(state);
  if ((state.positionCounts[h] || 0) >= 3) {
    state.status = 'draw_rep';
    state.winner = 'draw';
    return state.status;
  }

  state.status = 'playing';
  state.winner = null;
  return 'playing';
}

export function formatMoveNotation(state, move, pieceType, isCapture) {
  if (move.type === 'castle_k') return 'O-O';
  if (move.type === 'castle_q') return 'O-O-O';
  const def = getPieceDef(pieceType);
  const sym = def?.category === 'pawn' ? '' : (def?.symbol || '?');
  const fromSq = idxToSq(move.from);
  const toSq = idxToSq(move.to);
  if (move.type === 'shoot') return `${sym}${fromSq}⌖${toSq}`;
  if (move.type === 'swap') return `${sym}${fromSq}⇄${toSq}`;
  if (move.type === 'break_shield') return `${sym}${fromSq}⚡${toSq}`;
  const sep = isCapture ? 'x' : '-';
  const promo = move.promotion ? `=${getPieceDef(move.promotion)?.symbol || 'Q'}` : '';
  return `${sym}${fromSq}${sep}${toSq}${promo}`;
}

export function getMaterialSummary(state) {
  let wScore = 0;
  let bScore = 0;
  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (!p) continue;
    const cost = getPieceDef(p.type)?.cost || 0;
    if (p.color === 'w') wScore += cost;
    else bScore += cost;
  }
  return { wScore, bScore, diff: wScore - bScore };
}

// Create an interactive 8x8 demo state for Encyclopedia & Piece Inspector movement preview
export function createPiecePreviewState(pieceId) {
  const board = new Array(64).fill(null);
  const centerIdx = rcToIdx(4, 3); // d4
  board[centerIdx] = makePieceInstance(pieceId, 'w');
  // Place friendly king safely at a1 and enemy king at h8
  if (pieceId !== 'king') {
    board[rcToIdx(7, 0)] = makePieceInstance('king', 'w');
  }
  board[rcToIdx(0, 7)] = makePieceInstance('king', 'b');

  // Strategic targets/screens so hoppers, cannons, locusts, withdrawers, bowmen, pincers show moves!
  const def = getPieceDef(pieceId);
  const rules = def?.rules || {};

  if (rules.hoppers || rules.withdrawer || rules.pincer || rules.rangedShots || rules.swapper || rules.mimic) {
    // Place screens/targets around d4
    const dummyCoords = [
      [4, 5, 'b', 'pawn'], [2, 3, 'b', 'pawn'], [2, 5, 'b', 'pawn'],
      [4, 1, 'b', 'pawn'], [6, 3, 'b', 'pawn'], [6, 5, 'b', 'pawn'],
      [4, 4, 'w', 'pawn'], [3, 3, 'b', 'pawn'], [4, 2, 'b', 'pawn'],
      [4, 6, 'b', 'rook'], [1, 3, 'b', 'rook'], [1, 6, 'b', 'bishop'],
      [5, 4, 'b', 'knight']
    ];
    for (const [r, c, col, t] of dummyCoords) {
      const i = rcToIdx(r, c);
      if (board[i] === null) board[i] = makePieceInstance(t, col);
    }
  } else if (def?.category === 'pawn') {
    board[rcToIdx(3, 2)] = makePieceInstance('pawn', 'b');
    board[rcToIdx(3, 4)] = makePieceInstance('pawn', 'b');
    board[rcToIdx(2, 3)] = makePieceInstance('pawn', 'b');
    board[rcToIdx(2, 2)] = makePieceInstance('pawn', 'b');
    board[rcToIdx(2, 4)] = makePieceInstance('pawn', 'b');
  } else {
    // A couple of enemy pawns to demonstrate capture/blocking
    board[rcToIdx(2, 5)] = makePieceInstance('pawn', 'b');
    board[rcToIdx(4, 6)] = makePieceInstance('pawn', 'b');
  }

  return {
    board,
    turn: 'w',
    enPassantSq: null,
    enPassantPawnSq: null,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    lastMove: null,
    lastMovedPieceType: { w: null, b: 'queen' },
    captured: { w: [], b: [] },
    promotionPool: { w: ['queen', 'rook', 'bishop', 'knight'], b: ['queen', 'rook', 'bishop', 'knight'] },
    positionCounts: {},
    status: 'playing',
    winner: null,
    history: []
  };
}
