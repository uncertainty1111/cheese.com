// Hybrid Real-Time Multiplayer Client (Zero Firebase, Zero Setup):
// 1. Local/LAN WebSocket Server (/ws) when running via server.ps1
// 2. Global PeerJS WebRTC P2P Room Codes & Quick Matchmaking when hosted on Netlify or selected by user!

const PEER_ROOM_PREFIX = 'FCCHESS26-R-';
const PEER_QUEUE_PREFIX = 'FCCHESS26-Q-';

export class MultiplayerClient {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.transport = 'none'; // 'ws' | 'p2p' | 'none'
    this.wsAvailable = false;
    this.clientId = null;
    this.onlinePlayers = 0;
    this.queueCount = 0;
    this.rooms = [];
    this.reconnectTimer = null;
    this.handlers = {};
    this.lastHelloPayload = null;
    this._wsFailCount = 0;
    this._wsEverConnected = false;
    this._wsManualP2P = false;

    // PeerJS P2P state (for static Netlify hosting & remote internet play)
    this.peer = null;
    this.peerConn = null;
    this.pendingHostMeta = null;
    this.inP2PQueue = false;
    this.p2pCancelled = false;
    this.p2pMatchCtx = null;
    this.p2pRematchVotes = { self: false, peer: false };
  }

  on(event, fn) {
    this.handlers[event] = fn;
  }

  emit(event, payload) {
    if (this.handlers[event]) this.handlers[event](payload);
  }

  connect(helloPayload) {
    this.lastHelloPayload = helloPayload;
    this._wsManualP2P = false;
    this._wsFailCount = 0;
    this.connectWebSocket();
  }

  switchTransportMode(mode) {
    if (mode === 'p2p') {
      this._wsManualP2P = true;
      clearTimeout(this.reconnectTimer);
      if (this.ws) {
        try { this.ws.close(); } catch {}
        this.ws = null;
      }
      this.activateP2PMode();
    } else if (mode === 'ws') {
      this._wsManualP2P = false;
      this._wsFailCount = 0;
      this.cleanupPeer();
      this.connectWebSocket();
    }
  }

  activateP2PMode() {
    this.transport = 'p2p';
    this.connected = true;
    this.emit('status', { connected: true, transport: 'p2p', wsAvailable: this.wsAvailable });
    this.emit('stats', { onlinePlayers: 1, queueCount: 0 });
    this.emit('rooms', []);
  }

  connectWebSocket() {
    clearTimeout(this.reconnectTimer);
    if (this._wsManualP2P) return;

    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      if (this.ws.readyState === WebSocket.OPEN && this.lastHelloPayload) {
        this.send({ type: 'hello', ...this.lastHelloPayload });
      }
      return;
    }

    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}/ws`;
    try {
      this.ws = new WebSocket(url);
    } catch {
      this.wsAvailable = false;
      this.activateP2PMode();
      return;
    }

    this.ws.onopen = () => {
      this._wsFailCount = 0;
      this._wsEverConnected = true;
      this.wsAvailable = true;
      this.transport = 'ws';
      this.connected = true;
      this.emit('status', { connected: true, transport: 'ws', wsAvailable: true });
      if (this.lastHelloPayload) {
        this.send({ type: 'hello', ...this.lastHelloPayload });
      }
    };

    this.ws.onmessage = (ev) => {
      try { this.handleWsMessage(JSON.parse(ev.data)); } catch {}
    };

    this.ws.onclose = (ev) => {
      this.ws = null;
      if (this._wsManualP2P || this.transport === 'p2p') return;
      this._wsFailCount++;
      if (this._wsEverConnected && this._wsFailCount <= 2) {
        const delay = ev && ev.code === 1012 ? 250 : 2000;
        this.reconnectTimer = setTimeout(() => this.connectWebSocket(), delay);
      } else {
        this.wsAvailable = false;
        this.activateP2PMode();
      }
    };

    this.ws.onerror = () => {
      this.wsAvailable = false;
    };
  }

  send(obj) {
    if (this.transport === 'p2p') {
      if (this.peerConn && this.peerConn.open) {
        this.peerConn.send(obj);
        return true;
      }
      return false;
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(JSON.stringify(obj));
    return true;
  }

  handleWsMessage(msg) {
    switch (msg.type) {
      case 'welcome':
      case 'hello_ok':
        if (msg.clientId) this.clientId = msg.clientId;
        this.onlinePlayers = msg.onlinePlayers || 1;
        this.rooms = msg.rooms || [];
        this.emit('stats', { onlinePlayers: this.onlinePlayers, queueCount: this.queueCount });
        this.emit('rooms', this.rooms);
        break;
      case 'online_stats':
        this.onlinePlayers = msg.onlinePlayers || 1;
        this.queueCount = msg.queueCount || 0;
        this.emit('stats', { onlinePlayers: this.onlinePlayers, queueCount: this.queueCount });
        break;
      case 'room_list':
        this.rooms = msg.rooms || [];
        this.emit('rooms', this.rooms);
        break;
      case 'queue_joined':
        this.emit('queue', { inQueue: true, timeControl: msg.timeControl, queueCount: msg.queueCount });
        break;
      case 'queue_left':
        this.emit('queue', { inQueue: false });
        break;
      case 'room_created':
        this.emit('room_created', msg);
        break;
      case 'match_start':
        this.emit('match_start', msg);
        break;
      case 'game_move':
        this.emit('game_move', msg);
        break;
      case 'game_action':
        this.emit('game_action', msg);
        break;
      case 'rating_update':
        this.emit('rating_update', msg);
        break;
      case 'opponent_disconnected':
        this.emit('opponent_disconnected', msg);
        break;
      case 'error':
        this.emit('error', msg.message || '서버 오류가 발생했습니다.');
        break;
      default:
        break;
    }
  }

  // ==================== PEERJS GLOBAL P2P ROOMS & QUEUE ====================
  genCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  tcSlug(tc) {
    return String(tc || '5+0').replace(/[^a-zA-Z0-9]/g, '_');
  }

  cleanupPeer() {
    this.p2pCancelled = true;
    this.inP2PQueue = false;
    try { if (this.peerConn) this.peerConn.close(); } catch {}
    try { if (this.peer) this.peer.destroy(); } catch {}
    this.peerConn = null;
    this.peer = null;
    this.pendingHostMeta = null;
    this.p2pMatchCtx = null;
    this.p2pRematchVotes = { self: false, peer: false };
  }

  wirePeerConn(conn, isHost) {
    this.peerConn = conn;
    this.p2pRematchVotes = { self: false, peer: false };

    conn.on('data', (msg) => {
      if (!msg || !msg.type) return;
      if (msg.type === 'p2p_guest_join' && isHost && this.pendingHostMeta) {
        const h = this.pendingHostMeta;
        const swap = Math.random() < 0.5;
        const wPlayer = swap ? msg.guestPlayer : h.hostPlayer;
        const bPlayer = swap ? h.hostPlayer : msg.guestPlayer;
        const wDeck = swap ? msg.guestDeck : h.hostDeck;
        const bDeck = swap ? h.hostDeck : msg.guestDeck;
        const hostColor = swap ? 'b' : 'w';
        const guestColor = swap ? 'w' : 'b';

        const matchPayload = {
          matchId: 'P2P_' + h.code,
          roomCode: h.code,
          timeControl: h.timeControl,
          timeMs: h.timeMs,
          incrementMs: h.incrementMs,
          budgetCap: h.budgetCap,
          isRated: h.isRated,
          whitePlayer: wPlayer,
          blackPlayer: bPlayer,
          whiteDeck: wDeck,
          blackDeck: bDeck
        };
        this.p2pMatchCtx = { ...matchPayload, myColor: hostColor };
        this.inP2PQueue = false;
        this.pendingHostMeta = null;

        conn.send({ type: 'match_start', yourColor: guestColor, ...matchPayload });
        this.emit('match_start', { yourColor: hostColor, ...matchPayload });
        // Release signaling slot once DataChannel is active (keep DataChannel alive)
        setTimeout(() => {
          try { if (this.peer && !this.peer.disconnected) this.peer.disconnect(); } catch {}
        }, 600);
      } else if (msg.type === 'match_start') {
        this.p2pMatchCtx = { ...msg, myColor: msg.yourColor };
        this.inP2PQueue = false;
        this.emit('match_start', msg);
      } else if (msg.type === 'game_action' && msg.action === 'rematch_request') {
        this.p2pRematchVotes.peer = true;
        if (this.p2pRematchVotes.self && this.p2pRematchVotes.peer && this.p2pMatchCtx) {
          this.triggerP2PRematchSwap();
        } else {
          this.emit('game_action', { action: 'rematch_offered', fromName: msg.fromName || '상대' });
        }
      } else {
        this.handleWsMessage(msg);
      }
    });

    conn.on('close', () => {
      if (this.p2pMatchCtx) {
        const oppWin = this.p2pMatchCtx.myColor === 'w' ? 'b' : 'w';
        this.emit('opponent_disconnected', { winner: oppWin === 'w' ? 'b' : 'w' });
      }
    });
  }

  triggerP2PRematchSwap() {
    if (!this.p2pMatchCtx || !this.peerConn || !this.peerConn.open) return;
    this.p2pRematchVotes = { self: false, peer: false };
    const ctx = this.p2pMatchCtx;
    const swapped = {
      ...ctx,
      matchId: 'P2P_RM_' + Date.now().toString(36),
      whitePlayer: ctx.blackPlayer,
      blackPlayer: ctx.whitePlayer,
      whiteDeck: ctx.blackDeck,
      blackDeck: ctx.whiteDeck
    };
    const myNewColor = ctx.myColor === 'w' ? 'b' : 'w';
    const peerNewColor = myNewColor === 'w' ? 'b' : 'w';
    this.p2pMatchCtx = { ...swapped, myColor: myNewColor };
    this.peerConn.send({ type: 'match_start', yourColor: peerNewColor, ...swapped });
    this.emit('match_start', { yourColor: myNewColor, ...swapped });
  }

  updateHello(payload) {
    this.lastHelloPayload = payload;
    if (this.transport === 'ws') this.send({ type: 'hello', ...payload });
  }

  joinQueue({ timeControl, timeMs, incrementMs, budgetCap, deck }) {
    if (this.transport !== 'p2p') {
      return this.send({ type: 'join_queue', timeControl, timeMs, incrementMs, budgetCap, deck });
    }
    if (typeof window.Peer === 'undefined') {
      this.emit('error', 'P2P 네트워크 라이브러리를 불러오는 중입니다. 잠시 후 다시 시도하세요.');
      return false;
    }

    this.cleanupPeer();
    this.p2pCancelled = false;
    this.inP2PQueue = true;
    const slug = this.tcSlug(timeControl);
    const maxSlots = 3;

    this.emit('queue', { inQueue: true, timeControl, queueCount: 1 });

    // Step 1: Try probing existing waiting peers in slots 0..2
    const tempPeer = new window.Peer();
    this.peer = tempPeer;

    const tryProbeOrHost = (slotIdx) => {
      if (this.p2pCancelled || !this.inP2PQueue) {
        try { tempPeer.destroy(); } catch {}
        return;
      }
      if (slotIdx >= maxSlots) {
        try { tempPeer.destroy(); } catch {}
        claimQueueHostSlot(0);
        return;
      }

      const targetId = `${PEER_QUEUE_PREFIX}${slug}-${slotIdx}`;
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { conn.close(); } catch {}
        tryProbeOrHost(slotIdx + 1);
      }, 1500);

      const conn = tempPeer.connect(targetId, { reliable: true });
      conn.on('open', () => {
        if (settled || this.p2pCancelled) return;
        settled = true;
        clearTimeout(timer);
        this.wirePeerConn(conn, false);
        conn.send({
          type: 'p2p_guest_join',
          guestPlayer: this.lastHelloPayload || { name: '기사', rating: 1200 },
          guestDeck: deck
        });
      });
      conn.on('error', () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        tryProbeOrHost(slotIdx + 1);
      });
    };

    const claimQueueHostSlot = (slotIdx) => {
      if (this.p2pCancelled || !this.inP2PQueue) return;
      if (slotIdx >= maxSlots) {
        // Fallback to direct room creation if all 3 public queue slots are busy
        const fallbackCode = this.genCode();
        this.emit('queue', { inQueue: false });
        this.createRoom({ timeControl, timeMs, incrementMs, budgetCap, isPublic: true, isRated: true, deck, forcedCode: fallbackCode });
        return;
      }
      const hostId = `${PEER_QUEUE_PREFIX}${slug}-${slotIdx}`;
      const hp = new window.Peer(hostId);
      this.peer = hp;
      this.pendingHostMeta = {
        code: 'Q' + slotIdx,
        timeControl, timeMs, incrementMs, budgetCap, isRated: true,
        hostPlayer: this.lastHelloPayload || { name: '기사', rating: 1200 },
        hostDeck: deck
      };
      hp.on('connection', (conn) => {
        if (this.p2pCancelled) { try { conn.close(); } catch {} return; }
        this.wirePeerConn(conn, true);
      });
      hp.on('error', (err) => {
        if (err && err.type === 'unavailable-id') {
          try { hp.destroy(); } catch {}
          claimQueueHostSlot(slotIdx + 1);
        } else if (!this.p2pCancelled) {
          this.emit('queue', { inQueue: false });
          this.emit('error', `P2P 매칭 오류: ${err?.type || err?.message}`);
        }
      });
    };

    tempPeer.on('open', () => tryProbeOrHost(0));
    tempPeer.on('error', (err) => {
      if (err && err.type === 'peer-unavailable') return;
      if (!this.p2pCancelled) {
        this.emit('queue', { inQueue: false });
        this.emit('error', `P2P 서버 접속 오류: ${err?.type || err?.message}`);
      }
    });

    return true;
  }

  leaveQueue() {
    if (this.transport === 'p2p') {
      this.cleanupPeer();
      this.emit('queue', { inQueue: false });
      return true;
    }
    return this.send({ type: 'leave_queue' });
  }

  createRoom({ timeControl, timeMs, incrementMs, budgetCap, isPublic, isRated, deck, forcedCode = null }) {
    if (this.transport === 'p2p') {
      if (typeof window.Peer === 'undefined') {
        this.emit('error', 'P2P 네트워크 라이브러리를 불러오는 중입니다. 잠시 후 다시 시도하세요.');
        return false;
      }
      this.cleanupPeer();
      this.p2pCancelled = false;
      const code = forcedCode || this.genCode();
      this.pendingHostMeta = {
        code, timeControl, timeMs, incrementMs, budgetCap, isRated,
        hostPlayer: this.lastHelloPayload || { name: '호스트', rating: 1200 },
        hostDeck: deck
      };
      this.peer = new window.Peer(PEER_ROOM_PREFIX + code);
      this.peer.on('open', () => {
        this.emit('room_created', { code, timeControl, budgetCap, isPublic: false });
      });
      this.peer.on('connection', (conn) => this.wirePeerConn(conn, true));
      this.peer.on('error', (err) => this.emit('error', `P2P 방 생성 오류: ${err.type || err.message}`));
      return true;
    }
    return this.send({ type: 'create_room', timeControl, timeMs, incrementMs, budgetCap, isPublic, isRated, deck });
  }

  joinRoom(code, deck) {
    const clean = code.trim().toUpperCase();
    if (this.transport === 'p2p') {
      if (typeof window.Peer === 'undefined') {
        this.emit('error', 'P2P 네트워크 라이브러리를 불러오는 중입니다.');
        return false;
      }
      this.cleanupPeer();
      this.p2pCancelled = false;
      this.peer = new window.Peer();
      this.peer.on('open', () => {
        const conn = this.peer.connect(PEER_ROOM_PREFIX + clean, { reliable: true });
        this.wirePeerConn(conn, false);
        conn.on('open', () => {
          conn.send({
            type: 'p2p_guest_join',
            guestPlayer: this.lastHelloPayload || { name: '게스트', rating: 1200 },
            guestDeck: deck
          });
        });
      });
      this.peer.on('error', () => this.emit('error', `방 코드(${clean})에 연결할 수 없습니다.`));
      return true;
    }
    return this.send({ type: 'join_room', code: clean, deck });
  }

  leaveRoom() {
    if (this.transport === 'p2p') {
      this.cleanupPeer();
      return true;
    }
    return this.send({ type: 'leave_room' });
  }

  refreshRooms() {
    if (this.transport === 'p2p') {
      this.emit('rooms', []);
      return true;
    }
    return this.send({ type: 'list_rooms' });
  }

  sendMove(move, wTimeMs, bTimeMs) {
    return this.send({ type: 'game_move', move, wTimeMs, bTimeMs });
  }

  sendAction(action, extra = {}) {
    if (this.transport === 'p2p' && action === 'rematch_request') {
      this.p2pRematchVotes.self = true;
      if (this.p2pRematchVotes.self && this.p2pRematchVotes.peer && this.p2pMatchCtx) {
        this.triggerP2PRematchSwap();
        return true;
      }
      return this.send({
        type: 'game_action',
        action: 'rematch_request',
        fromName: this.lastHelloPayload?.name || '상대'
      });
    }
    return this.send({ type: 'game_action', action, ...extra });
  }
}

export const mpClient = new MultiplayerClient();
