import {
  ALL_PIECES,
  STANDARD_DECK_SLOTS,
  getPieceDef,
  calcDeckCost,
  validateDeck
} from './pieces/piecesIndex.js';
import { renderPieceSvg, getRankBorderTheme } from './pieces/pieceSvg.js';
import {
  createGameFromDecks,
  getLegalMoves,
  applyMove,
  isInCheck,
  getMaterialSummary
} from './engine/chessEngine.js';
import { AI_BOTS, generateRandomFairyDeck } from './ai/aiProfiles.js';
import { store } from './state/store.js';
import { soundManager } from './audio/soundManager.js';
import { mpClient } from './net/multiplayerClient.js';
import { HomeView } from './ui/homeView.js';
import { BoardView, renderInspectorHtml } from './ui/boardView.js';
import { DeckBuilderView } from './ui/deckBuilderView.js';
import { GachaView } from './ui/gachaView.js';
import { MarketView } from './ui/marketView.js';
import { EncyclopediaView, renderLeaderboardView } from './ui/encyclopediaView.js';

// ==================== APP STATE ====================
let activeView = 'home';
let playMode = 'ai'; // 'ai' | 'online' | 'local'
let selectedBotId = AI_BOTS[1].id;
let selectedTC = { tc: '5+0', ms: 300000, inc: 0, cat: 'blitz' };

let match = null; // Current live match object
let stateSnapshots = []; // Array of states for replay browsing
let viewingPly = -1; // -1 = live latest state
let pendingPromotion = null; // { move, color, resolve }

// Chess Clock state
let clockInterval = null;
let lastClockTick = 0;
let lowTimeWarned = { w: false, b: false };

// Web Worker AI
let aiWorker = null;
let aiReqCounter = 0;
let activeAiReqId = 0;
let aiThinking = false;

// UI View Instances
let homeView = null;
let boardView = null;
let deckBuilderView = null;
let gachaView = null;
let marketView = null;
let encyclopediaView = null;

// ==================== TOAST HELPER ====================
function showToast(msg, kind = 'info') {
  const container = document.getElementById('toast-container');
  const div = document.createElement('div');
  div.className = `toast ${kind === 'error' ? 'error' : (kind === 'gold' ? 'gold' : '')}`;
  div.textContent = msg;
  container.appendChild(div);
  setTimeout(() => div.remove(), 3400);
}

// ==================== AI WORKER INIT ====================
function initAiWorker() {
  if (aiWorker) aiWorker.terminate();
  try {
    aiWorker = new Worker('./js/ai/aiWorker.js', { type: 'module' });
    aiWorker.onmessage = (e) => {
      const data = e.data || {};
      if (data.type === 'best_move') {
        if (data.reqId !== activeAiReqId) return;
        aiThinking = false;
        updateEvalBar(data.evalCp);
        if (!match || match.finished || match.mode !== 'ai') return;
        if (match.state.turn !== match.aiColor) return;
        if (data.move) {
          commitMove(data.move, false);
        }
      } else if (data.type === 'eval_result') {
        updateEvalBar(data.evalCp);
      }
    };
  } catch (err) {
    console.error('AI Worker init failed:', err);
  }
}

function syncEvalBarVisibility() {
  const wrap = document.querySelector('.eval-bar-wrap');
  if (!wrap) return;
  const show = match ? match.mode === 'ai' : playMode === 'ai';
  wrap.classList.toggle('hidden-eval', !show);
}

function updateEvalBar(cp) {
  const fill = document.getElementById('eval-bar-fill');
  const label = document.getElementById('eval-bar-label');
  if (!fill || !label) return;
  const clamped = Math.max(-1500, Math.min(1500, cp || 0));
  const pct = 50 + (clamped / 1500) * 46;
  fill.style.height = `${Math.max(4, Math.min(96, pct))}%`;
  const pawns = (clamped / 100).toFixed(1);
  label.textContent = clamped >= 0 ? `+${pawns}` : pawns;
}

// ==================== CLOCK ENGINE ====================
function formatClockMs(ms, isUnlimited) {
  if (isUnlimited) return '∞';
  const clamped = Math.max(0, ms);
  if (clamped < 10000) {
    const sec = (clamped / 1000).toFixed(1);
    return `0:0${sec}`.replace('0:010.0', '0:10');
  }
  const totalSec = Math.ceil(clamped / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function startClockLoop() {
  stopClockLoop();
  lastClockTick = performance.now();
  clockInterval = setInterval(() => {
    if (!match || match.finished || match.isUnlimited) return;
    if (match.state.history.length === 0) {
      lastClockTick = performance.now();
      renderClocks();
      return;
    }
    const now = performance.now();
    const dt = now - lastClockTick;
    lastClockTick = now;

    const turn = match.state.turn;
    match.clocks[turn] = Math.max(0, match.clocks[turn] - dt);

    if (match.clocks[turn] < 10000 && !lowTimeWarned[turn] && match.playerColors.has(turn)) {
      lowTimeWarned[turn] = true;
      soundManager.play('lowTime');
    }

    renderClocks();

    if (match.clocks[turn] <= 0) {
      const winner = turn === 'w' ? 'b' : 'w';
      if (match.mode === 'online' && match.playerColors.has(turn)) {
        mpClient.sendAction('timeout', { winner });
      }
      finishMatch(winner, '시간 초과 (Timeout)');
    }
  }, 100);
}

function stopClockLoop() {
  if (clockInterval) {
    clearInterval(clockInterval);
    clockInterval = null;
  }
}

function renderClocks() {
  const topEl = document.getElementById('top-clock');
  const botEl = document.getElementById('bottom-clock');
  const topBar = document.getElementById('top-player-bar');
  const botBar = document.getElementById('bottom-player-bar');

  if (!match) {
    topEl.textContent = formatClockMs(selectedTC.ms, selectedTC.ms === 0);
    botEl.textContent = formatClockMs(selectedTC.ms, selectedTC.ms === 0);
    topEl.className = 'chess-clock';
    botEl.className = 'chess-clock';
    topBar.classList.remove('active-turn');
    botBar.classList.remove('active-turn');
    return;
  }

  const bottomColor = boardView.perspective;
  const topColor = bottomColor === 'w' ? 'b' : 'w';
  const curTurn = match.state.turn;

  topEl.textContent = formatClockMs(match.clocks[topColor], match.isUnlimited);
  botEl.textContent = formatClockMs(match.clocks[bottomColor], match.isUnlimited);

  const setCls = (el, bar, col) => {
    const running = !match.finished && curTurn === col;
    const low = !match.isUnlimited && match.clocks[col] < 10000 && match.clocks[col] > 0;
    el.className = `chess-clock${running ? ' running' : ''}${col === 'b' ? ' black-clock' : ''}${low ? ' low-time' : ''}`;
    bar.classList.toggle('active-turn', running);
  };
  setCls(topEl, topBar, topColor);
  setCls(botEl, botBar, bottomColor);
}

function setAvatarEl(elId, isAi) {
  const el = document.getElementById(elId);
  if (!el) return;
  if (isAi) {
    el.className = 'player-avatar ai-avatar';
    el.innerHTML = '<span class="ai-avatar-text">AI</span>';
  } else {
    el.className = 'player-avatar self';
    el.textContent = '♞';
  }
}

const emoteTimers = { top: null, bottom: null };
function showEmoteBubble(side, emote) {
  const el = document.getElementById(side === 'top' ? 'top-emote-bubble' : 'bottom-emote-bubble');
  if (!el) return;
  el.textContent = emote;
  el.classList.add('show');
  clearTimeout(emoteTimers[side]);
  emoteTimers[side] = setTimeout(() => el.classList.remove('show'), 2200);
}

// ==================== PLAYER BARS & CAPTURED MATERIAL ====================
function renderPlayerBars() {
  const bottomColor = boardView.perspective;
  const topColor = bottomColor === 'w' ? 'b' : 'w';

  if (!match) {
    const prof = store.data.profile;
    document.getElementById('bottom-name').textContent = prof.nickname;
    document.getElementById('bottom-rating').textContent = `(${prof.ratings[selectedTC.cat] || 1200})`;
    setAvatarEl('bottom-avatar', false);
    const bot = AI_BOTS.find(b => b.id === selectedBotId) || AI_BOTS[1];
    if (playMode === 'ai') {
      document.getElementById('top-name').textContent = bot.name;
      document.getElementById('top-rating').textContent = `(${bot.rating})`;
      setAvatarEl('top-avatar', true);
    } else {
      document.getElementById('top-name').textContent = '상대 대기 중';
      document.getElementById('top-rating').textContent = '';
      setAvatarEl('top-avatar', false);
    }
    document.getElementById('top-captured').innerHTML = '';
    document.getElementById('bottom-captured').innerHTML = '';
    return;
  }

  const topInfo = match.players[topColor];
  const botInfo = match.players[bottomColor];
  document.getElementById('top-name').textContent = topInfo.name;
  document.getElementById('top-rating').textContent = `(${topInfo.rating})`;
  setAvatarEl('top-avatar', !!topInfo.isAi);

  document.getElementById('bottom-name').textContent = botInfo.name;
  document.getElementById('bottom-rating').textContent = `(${botInfo.rating})`;
  setAvatarEl('bottom-avatar', !!botInfo.isAi);

  const dispState = getDisplayedState();
  const mat = getMaterialSummary(dispState);

  const renderCap = (elId, byColor, diff) => {
    const list = (dispState.captured[byColor] || [])
      .map(id => getPieceDef(id))
      .filter(Boolean)
      .sort((a, b) => b.cost - a.cost);
    const victimColor = byColor === 'w' ? 'b' : 'w';
    let html = list.slice(0, 14).map(def => `<span class="cap-mini" title="${def.nameKo} (${def.cost}점)">${renderPieceSvg(def, victimColor, { showBadge: false, compact: true })}</span>`).join('');
    if (diff > 0) html += `<span class="mat-diff">+${diff}</span>`;
    document.getElementById(elId).innerHTML = html;
  };

  renderCap('top-captured', topColor, topColor === 'w' ? mat.diff : -mat.diff);
  renderCap('bottom-captured', bottomColor, bottomColor === 'w' ? mat.diff : -mat.diff);
}

// ==================== GAME LIFECYCLE ====================
function startNewMatch({ mode, whiteDeck, blackDeck, whitePlayer, blackPlayer, playerColors, perspective, tc, bot = null, isRated = true, roomCode = null }) {
  stopClockLoop();
  activeAiReqId++;
  aiThinking = false;
  boardView.clearPremoves();

  const initialState = createGameFromDecks(whiteDeck, blackDeck);
  const isUnlimited = !tc.ms || tc.ms <= 0;

  match = {
    mode,
    bot,
    isRated,
    roomCode,
    tc,
    isUnlimited,
    playerColors: new Set(playerColors),
    aiColor: mode === 'ai' ? (playerColors.includes('w') ? 'b' : 'w') : null,
    players: { w: whitePlayer, b: blackPlayer },
    whiteDeck,
    blackDeck,
    state: initialState,
    clocks: { w: tc.ms || 0, b: tc.ms || 0 },
    finished: false,
    resultProcessed: false
  };

  stateSnapshots = [initialState];
  viewingPly = -1;
  lowTimeWarned = { w: false, b: false };

  document.getElementById('active-match-badge').textContent =
    mode === 'ai' ? `vs ${bot.name} (${tc.tc})` :
    mode === 'online' ? `온라인 대국 (${tc.tc})` :
    `2인 로컬 (${tc.tc})`;

  // Switch right sidebar to Game Info tab & pre-show a notable piece in top inspector
  switchPanelTab('moves');
  const firstFancyIdx = initialState.board.findIndex(p => p && getPieceDef(p.type)?.category !== 'standard');
  const sampleIdx = firstFancyIdx >= 0 ? firstFancyIdx : initialState.board.findIndex(p => p && p.type === 'queen');
  if (sampleIdx >= 0) {
    document.getElementById('piece-inspector-content').innerHTML = renderInspectorHtml(initialState.board[sampleIdx], initialState, sampleIdx);
  }
  addChatSystem(`대국 시작: ${whitePlayer.name}(백) vs ${blackPlayer.name}(흑)`);
  if (bot?.quote) addChatMessage(bot.name, bot.quote);

  boardView.perspective = perspective || 'w';
  syncEvalBarVisibility();
  syncBoardDisplay();
  renderMovesList();
  renderPlayerBars();
  renderClocks();
  startClockLoop();
  soundManager.play('gameStart');

  if (aiWorker && mode === 'ai') aiWorker.postMessage({ type: 'eval', state: match.state });

  if (mode === 'ai' && match.state.turn === match.aiColor) {
    triggerAiMove();
  }
}

function getDisplayedState() {
  if (!match) return null;
  if (viewingPly >= 0 && viewingPly < stateSnapshots.length) {
    return stateSnapshots[viewingPly];
  }
  return match.state;
}

function syncBoardDisplay() {
  if (!match) {
    const preview = createGameFromDecks(store.getActiveDeck().slots, STANDARD_DECK_SLOTS);
    const prof = store.data.profile;
    const myRating = Math.max(prof.ratings.bullet, prof.ratings.blitz, prof.ratings.rapid);
    const bot = AI_BOTS.find(b => b.id === selectedBotId) || AI_BOTS[1];
    boardView.setState(preview, [], {
      canInteract: false,
      playerColors: new Set(),
      playerRatings: { w: myRating, b: bot.rating }
    });
    return;
  }

  const isLive = viewingPly === -1 || viewingPly === stateSnapshots.length - 1;
  const dispState = getDisplayedState();
  const legal = (isLive && !match.finished && match.playerColors.has(dispState.turn))
    ? getLegalMoves(dispState, dispState.turn)
    : [];

  boardView.setState(dispState, legal, {
    playerColors: match.playerColors,
    playerRatings: {
      w: match.players.w.borderRating || match.players.w.rating || 1200,
      b: match.players.b.borderRating || match.players.b.rating || 1200
    },
    canInteract: isLive && !match.finished
  });
}

async function handlePlayerMoveAttempt(move) {
  if (!match || match.finished) return;
  if (!match.playerColors.has(match.state.turn)) return;

  let finalMove = { ...move };
  if (finalMove.needsPromotion && !finalMove.promotion) {
    const pool = match.state.promotionPool[match.state.turn] || ['queen', 'rook', 'bishop', 'knight'];
    if (store.data.settings.autoQueen) {
      finalMove.promotion = pool[0];
    } else {
      const chosen = await askPromotionChoice(pool, match.state.turn);
      if (!chosen) return;
      finalMove.promotion = chosen;
    }
  }

  commitMove(finalMove, true);
}

function askPromotionChoice(pool, color) {
  return new Promise((resolve) => {
    const modal = document.getElementById('modal-promotion');
    const grid = document.getElementById('promotion-options');
    grid.innerHTML = pool.map(pid => {
      const def = getPieceDef(pid);
      return `
        <div class="promo-opt" data-promo="${pid}">
          ${renderPieceSvg(def, color, { showBadge: true })}
          <strong style="font-size:12px;">${def.nameKo}</strong>
          <span class="cost-tag">${def.cost}점</span>
        </div>
      `;
    }).join('');
    modal.style.display = 'flex';
    grid.querySelectorAll('.promo-opt').forEach(el => {
      el.addEventListener('click', () => {
        modal.style.display = 'none';
        resolve(el.dataset.promo);
      });
    });
  });
}

function commitMove(move, isLocalPlayerAction) {
  if (!match || match.finished) return;
  const moverColor = match.state.turn;

  // Apply increment to mover if timed & game started
  if (!match.isUnlimited && match.tc.inc > 0 && match.state.history.length > 0) {
    match.clocks[moverColor] += match.tc.inc;
  }

  const nextState = applyMove(match.state, move, true);
  match.state = nextState;
  stateSnapshots.push(nextState);
  viewingPly = -1;
  lastClockTick = performance.now();

  // Audio feedback
  const lm = nextState.lastMove;
  if (isInCheck(nextState, nextState.turn)) {
    soundManager.play('check');
    boardView.showToast('체크!', 1000);
  } else if (lm.type === 'castle_k' || lm.type === 'castle_q') {
    soundManager.play('castle');
  } else if (lm.type === 'shoot') {
    soundManager.play('shoot');
  } else if (lm.type === 'break_shield') {
    soundManager.play('shieldBreak');
    boardView.showToast('🛡️ 보호막 파괴!', 1100);
  } else if (lm.type === 'swap') {
    soundManager.play('swap');
  } else if (lm.capturedTypes && lm.capturedTypes.length > 0) {
    soundManager.play('capture');
  } else {
    soundManager.play('move');
  }

  if (lm.rebirthSq >= 0) {
    boardView.showToast('🔥 불사조 피닉스가 본진에서 부활했습니다!', 1800);
  }

  // Send move to online server if local player moved
  if (match.mode === 'online' && isLocalPlayerAction) {
    mpClient.sendMove(move, Math.round(match.clocks.w), Math.round(match.clocks.b));
  }

  syncBoardDisplay();
  renderMovesList();
  renderPlayerBars();
  renderClocks();

  if (aiWorker && match.mode === 'ai' && nextState.status === 'playing') {
    aiWorker.postMessage({ type: 'eval', state: nextState });
  }

  // Check terminal status
  if (nextState.status !== 'playing') {
    const reasonMap = {
      checkmate: '체크메이트!',
      stalemate: '스테일메이트 (무승부)',
      draw_50: '50수 규칙 무승부',
      draw_rep: '3회 동형 반복 무승부',
      draw_material: '기물 부족 무승부'
    };
    if (match.mode === 'online' && isLocalPlayerAction) {
      mpClient.sendAction('game_over', { winner: nextState.winner, reason: nextState.status });
    }
    finishMatch(nextState.winner, reasonMap[nextState.status] || '대국 종료');
    return;
  }

  // Check if local player's turn arrived AND premoves are queued!
  if (match.playerColors.has(nextState.turn) && boardView.premoveQueue.length > 0) {
    setTimeout(() => tryExecuteNextPremove(), 45);
    return;
  }

  // Trigger AI if AI's turn
  if (match.mode === 'ai' && nextState.turn === match.aiColor) {
    triggerAiMove();
  }
}

function tryExecuteNextPremove() {
  if (!match || match.finished) return;
  if (!match.playerColors.has(match.state.turn)) return;
  const pm = boardView.popPremove();
  if (!pm) return;

  const legal = getLegalMoves(match.state, match.state.turn);
  const matched = legal.find(m => m.from === pm.from && m.to === pm.to);
  if (matched) {
    const mCopy = { ...matched };
    if (mCopy.needsPromotion && !mCopy.promotion) {
      mCopy.promotion = match.state.promotionPool[match.state.turn]?.[0] || 'queen';
    }
    soundManager.play('premove');
    commitMove(mCopy, true);
  } else {
    boardView.clearPremoves();
  }
}

function triggerAiMove() {
  if (!match || match.finished || !aiWorker) return;
  aiThinking = true;
  const reqId = ++aiReqCounter;
  activeAiReqId = reqId;
  const bot = match.bot;

  // Brief natural delay so player has a real window to queue Premoves!
  const thinkDelay = Math.min(480, Math.max(220, bot.depth * 130));
  setTimeout(() => {
    if (!match || match.finished || activeAiReqId !== reqId) return;
    aiWorker.postMessage({
      reqId,
      type: 'think',
      state: match.state,
      depth: bot.depth,
      randomness: bot.randomness,
      maxTimeMs: bot.depth >= 4 ? 1300 : 850
    });
  }, thinkDelay);
}

function finishMatch(winner, reason, serverRatingInfo = null) {
  if (!match || match.finished) return;
  match.finished = true;
  stopClockLoop();
  boardView.clearPremoves();
  syncBoardDisplay();
  renderClocks();

  let localResult = 'draw';
  if (match.mode === 'local') {
    localResult = winner === 'draw' ? 'draw' : 'win';
  } else {
    const myColor = Array.from(match.playerColors)[0];
    if (winner === 'draw') localResult = 'draw';
    else localResult = (winner === myColor) ? 'win' : 'loss';
  }

  let rewardCoins = 0;
  let ratingSummary = null;

  if (match.mode !== 'local') {
    const myColor = Array.from(match.playerColors)[0];
    const oppColor = myColor === 'w' ? 'b' : 'w';
    const opp = match.players[oppColor];

    if (match.mode === 'ai') {
      rewardCoins = localResult === 'win' ? match.bot.rewardWin : (localResult === 'draw' ? match.bot.rewardDraw : 25);
    } else {
      rewardCoins = localResult === 'win' ? 180 : (localResult === 'draw' ? 80 : 40);
    }

    const forcedNew = serverRatingInfo ? (myColor === 'w' ? serverRatingInfo.whiteRating : serverRatingInfo.blackRating) : null;
    const forcedDelta = serverRatingInfo ? (myColor === 'w' ? serverRatingInfo.whiteDelta : serverRatingInfo.blackDelta) : null;

    ratingSummary = store.recordMatchResult({
      mode: match.mode === 'ai' ? 'AI 대전' : '온라인 대전',
      opponentName: opp.name,
      opponentRating: opp.rating,
      result: localResult,
      timeCategory: match.tc.cat,
      isRated: match.isRated,
      rewardCoins,
      movesCount: match.state.history.length,
      forcedNewRating: forcedNew,
      forcedDelta: forcedDelta
    });
  }

  if (localResult === 'win') soundManager.play('win');
  else if (localResult === 'loss') soundManager.play('lose');
  else soundManager.play('draw');

  addChatSystem(`대국 종료: ${reason}`);
  showGameOverModal(winner, localResult, reason, ratingSummary, rewardCoins);
  refreshWalletUI();
}

function showGameOverModal(winner, localResult, reason, ratingSummary, rewardCoins) {
  const modal = document.getElementById('modal-gameover');
  const banner = document.getElementById('go-banner');
  const reasonEl = document.getElementById('go-reason');
  const statsEl = document.getElementById('go-stats');

  if (match.mode === 'local') {
    banner.textContent = winner === 'draw' ? '무승부' : (winner === 'w' ? '백 승리!' : '흑 승리!');
    banner.style.color = '#81b64c';
  } else {
    banner.textContent = localResult === 'win' ? '🏆 승리!' : (localResult === 'loss' ? '패배' : '½ 무승부');
    banner.style.color = localResult === 'win' ? '#81b64c' : (localResult === 'loss' ? '#ef4444' : '#f5c242');
  }

  reasonEl.textContent = reason;

  let statsHtml = `<div class="wallet-row"><span>총 진행 수</span><strong>${match.state.history.length}수</strong></div>`;
  if (ratingSummary) {
    const dSign = ratingSummary.delta >= 0 ? '+' : '';
    statsHtml += `
      <div class="wallet-row"><span>레이팅 변화 (${match.tc.cat.toUpperCase()})</span><strong style="color:${ratingSummary.delta >= 0 ? '#81b64c' : '#ef4444'};">${ratingSummary.newRating} (${dSign}${ratingSummary.delta})</strong></div>
      <div class="wallet-row"><span>획득 코인 보상</span><strong style="color:var(--gold);">+${rewardCoins} G</strong></div>
    `;
  }
  statsEl.innerHTML = statsHtml;
  modal.style.display = 'flex';
}

// ==================== MOVES LIST & CHAT ====================
function renderMovesList() {
  const el = document.getElementById('moves-list');
  if (!match || match.state.history.length === 0) {
    el.innerHTML = '<div class="empty-hint">대국을 시작하면 기보가 여기에 기록됩니다.</div>';
    return;
  }

  const hist = match.state.history;
  const activeIdx = viewingPly === -1 ? hist.length - 1 : viewingPly - 1;
  let html = '';
  for (let i = 0; i < hist.length; i += 2) {
    const moveNum = (i >> 1) + 1;
    const wMove = hist[i];
    const bMove = hist[i + 1];
    html += `
      <div class="move-pair">
        <span class="move-num">${moveNum}.</span>
        <span class="move-cell ${activeIdx === i ? 'active-ply' : ''}" data-ply="${i + 1}">${wMove.san}</span>
        <span class="move-cell ${bMove && activeIdx === i + 1 ? 'active-ply' : ''}" ${bMove ? `data-ply="${i + 2}"` : ''}>${bMove ? bMove.san : ''}</span>
      </div>
    `;
  }
  el.innerHTML = html;
  el.scrollTop = el.scrollHeight;

  el.querySelectorAll('[data-ply]').forEach(cell => {
    cell.addEventListener('click', () => {
      const ply = parseInt(cell.dataset.ply, 10);
      viewingPly = ply === stateSnapshots.length - 1 ? -1 : ply;
      syncBoardDisplay();
      renderPlayerBars();
      renderMovesList();
    });
  });
}

function addChatSystem(text) {
  const box = document.getElementById('chat-messages');
  const div = document.createElement('div');
  div.className = 'chat-sys';
  div.textContent = text;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function addChatMessage(sender, text, isEmote = false) {
  const box = document.getElementById('chat-messages');
  const div = document.createElement('div');
  div.className = 'chat-msg';
  if (isEmote) {
    div.innerHTML = `<span class="chat-emote-msg"><strong>${escapeHtml(sender)}:</strong> <span class="chat-emote-glyph">${escapeHtml(text)}</span></span>`;
  } else {
    div.innerHTML = `<strong>${escapeHtml(sender)}:</strong> ${escapeHtml(text)}`;
  }
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ==================== UI NAVIGATION & WALLET ====================
function switchView(viewName, subMode = null) {
  activeView = viewName;
  document.querySelectorAll('.nav-item').forEach(b => b.classList.toggle('active', b.dataset.view === viewName));
  document.querySelectorAll('.view-section').forEach(s => s.classList.toggle('active', s.id === `view-${viewName}`));

  if (viewName === 'home') {
    homeView.render();
  } else if (viewName === 'play') {
    if (subMode) {
      playMode = subMode;
      document.querySelectorAll('.mode-btn[data-playmode]').forEach(b => b.classList.toggle('active', b.dataset.playmode === subMode));
      document.querySelectorAll('.subpanel').forEach(p => p.classList.toggle('active', p.id === `subpanel-${subMode}`));
      if (subMode === 'online') mpClient.refreshRooms();
    }
    syncEvalBarVisibility();
    refreshPlaySetupDecks();
    syncBoardDisplay();
  } else if (viewName === 'deck') {
    deckBuilderView.render();
  } else if (viewName === 'gacha') {
    gachaView.render();
  } else if (viewName === 'market') {
    marketView.render();
  } else if (viewName === 'encyclopedia') {
    encyclopediaView.render();
  } else if (viewName === 'leaderboard') {
    renderLeaderboardView(document.getElementById('leaderboard-root'));
  }
}

function switchPanelTab(tabName) {
  document.querySelectorAll('.ptab').forEach(b => b.classList.toggle('active', b.dataset.ptab === tabName));
  document.querySelectorAll('.ptab-body').forEach(p => p.classList.toggle('active', p.id === `ptab-${tabName}`));
}

function refreshWalletUI() {
  const d = store.data;
  const topRating = Math.max(d.profile.ratings.bullet, d.profile.ratings.blitz, d.profile.ratings.rapid);
  const rt = getRankBorderTheme(topRating);
  document.getElementById('sb-coins').textContent = `${d.coins.toLocaleString()} G`;
  document.getElementById('sb-tickets').textContent = `${d.tickets}장`;
  document.getElementById('sb-rating').textContent = `${topRating}`;

  const sbTier = document.getElementById('sb-tier');
  if (sbTier) {
    sbTier.textContent = `${rt.icon} ${rt.nameKo}`;
    sbTier.style.color = rt.badgeColor;
  }
  const mbTier = document.getElementById('mb-tier');
  if (mbTier) {
    mbTier.textContent = `${rt.icon} ${topRating}`;
    mbTier.style.color = rt.badgeColor;
  }
  const mbCoins = document.getElementById('mb-coins');
  if (mbCoins) mbCoins.textContent = `${d.coins.toLocaleString()} G`;

  const badge = document.getElementById('nav-ticket-badge');
  if (d.tickets > 0) {
    badge.style.display = 'inline-block';
    badge.textContent = String(d.tickets);
  } else {
    badge.style.display = 'none';
  }

  const dailyBtn = document.getElementById('btn-claim-daily');
  if (store.canClaimDaily()) {
    dailyBtn.disabled = false;
    dailyBtn.textContent = '🎁 일일 출석 (+300G · 티켓1)';
  } else {
    dailyBtn.disabled = true;
    dailyBtn.textContent = '✓ 오늘 출석 완료';
  }

  const sbAccName = document.getElementById('sb-account-name');
  const sbAccBadge = document.getElementById('sb-account-badge');
  const btnAuth = document.getElementById('btn-open-auth');
  const btnAuthM = document.getElementById('btn-open-auth-m');
  const loggedIn = !!d.auth?.loggedIn;
  if (sbAccName) sbAccName.textContent = d.profile.nickname;
  if (sbAccBadge) {
    sbAccBadge.textContent = loggedIn ? '☁️ 저장됨' : '게스트';
    sbAccBadge.className = `acc-badge ${loggedIn ? 'cloud-pill' : 'guest-pill'}`;
  }
  if (btnAuth) btnAuth.textContent = loggedIn ? '☁️ 내 계정 / 저장' : '🧀 치즈닷컴 로그인';
  if (btnAuthM) btnAuthM.textContent = loggedIn ? `☁️ ${d.profile.nickname}` : '로그인';

  if (!match) renderPlayerBars();
  refreshPlaySetupDecks();
}

function refreshPlaySetupDecks() {
  const sel = document.getElementById('play-deck-select');
  const localSel = document.getElementById('local-black-deck');
  const decks = store.data.decks;
  const activeId = store.data.activeDeckId;

  const optsHtml = decks.map(d => {
    const cost = calcDeckCost(d.slots);
    return `<option value="${d.id}" ${d.id === activeId ? 'selected' : ''}>${d.name} (${cost}점)</option>`;
  }).join('');

  sel.innerHTML = optsHtml;
  localSel.innerHTML = optsHtml;

  const activeDeck = store.getActiveDeck();
  const cost = calcDeckCost(activeDeck.slots);
  const badge = document.getElementById('setup-deck-cost-badge');
  badge.textContent = `${cost} / 39점`;
  badge.className = cost <= 39 ? 'badge-green' : 'badge-red';
}

function renderBotList() {
  const listEl = document.getElementById('bot-list');
  listEl.innerHTML = AI_BOTS.map(bot => {
    const rt = getRankBorderTheme(bot.rating);
    return `
      <div class="bot-card ${bot.id === selectedBotId ? 'active' : ''}" data-botid="${bot.id}">
        <div class="bot-ico ai-avatar"><span class="ai-avatar-text">AI</span></div>
        <div class="bot-info">
          <div class="bot-name-line">
            <span>${bot.name} <span class="muted-sm">(${bot.title})</span></span>
            <span class="bot-elo" style="color:${rt.badgeColor};">${rt.icon} ${bot.rating}</span>
          </div>
          <div class="bot-sub">${bot.deckName} · +${bot.rewardWin}G</div>
        </div>
      </div>
    `;
  }).join('');

  listEl.querySelectorAll('.bot-card').forEach(el => {
    el.addEventListener('click', () => {
      selectedBotId = el.dataset.botid;
      renderBotList();
      if (!match) {
        renderPlayerBars();
        syncBoardDisplay();
      }
    });
  });
}

// ==================== MULTIPLAYER WIRING ====================
function initMultiplayer() {
  const getHello = () => ({
    playerId: store.data.profile.id,
    name: store.data.profile.nickname,
    avatar: store.data.profile.avatar,
    rating: store.data.profile.ratings[selectedTC.cat] || 1200,
    deck: store.getActiveDeck().slots
  });

  mpClient.on('status', ({ connected, transport }) => {
    const pill = document.getElementById('ws-status-pill');
    const title = document.getElementById('mp-status-title');
    const meta = document.getElementById('mp-online-meta');
    const pubWrap = document.getElementById('public-rooms-wrap');
    const btnP2P = document.getElementById('btn-mp-p2p');
    const btnWS = document.getElementById('btn-mp-ws');

    if (btnP2P && btnWS) {
      btnP2P.classList.toggle('active', transport === 'p2p');
      btnWS.classList.toggle('active', transport === 'ws');
    }

    if (connected && transport === 'ws') {
      pill.innerHTML = '<span class="dot online"></span><span class="conn-text">실시간 서버 접속</span>';
      title.textContent = '✓ 실시간 온라인 서버 접속 완료';
      if (pubWrap) pubWrap.style.display = 'block';
    } else if (connected && transport === 'p2p') {
      pill.innerHTML = '<span class="dot online"></span><span class="conn-text">P2P 온라인</span>';
      title.textContent = '✓ 글로벌 P2P 온라인 준비 완료';
      if (meta) meta.textContent = '빠른 매칭 또는 방 코드/링크로 어디서든 대전!';
      if (pubWrap) pubWrap.style.display = 'none';
    } else {
      pill.innerHTML = '<span class="dot offline"></span><span class="conn-text">오프라인</span>';
      title.textContent = '연결 대기 중...';
    }
  });

  mpClient.on('stats', ({ onlinePlayers, queueCount }) => {
    const meta = document.getElementById('mp-online-meta');
    if (meta) meta.textContent = `실시간 접속자 ${onlinePlayers}명 · 매칭 대기 ${queueCount}명`;
    const pill = document.getElementById('ws-status-pill');
    if (pill && mpClient.transport === 'ws') {
      pill.innerHTML = `<span class="dot online"></span><span class="conn-text">실시간 ${onlinePlayers}명 접속</span>`;
    }
  });

  mpClient.on('rooms', (rooms) => {
    const listEl = document.getElementById('public-room-list');
    if (!rooms || rooms.length === 0) {
      listEl.innerHTML = '<div class="empty-hint">열린 공개 방이 없습니다. 새 방을 만들어 보세요!</div>';
      return;
    }
    listEl.innerHTML = rooms.map(r => `
      <div class="room-row">
        <div>
          <strong>${escapeHtml(r.hostName)}</strong> <span class="muted-sm">(${r.hostRating})</span>
          <div class="muted-sm">코드 <strong>${r.code}</strong> · ${r.timeControl} · ${r.budgetCap}점</div>
        </div>
        <button class="btn-chess-green" style="padding:6px 12px; font-size:12px;" data-joinpub="${r.code}">참가</button>
      </div>
    `).join('');

    listEl.querySelectorAll('[data-joinpub]').forEach(btn => {
      btn.addEventListener('click', () => {
        const deck = store.getActiveDeck();
        const v = validateDeck(deck.slots, 39, store.data.inventory);
        if (!v.valid) { showToast(v.reason, 'error'); return; }
        mpClient.joinRoom(btn.dataset.joinpub, deck.slots);
      });
    });
  });

  mpClient.on('queue', ({ inQueue, timeControl }) => {
    document.getElementById('btn-quick-match').style.display = inQueue ? 'none' : 'block';
    document.getElementById('btn-cancel-queue').style.display = inQueue ? 'block' : 'none';
    if (inQueue) showToast(`${timeControl} 레이팅 매칭 상대를 찾는 중...`);
  });

  mpClient.on('room_created', (msg) => {
    document.getElementById('waiting-room-box').style.display = 'block';
    document.getElementById('waiting-room-code').textContent = msg.code;
    showToast(`방이 생성되었습니다! 코드: ${msg.code}`);
  });

  mpClient.on('match_start', (msg) => {
    document.getElementById('waiting-room-box').style.display = 'none';
    document.getElementById('btn-quick-match').style.display = 'block';
    document.getElementById('btn-cancel-queue').style.display = 'none';

    const cat = msg.timeMs > 0 && msg.timeMs <= 120000 ? 'bullet' : (msg.timeMs <= 420000 ? 'blitz' : 'rapid');
    switchView('play');
    startNewMatch({
      mode: 'online',
      whiteDeck: msg.whiteDeck,
      blackDeck: msg.blackDeck,
      whitePlayer: msg.whitePlayer,
      blackPlayer: msg.blackPlayer,
      playerColors: [msg.yourColor],
      perspective: msg.yourColor,
      tc: { tc: msg.timeControl, ms: msg.timeMs, inc: msg.incrementMs, cat },
      isRated: msg.isRated !== false,
      roomCode: msg.roomCode
    });
    showToast(`매칭 성사! 당신은 ${msg.yourColor === 'w' ? '백(선공)' : '흑(후공)'}입니다.`);
  });

  mpClient.on('game_move', (msg) => {
    if (!match || match.mode !== 'online' || match.finished) return;
    if (msg.wTimeMs !== undefined) match.clocks.w = msg.wTimeMs;
    if (msg.bTimeMs !== undefined) match.clocks.b = msg.bTimeMs;
    commitMove(msg.move, false);
  });

  mpClient.on('game_action', (msg) => {
    if (!match || match.mode !== 'online') return;
    if (msg.action === 'chat') {
      addChatMessage(msg.fromName || '상대', msg.text || '', !!msg.isEmote);
      if (msg.isEmote && msg.emote) {
        showEmoteBubble('top', msg.emote);
      }
    } else if (msg.action === 'resign') {
      const myCol = Array.from(match.playerColors)[0];
      finishMatch(myCol, '상대방이 기권했습니다.');
    } else if (msg.action === 'offer_draw') {
      if (confirm('상대방이 무승부를 제안했습니다. 수락하시겠습니까?')) {
        mpClient.sendAction('accept_draw', { winner: 'draw' });
        finishMatch('draw', '합의 무승부');
      } else {
        mpClient.sendAction('decline_draw');
      }
    } else if (msg.action === 'accept_draw') {
      finishMatch('draw', '합의 무승부');
    } else if (msg.action === 'decline_draw') {
      showToast('상대방이 무승부 제안을 거절했습니다.');
    } else if (msg.action === 'timeout') {
      finishMatch(msg.winner, '상대방 시간 초과!');
    } else if (msg.action === 'rematch_offered') {
      showToast(`${msg.fromName || '상대'}님이 재대결을 요청했습니다! [다시 대결]을 눌러 수락하세요.`);
    }
  });

  mpClient.on('rating_update', (msg) => {
    if (!match) return;
    const myColor = Array.from(match.playerColors)[0];
    const newR = myColor === 'w' ? msg.whiteRating : msg.blackRating;
    const delta = myColor === 'w' ? msg.whiteDelta : msg.blackDelta;
    showToast(`온라인 레이팅 반영: ${newR} (${delta >= 0 ? '+' : ''}${delta})`, 'gold');
  });

  mpClient.on('opponent_disconnected', (msg) => {
    if (match && match.mode === 'online' && !match.finished) {
      finishMatch(msg.winner, '상대방 연결 끊김 (승리)');
    }
  });

  mpClient.on('error', (errMsg) => showToast(errMsg, 'error'));

  mpClient.connect(getHello());
}

// ==================== AUTH MODAL & CLOUD SAVE ====================
let activeAuthTab = 'login';

function syncIdentityToMultiplayer() {
  mpClient.updateHello({
    playerId: store.data.profile.id,
    name: store.data.profile.nickname,
    avatar: store.data.profile.avatar,
    rating: store.data.profile.ratings[selectedTC.cat] || 1200,
    deck: store.getActiveDeck().slots
  });
}

function renderAuthModalState() {
  const loggedIn = !!store.data.auth?.loggedIn;
  const outView = document.getElementById('auth-logged-out-view');
  const inView = document.getElementById('auth-logged-in-view');
  const errEl = document.getElementById('auth-error-msg');
  if (errEl) { errEl.style.display = 'none'; errEl.textContent = ''; }

  if (loggedIn) {
    outView.style.display = 'none';
    inView.style.display = 'block';
    document.getElementById('auth-current-user').textContent = store.data.auth.username || store.data.profile.nickname;
    const syncedTime = store.data.auth.lastSyncedAt
      ? new Date(store.data.auth.lastSyncedAt).toLocaleTimeString('ko-KR')
      : '자동 저장 활성';
    document.getElementById('auth-sync-status').textContent = `☁️ ${syncedTime}`;
    document.getElementById('auth-account-summary').textContent =
      `${store.data.discovered.length}종 · ${store.data.coins.toLocaleString()} G`;
  } else {
    outView.style.display = 'block';
    inView.style.display = 'none';
    const preview = document.getElementById('auth-guest-preview');
    if (preview) preview.textContent = store.data.profile.nickname;
    document.querySelectorAll('.auth-tab').forEach(b => b.classList.toggle('active', b.dataset.authtab === activeAuthTab));
    document.getElementById('btn-auth-submit').textContent =
      activeAuthTab === 'login' ? '치즈닷컴 로그인' : '가입하고 현재 데이터 저장';
  }
}

function openAuthModal(tab = 'login') {
  activeAuthTab = tab;
  renderAuthModalState();
  document.getElementById('modal-auth').style.display = 'flex';
  if (!store.data.auth?.loggedIn) {
    setTimeout(() => document.getElementById('auth-username')?.focus(), 40);
  }
}

// ==================== SETTINGS ====================
function applySettingsToDom() {
  const s = store.data.settings;
  document.body.className = `theme-${s.boardTheme || 'green'}`;
  soundManager.setEnabled(s.soundEnabled !== false);
  if (boardView) boardView.setSettings(s);
}

function openSettingsModal() {
  const s = store.data.settings;
  document.getElementById('set-nickname').value = store.data.profile.nickname;
  document.getElementById('set-theme').value = s.boardTheme || 'green';
  document.getElementById('set-premove').checked = s.premoveEnabled !== false;
  document.getElementById('set-autoqueen').checked = !!s.autoQueen;
  document.getElementById('set-legal').checked = s.showLegalMoves !== false;
  document.getElementById('set-badges').checked = s.showPieceBadges !== false;
  document.getElementById('set-sound').checked = s.soundEnabled !== false;
  document.getElementById('modal-settings').style.display = 'flex';
}

// ==================== BOOTSTRAP ====================
function bootstrap() {
  homeView = new HomeView(document.getElementById('home-root'), {
    navigate: (v, subMode) => switchView(v, subMode),
    openAuth: () => openAuthModal('login')
  });

  boardView = new BoardView(
    document.getElementById('chess-board'),
    document.getElementById('arrow-overlay'),
    document.getElementById('board-status-toast'),
    {
      onPlayerMove: (m) => handlePlayerMoveAttempt(m),
      onPremoveChanged: () => {},
      onInspectPiece: (sqIdx, piece, state) => {
        document.getElementById('piece-inspector-content').innerHTML = renderInspectorHtml(piece, state, sqIdx);
      }
    }
  );

  deckBuilderView = new DeckBuilderView(document.getElementById('deck-builder-root'), showToast);
  gachaView = new GachaView(document.getElementById('gacha-root'), showToast);
  marketView = new MarketView(document.getElementById('market-root'), showToast);
  encyclopediaView = new EncyclopediaView(document.getElementById('encyclopedia-root'), showToast);

  applySettingsToDom();
  initAiWorker();
  renderBotList();
  refreshWalletUI();
  renderPlayerBars();
  renderClocks();
  syncEvalBarVisibility();
  syncBoardDisplay();
  initMultiplayer();

  store.subscribe(() => {
    refreshWalletUI();
    applySettingsToDom();
  });

  // Left Sidebar & Mobile Topbar Navigation
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  document.getElementById('brand-logo').addEventListener('click', () => switchView('home'));
  document.getElementById('btn-goto-deck').addEventListener('click', () => switchView('deck'));

  // Daily Claim
  document.getElementById('btn-claim-daily').addEventListener('click', () => {
    const r = store.claimDailyBonus();
    if (r.ok) {
      soundManager.play('coin');
      showToast(`일일 출석 보상 획득! +${r.coins}G & 소환 티켓 +${r.tickets}장!`, 'gold');
    } else {
      showToast(r.message, 'error');
    }
  });

  // Right Panel Tabs
  document.querySelectorAll('.ptab').forEach(btn => {
    btn.addEventListener('click', () => switchPanelTab(btn.dataset.ptab));
  });

  // Play Mode Switch
  document.querySelectorAll('.mode-btn[data-playmode]').forEach(btn => {
    btn.addEventListener('click', () => {
      playMode = btn.dataset.playmode;
      document.querySelectorAll('.mode-btn[data-playmode]').forEach(b => b.classList.toggle('active', b === btn));
      document.querySelectorAll('.subpanel').forEach(p => p.classList.toggle('active', p.id === `subpanel-${playMode}`));
      syncEvalBarVisibility();
      if (playMode === 'online') mpClient.refreshRooms();
    });
  });

  // Online Transport Mode Switch (Live Server vs P2P Direct)
  document.querySelectorAll('#mp-transport-switch .mode-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      mpClient.switchTransportMode(btn.dataset.transport);
    });
  });

  // Deck selector in Play Setup
  document.getElementById('play-deck-select').addEventListener('change', (e) => {
    store.setActiveDeck(e.target.value);
    if (!match) syncBoardDisplay();
  });

  // Time Controls
  document.querySelectorAll('.tc-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tc-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedTC = {
        tc: btn.dataset.tc,
        ms: parseInt(btn.dataset.ms, 10),
        inc: parseInt(btn.dataset.inc, 10),
        cat: btn.dataset.cat
      };
      if (!match) renderClocks();
    });
  });

  // Start AI Match
  document.getElementById('btn-start-ai').addEventListener('click', () => {
    const deck = store.getActiveDeck();
    const v = validateDeck(deck.slots, 39, store.data.inventory);
    if (!v.valid) {
      showToast(`덱 오류: ${v.reason}`, 'error');
      return;
    }

    const bot = AI_BOTS.find(b => b.id === selectedBotId) || AI_BOTS[0];
    const aiDeckMode = document.getElementById('ai-deck-mode').value;
    let aiDeck = bot.deck;
    if (aiDeckMode === 'standard') aiDeck = { ...STANDARD_DECK_SLOTS };
    else if (aiDeckMode === 'random') aiDeck = generateRandomFairyDeck(39);
    else if (aiDeckMode === 'mirror') aiDeck = { ...deck.slots };

    const colorSel = document.getElementById('ai-color-select').value;
    const myColor = colorSel === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorSel;

    const prof = store.data.profile;
    const myBestRating = Math.max(prof.ratings.bullet, prof.ratings.blitz, prof.ratings.rapid);
    const me = { name: prof.nickname, rating: prof.ratings[selectedTC.cat] || 1200, borderRating: myBestRating, isAi: false };
    const botPlayer = { name: bot.name, rating: bot.rating, borderRating: bot.rating, isAi: true };

    startNewMatch({
      mode: 'ai',
      whiteDeck: myColor === 'w' ? deck.slots : aiDeck,
      blackDeck: myColor === 'b' ? deck.slots : aiDeck,
      whitePlayer: myColor === 'w' ? me : botPlayer,
      blackPlayer: myColor === 'b' ? me : botPlayer,
      playerColors: [myColor],
      perspective: myColor,
      tc: { ...selectedTC },
      bot,
      isRated: true
    });
  });

  // Start Local 2P Match
  document.getElementById('btn-start-local').addEventListener('click', () => {
    const wDeck = store.getActiveDeck();
    const bDeckId = document.getElementById('local-black-deck').value;
    const bDeck = store.data.decks.find(d => d.id === bDeckId) || wDeck;
    startNewMatch({
      mode: 'local',
      whiteDeck: wDeck.slots,
      blackDeck: bDeck.slots,
      whitePlayer: { name: '백 (Player 1)', rating: 1200 },
      blackPlayer: { name: '흑 (Player 2)', rating: 1200 },
      playerColors: ['w', 'b'],
      perspective: 'w',
      tc: { ...selectedTC },
      isRated: false
    });
  });

  // Online Multiplayer Buttons
  document.getElementById('btn-refresh-rooms').addEventListener('click', () => mpClient.refreshRooms());
  document.getElementById('btn-quick-match').addEventListener('click', () => {
    const deck = store.getActiveDeck();
    const v = validateDeck(deck.slots, 39, store.data.inventory);
    if (!v.valid) { showToast(v.reason, 'error'); return; }
    if (!mpClient.connected) { showToast('멀티플레이어 서버에 연결되어 있지 않습니다.', 'error'); return; }
    mpClient.updateHello({
      playerId: store.data.profile.id,
      name: store.data.profile.nickname,
      rating: store.data.profile.ratings[selectedTC.cat] || 1200,
      deck: deck.slots
    });
    mpClient.joinQueue({
      timeControl: selectedTC.tc,
      timeMs: selectedTC.ms,
      incrementMs: selectedTC.inc,
      budgetCap: 39,
      deck: deck.slots
    });
  });
  document.getElementById('btn-cancel-queue').addEventListener('click', () => mpClient.leaveQueue());

  document.getElementById('btn-create-room').addEventListener('click', () => {
    const deck = store.getActiveDeck();
    const v = validateDeck(deck.slots, 39, store.data.inventory);
    if (!v.valid) { showToast(v.reason, 'error'); return; }
    if (!mpClient.connected) { showToast('멀티플레이어 서버에 연결되어 있지 않습니다.', 'error'); return; }
    mpClient.updateHello({
      playerId: store.data.profile.id,
      name: store.data.profile.nickname,
      rating: store.data.profile.ratings[selectedTC.cat] || 1200,
      deck: deck.slots
    });
    mpClient.createRoom({
      timeControl: selectedTC.tc,
      timeMs: selectedTC.ms,
      incrementMs: selectedTC.inc,
      budgetCap: 39,
      isPublic: true,
      isRated: true,
      deck: deck.slots
    });
  });

  document.getElementById('btn-join-room').addEventListener('click', () => {
    const code = document.getElementById('input-room-code').value.trim().toUpperCase();
    if (!code) { showToast('방 코드를 입력하세요.', 'error'); return; }
    const deck = store.getActiveDeck();
    const v = validateDeck(deck.slots, 39, store.data.inventory);
    if (!v.valid) { showToast(v.reason, 'error'); return; }
    mpClient.joinRoom(code, deck.slots);
  });

  document.getElementById('btn-leave-waiting-room').addEventListener('click', () => {
    mpClient.leaveRoom();
    document.getElementById('waiting-room-box').style.display = 'none';
  });

  document.getElementById('btn-copy-invite')?.addEventListener('click', async () => {
    const code = document.getElementById('waiting-room-code').textContent.trim();
    if (!code || code === '----') return;
    const url = `${location.origin}${location.pathname}?room=${code}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast(`초대 링크 복사 완료! (${code}) 친구에게 붙여넣기 하세요.`, 'gold');
    } catch {
      prompt('아래 초대 링크를 복사해 친구에게 보내세요:', url);
    }
  });

  // History Navigation & Board Flip
  document.getElementById('btn-hist-first').addEventListener('click', () => {
    if (!match) return;
    viewingPly = 0;
    syncBoardDisplay(); renderPlayerBars(); renderMovesList();
  });
  document.getElementById('btn-hist-prev').addEventListener('click', () => {
    if (!match) return;
    const cur = viewingPly === -1 ? stateSnapshots.length - 1 : viewingPly;
    viewingPly = Math.max(0, cur - 1);
    syncBoardDisplay(); renderPlayerBars(); renderMovesList();
  });
  document.getElementById('btn-hist-next').addEventListener('click', () => {
    if (!match) return;
    const cur = viewingPly === -1 ? stateSnapshots.length - 1 : viewingPly;
    viewingPly = cur + 1 >= stateSnapshots.length - 1 ? -1 : cur + 1;
    syncBoardDisplay(); renderPlayerBars(); renderMovesList();
  });
  document.getElementById('btn-hist-last').addEventListener('click', () => {
    if (!match) return;
    viewingPly = -1;
    syncBoardDisplay(); renderPlayerBars(); renderMovesList();
  });
  document.getElementById('btn-flip-board').addEventListener('click', () => {
    boardView.flip();
    renderPlayerBars();
    renderClocks();
  });

  // In-game Actions (Undo / Draw / Resign)
  document.getElementById('btn-undo-move').addEventListener('click', () => {
    if (!match || match.finished) return;
    if (match.mode === 'online') {
      showToast('온라인 대국에서는 무르기를 사용할 수 없습니다.', 'error');
      return;
    }
    const stepsBack = match.mode === 'ai' ? 2 : 1;
    if (stateSnapshots.length <= stepsBack) {
      showToast('무를 수 있는 이전 수가 없습니다.');
      return;
    }
    activeAiReqId++;
    aiThinking = false;
    stateSnapshots.splice(stateSnapshots.length - stepsBack, stepsBack);
    match.state = stateSnapshots[stateSnapshots.length - 1];
    viewingPly = -1;
    boardView.clearPremoves();
    syncBoardDisplay(); renderMovesList(); renderPlayerBars(); renderClocks();
    showToast('이전 수로 무르기를 적용했습니다.');
  });

  document.getElementById('btn-offer-draw').addEventListener('click', () => {
    if (!match || match.finished) return;
    if (match.mode === 'online') {
      mpClient.sendAction('offer_draw');
      showToast('상대방에게 무승부를 제안했습니다.');
    } else if (match.mode === 'local') {
      finishMatch('draw', '합의 무승부');
    } else {
      const mat = getMaterialSummary(match.state);
      const myCol = Array.from(match.playerColors)[0];
      const myAdv = myCol === 'w' ? mat.diff : -mat.diff;
      if (match.state.history.length >= 16 && myAdv >= -1) {
        finishMatch('draw', `${match.bot.name}이(가) 무승부를 수락했습니다.`);
      } else {
        showToast(`${match.bot.name}이(가) 무승부 제안을 거절했습니다!`);
      }
    }
  });

  document.getElementById('btn-resign').addEventListener('click', () => {
    if (!match || match.finished) return;
    if (!confirm('정말 기권하시겠습니까?')) return;
    if (match.mode === 'online') {
      const myCol = Array.from(match.playerColors)[0];
      const oppCol = myCol === 'w' ? 'b' : 'w';
      mpClient.sendAction('resign', { winner: oppCol });
      finishMatch(oppCol, '기권패');
    } else if (match.mode === 'ai') {
      finishMatch(match.aiColor, '기권패');
    } else {
      const winner = match.state.turn === 'w' ? 'b' : 'w';
      finishMatch(winner, '기권');
    }
  });

  // Quick Emote Buttons (👎 역따봉 등)
  document.querySelectorAll('.emote-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const emote = btn.dataset.emote;
      if (!emote) return;
      soundManager.play('premove');
      addChatMessage(store.data.profile.nickname, emote, true);
      showEmoteBubble('bottom', emote);
      if (match && match.mode === 'online') {
        mpClient.sendAction('chat', {
          fromName: store.data.profile.nickname,
          text: emote,
          isEmote: true,
          emote
        });
      } else if (match && match.mode === 'ai' && !match.finished) {
        const replies = emote === '👎' ? ['🤔', '🔥', '😂'] : ['👍', '👏', '🤝'];
        const reply = replies[Math.floor(Math.random() * replies.length)];
        setTimeout(() => {
          if (match && match.mode === 'ai' && !match.finished) {
            addChatMessage(match.bot.name, reply, true);
            showEmoteBubble('top', reply);
          }
        }, 700);
      }
    });
  });

  // Chat Form
  document.getElementById('chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const inp = document.getElementById('chat-input');
    const txt = inp.value.trim();
    if (!txt) return;
    inp.value = '';
    addChatMessage(store.data.profile.nickname, txt);
    if (match && match.mode === 'online') {
      mpClient.sendAction('chat', { fromName: store.data.profile.nickname, text: txt });
    }
  });

  // Game Over Modal Buttons
  document.getElementById('btn-go-close').addEventListener('click', () => {
    document.getElementById('modal-gameover').style.display = 'none';
  });
  document.getElementById('btn-go-rematch').addEventListener('click', () => {
    document.getElementById('modal-gameover').style.display = 'none';
    if (!match) return;
    if (match.mode === 'online') {
      mpClient.sendAction('rematch_request');
      showToast('상대방에게 재대결을 요청했습니다!');
    } else if (match.mode === 'ai') {
      document.getElementById('btn-start-ai').click();
    } else {
      document.getElementById('btn-start-local').click();
    }
  });

  // Auth Modal Wiring
  document.getElementById('btn-open-auth')?.addEventListener('click', () => openAuthModal('login'));
  document.getElementById('btn-open-auth-m')?.addEventListener('click', () => openAuthModal('login'));
  document.getElementById('btn-close-auth')?.addEventListener('click', () => {
    document.getElementById('modal-auth').style.display = 'none';
  });
  document.querySelectorAll('.auth-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      activeAuthTab = btn.dataset.authtab;
      renderAuthModalState();
    });
  });
  document.getElementById('auth-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const u = document.getElementById('auth-username').value.trim();
    const p = document.getElementById('auth-password').value;
    const errEl = document.getElementById('auth-error-msg');
    const submitBtn = document.getElementById('btn-auth-submit');
    errEl.style.display = 'none';
    submitBtn.disabled = true;
    try {
      const res = activeAuthTab === 'signup'
        ? await store.signupAccount(u, p)
        : await store.loginAccount(u, p);
      if (!res.ok) {
        errEl.textContent = res.message;
        errEl.style.display = 'block';
        return;
      }
      document.getElementById('auth-password').value = '';
      document.getElementById('modal-auth').style.display = 'none';
      refreshWalletUI();
      renderPlayerBars();
      syncBoardDisplay();
      syncIdentityToMultiplayer();
      if (activeView === 'home') homeView.render();
      else if (activeView === 'deck') deckBuilderView.render();
      else if (activeView === 'leaderboard') renderLeaderboardView(document.getElementById('leaderboard-root'));
      showToast(activeAuthTab === 'signup'
        ? `🎉 ${res.user.username}님 가입 완료! 현재 데이터가 클라우드에 저장되었습니다.`
        : `☁️ ${res.user.username}님 환영합니다! 저장된 데이터를 불러왔습니다.`, 'gold');
    } finally {
      submitBtn.disabled = false;
    }
  });
  document.getElementById('btn-cloud-sync-now')?.addEventListener('click', async () => {
    const r = await store.syncCloudNow();
    if (r.ok) {
      renderAuthModalState();
      showToast('☁️ 클라우드에 최신 데이터가 저장되었습니다!', 'gold');
    } else {
      showToast(r.message || '저장에 실패했습니다.', 'error');
    }
  });
  document.getElementById('btn-auth-logout')?.addEventListener('click', async () => {
    const r = await store.logoutAccount();
    document.getElementById('modal-auth').style.display = 'none';
    refreshWalletUI();
    renderPlayerBars();
    syncBoardDisplay();
    syncIdentityToMultiplayer();
    if (activeView === 'home') homeView.render();
    else if (activeView === 'deck') deckBuilderView.render();
    showToast(`로그아웃되었습니다. 게스트(${r.guestName}) 모드로 전환됩니다.`);
  });

  // Settings Modal Wiring
  document.getElementById('btn-open-settings').addEventListener('click', openSettingsModal);
  document.getElementById('btn-open-settings-m')?.addEventListener('click', openSettingsModal);
  document.getElementById('btn-close-settings').addEventListener('click', () => {
    document.getElementById('modal-settings').style.display = 'none';
  });
  document.getElementById('btn-save-nick').addEventListener('click', () => {
    const nick = document.getElementById('set-nickname').value.trim();
    if (!nick) return;
    store.updateProfile(nick);
    mpClient.updateHello({
      playerId: store.data.profile.id,
      name: nick,
      rating: store.data.profile.ratings[selectedTC.cat] || 1200,
      deck: store.getActiveDeck().slots
    });
    renderPlayerBars();
    showToast(`닉네임이 "${nick}"(으)로 변경되었습니다.`);
  });
  document.getElementById('set-theme').addEventListener('change', (e) => store.updateSettings({ boardTheme: e.target.value }));
  document.getElementById('set-premove').addEventListener('change', (e) => store.updateSettings({ premoveEnabled: e.target.checked }));
  document.getElementById('set-autoqueen').addEventListener('change', (e) => store.updateSettings({ autoQueen: e.target.checked }));
  document.getElementById('set-legal').addEventListener('change', (e) => store.updateSettings({ showLegalMoves: e.target.checked }));
  document.getElementById('set-badges').addEventListener('change', (e) => store.updateSettings({ showPieceBadges: e.target.checked }));
  document.getElementById('set-sound').addEventListener('change', (e) => store.updateSettings({ soundEnabled: e.target.checked }));

  // Render initial Official Homepage, restore cloud session if logged in, & auto-join ?room=CODE invite
  homeView.render();
  store.restoreSessionFromServer().then((res) => {
    if (res.loggedIn) {
      refreshWalletUI();
      renderPlayerBars();
      syncBoardDisplay();
      syncIdentityToMultiplayer();
      if (activeView === 'home') homeView.render();
    }
    store.syncLeaderboardToServer();
  });
  const roomParam = new URLSearchParams(location.search).get('room');
  if (roomParam) {
    const cleanRoom = roomParam.trim().toUpperCase();
    switchView('play', 'online');
    document.getElementById('input-room-code').value = cleanRoom;
    setTimeout(() => {
      const deck = store.getActiveDeck();
      if (validateDeck(deck.slots, 39, store.data.inventory).valid) {
        mpClient.joinRoom(cleanRoom, deck.slots);
        showToast(`초대 방 [${cleanRoom}]에 연결 중...`);
      }
    }, 900);
  }
  console.log(`[cheese.com] Loaded ${ALL_PIECES.length} fairy chess pieces successfully.`);
}

bootstrap();
