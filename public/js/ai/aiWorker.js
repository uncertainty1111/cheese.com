// Non-blocking Web Worker Alpha-Beta + Quiescence Fairy Chess AI Engine
import { getPieceDef } from '../pieces/piecesIndex.js';
import {
  getLegalMoves,
  applyMove,
  isInCheck,
  oppColor,
  idxToRC
} from '../engine/chessEngine.js';

const INF = 999999;

// Center-weighted positional bonus (8x8)
const CENTER_BONUS = [
   0,  4,  8, 10, 10,  8,  4,  0,
   4, 10, 16, 18, 18, 16, 10,  4,
   8, 16, 24, 28, 28, 24, 16,  8,
  10, 18, 28, 36, 36, 28, 18, 10,
  10, 18, 28, 36, 36, 28, 18, 10,
   8, 16, 24, 28, 28, 24, 16,  8,
   4, 10, 16, 18, 18, 16, 10,  4,
   0,  4,  8, 10, 10,  8,  4,  0
];

function evaluateBoard(state) {
  let score = 0;
  for (let i = 0; i < 64; i++) {
    const p = state.board[i];
    if (!p) continue;
    const def = getPieceDef(p.type);
    if (!def) continue;

    let val = p.type === 'king' ? 0 : def.cost * 100;
    if (p.shield > 0) val += 85;
    if (p.rebirthLeft > 0) val += 140;
    if (p.absorbedType) {
      val += (getPieceDef(p.absorbedType)?.cost || 0) * 35;
    }

    const [r, c] = idxToRC(i);
    if (p.type === 'king') {
      // Encourage king safety on back rank early/midgame
      const homeRow = p.color === 'w' ? 7 : 0;
      val += (r === homeRow ? 22 : -14);
      if (c === 6 || c === 2 || c === 1) val += 18;
    } else if (def.category === 'pawn') {
      // Reward pawn advancement
      const adv = p.color === 'w' ? (6 - r) : (r - 1);
      val += adv * 14 + (c >= 2 && c <= 5 ? 8 : 0);
    } else {
      val += CENTER_BONUS[i];
      // Slight encouragement to develop off back rank
      const backRow = p.color === 'w' ? 7 : 0;
      if (r !== backRow) val += 12;
    }

    score += (p.color === 'w' ? val : -val);
  }
  return score;
}

function scoreMoveOrder(state, move) {
  let s = 0;
  const attacker = state.board[move.from];
  const aCost = attacker ? (getPieceDef(attacker.type)?.cost || 1) : 1;

  if (move.capturedIdx !== undefined && move.capturedIdx !== null) {
    const victim = state.board[move.capturedIdx];
    const vCost = victim ? (victim.type === 'king' ? 100 : (getPieceDef(victim.type)?.cost || 1)) : 1;
    s += 1000 + vCost * 50 - aCost * 5;
  }
  if (move.type === 'shoot') s += 1200;
  if (move.type === 'break_shield') s += 400;
  if (move.extraCaptures && move.extraCaptures.length > 0) {
    s += 950 * move.extraCaptures.length;
  }
  if (move.needsPromotion) s += 850;
  if (move.type === 'castle_k' || move.type === 'castle_q') s += 160;
  s += CENTER_BONUS[move.to];
  return s;
}

let nodesSearched = 0;
let searchDeadline = 0;

function quiescence(state, alpha, beta, qDepth) {
  nodesSearched++;
  const color = state.turn;
  const standPat = evaluateBoard(state) * (color === 'w' ? 1 : -1);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  if (qDepth <= 0 || performance.now() > searchDeadline) return alpha;

  const legal = getLegalMoves(state, color);
  const tactical = [];
  for (let i = 0; i < legal.length; i++) {
    const m = legal[i];
    if (m.capturedIdx !== undefined || m.type === 'shoot' || m.type === 'break_shield' || (m.extraCaptures && m.extraCaptures.length > 0) || m.needsPromotion) {
      tactical.push(m);
    }
  }
  if (tactical.length === 0) return alpha;

  tactical.sort((a, b) => scoreMoveOrder(state, b) - scoreMoveOrder(state, a));
  const limit = Math.min(tactical.length, 10);

  for (let i = 0; i < limit; i++) {
    const m = tactical[i];
    if (m.needsPromotion && !m.promotion) {
      m.promotion = state.promotionPool[color]?.[0] || 'queen';
    }
    const next = applyMove(state, m, false);
    const val = -quiescence(next, -beta, -alpha, qDepth - 1);
    if (val >= beta) return beta;
    if (val > alpha) alpha = val;
  }
  return alpha;
}

function negamax(state, depth, alpha, beta, ply) {
  nodesSearched++;
  const color = state.turn;
  const legal = getLegalMoves(state, color);

  if (legal.length === 0) {
    if (isInCheck(state, color)) {
      return -(INF - ply * 10);
    }
    return 0; // Stalemate
  }

  if (depth <= 0 || performance.now() > searchDeadline) {
    return quiescence(state, alpha, beta, 2);
  }

  legal.sort((a, b) => scoreMoveOrder(state, b) - scoreMoveOrder(state, a));
  let best = -INF;

  for (let i = 0; i < legal.length; i++) {
    const m = legal[i];
    if (m.needsPromotion && !m.promotion) {
      m.promotion = state.promotionPool[color]?.[0] || 'queen';
    }
    const next = applyMove(state, m, false);
    const val = -negamax(next, depth - 1, -beta, -alpha, ply + 1);
    if (val > best) best = val;
    if (val > alpha) alpha = val;
    if (alpha >= beta) break;
    if (performance.now() > searchDeadline) break;
  }
  return best;
}

function chooseBestMove(state, depth = 3, randomness = 0, maxTimeMs = 1100) {
  nodesSearched = 0;
  searchDeadline = performance.now() + maxTimeMs;

  const color = state.turn;
  const legal = getLegalMoves(state, color);
  if (legal.length === 0) return { move: null, evalCp: 0, nodes: 0 };

  // Assign default best promotion for AI search
  for (const m of legal) {
    if (m.needsPromotion && !m.promotion) {
      m.promotion = state.promotionPool[color]?.[0] || 'queen';
    }
  }

  if (legal.length === 1) {
    const next = applyMove(state, legal[0], false);
    return { move: legal[0], evalCp: evaluateBoard(next), nodes: 1 };
  }

  legal.sort((a, b) => scoreMoveOrder(state, b) - scoreMoveOrder(state, a));

  // Iterative deepening up to target depth
  let scoredMoves = legal.map(m => ({ move: m, score: 0 }));
  const targetDepth = Math.max(1, Math.min(4, depth));

  for (let d = 1; d <= targetDepth; d++) {
    let alpha = -INF;
    const beta = INF;
    const currentPass = [];

    for (let i = 0; i < scoredMoves.length; i++) {
      const m = scoredMoves[i].move;
      const next = applyMove(state, m, false);
      const val = -negamax(next, d - 1, -beta, -alpha, 1);
      currentPass.push({ move: m, score: val });
      if (val > alpha) alpha = val;
      if (d > 1 && performance.now() > searchDeadline) break;
    }

    if (currentPass.length === scoredMoves.length || d === 1) {
      currentPass.sort((a, b) => b.score - a.score);
      scoredMoves = currentPass;
    }
    if (performance.now() > searchDeadline) break;
  }

  // Apply bot-level controlled inaccuracy for lower Elo bots
  let chosen = scoredMoves[0];
  if (randomness > 0 && scoredMoves.length > 1) {
    if (Math.random() < randomness) {
      const poolSize = Math.min(scoredMoves.length, randomness > 0.3 ? 6 : 3);
      chosen = scoredMoves[Math.floor(Math.random() * poolSize)];
    }
  }

  // Convert score to White-perspective centipawns
  const whiteEvalCp = chosen.score * (color === 'w' ? 1 : -1);
  return {
    move: chosen.move,
    evalCp: whiteEvalCp,
    nodes: nodesSearched
  };
}

self.onmessage = (e) => {
  const { reqId, type, state, depth, randomness, maxTimeMs } = e.data || {};
  if (type === 'think') {
    const res = chooseBestMove(state, depth || 3, randomness || 0, maxTimeMs || 1000);
    self.postMessage({ reqId, type: 'best_move', ...res });
  } else if (type === 'eval') {
    const cp = evaluateBoard(state);
    self.postMessage({ reqId, type: 'eval_result', evalCp: cp });
  }
};
