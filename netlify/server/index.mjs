import crypto from "node:crypto";
import { upgradeWebSocket, onShutdown, getWebSockets } from "@netlify/server";
import { getDatabase } from "@netlify/database";

export const config = {
  path: ["/ws", "/api/*"],
};

const SEED_BOTS = [
  { id: "bot_omega", name: "매그너스 [AI]", rating: 2400, wins: 148, losses: 6, draws: 12, isBot: true },
  { id: "bot_athena", name: "빅터 [AI]", rating: 2000, wins: 112, losses: 18, draws: 15, isBot: true },
  { id: "bot_kaspa", name: "소피아 [AI]", rating: 1600, wins: 84, losses: 31, draws: 9, isBot: true },
  { id: "bot_hans", name: "다니엘 [AI]", rating: 1200, wins: 52, losses: 44, draws: 11, isBot: true },
  { id: "bot_elena", name: "엘레나 [AI]", rating: 800, wins: 29, losses: 55, draws: 6, isBot: true },
  { id: "bot_martin", name: "마틴 [AI]", rating: 400, wins: 11, losses: 78, draws: 4, isBot: true },
];

// Lazy Netlify DB accessor (keeps cold start fast; idle timeout < 60s per Netlify Server limits)
let dbInstance = null;
let dbUnavailable = false;

function getDb() {
  if (dbUnavailable) return null;
  if (dbInstance) return dbInstance;
  try {
    const db = getDatabase();
    if (db?.pool?.options) {
      db.pool.options.idleTimeoutMillis = 25000;
    }
    dbInstance = db;
    return dbInstance;
  } catch (err) {
    console.warn("[cheese.com] Netlify Database unavailable, using memory fallback:", err?.message || err);
    dbUnavailable = true;
    return null;
  }
}

// Graceful shutdown: notify live WebSockets (1012 triggers immediate reconnect) and drain pool
onShutdown(async ({ drained }) => {
  for (const s of getWebSockets()) {
    try {
      s.close(1012, "Server restarting");
    } catch {}
  }
  await drained;
  try {
    if (dbInstance?.pool) await dbInstance.pool.end();
  } catch {}
});

// In-memory fallback stores (used only if DB is not provisioned yet)
const memUsersById = new Map();
const memUsersByLower = new Map();
const memSessions = new Map();
const memLeaderboard = new Map(SEED_BOTS.map((b) => [b.id, { ...b }]));

// Real-time WebSocket multiplayer lobby & match state
const clients = new Map();
const rooms = new Map();
const matchQueue = [];
let nextClientSeq = 1;
let nextMatchSeq = 1;

function computeTier(rating) {
  if (rating >= 2300) return "페어리 챌린저";
  if (rating >= 2000) return "그랜드마스터";
  if (rating >= 1800) return "마스터";
  if (rating >= 1600) return "다이아몬드";
  if (rating >= 1400) return "플래티넘";
  if (rating >= 1200) return "골드";
  if (rating >= 1000) return "실버";
  return "브론즈";
}

function jsonRes(body, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, keyHex] = stored.split(":");
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(keyHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function extractBearer(req) {
  const auth = req.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return "";
}

function extractTopStats(gameState, fallbackName) {
  const p = gameState?.profile || {};
  const r = p.ratings || {};
  const st = p.stats || {};
  const topRating = Math.max(
    Number(r.bullet) || 1200,
    Number(r.blitz) || 1200,
    Number(r.rapid) || 1200
  );
  return {
    name: String(p.nickname || fallbackName || "user").slice(0, 18),
    rating: Math.max(100, Math.min(4000, Math.round(topRating))),
    wins: Math.max(0, Number(st.wins) || 0),
    losses: Math.max(0, Number(st.losses) || 0),
    draws: Math.max(0, Number(st.draws) || 0),
  };
}

// ==================== STORAGE HELPERS (DB WITH FALLBACK) ====================
async function upsertLeaderboardEntry(entry) {
  const id = String(entry.id || "").trim().slice(0, 64);
  if (!id) return;
  const name = String(entry.name || "user").trim().slice(0, 24) || "user";
  const rating = Math.max(100, Math.min(4000, Math.round(Number(entry.rating) || 1200)));
  const wins = Math.max(0, Math.round(Number(entry.wins) || 0));
  const losses = Math.max(0, Math.round(Number(entry.losses) || 0));
  const draws = Math.max(0, Math.round(Number(entry.draws) || 0));
  const isBot = !!entry.isBot;

  memLeaderboard.set(id, { id, name, rating, wins, losses, draws, isBot });

  const db = getDb();
  if (!db) return;
  try {
    await db.sql`
      INSERT INTO cheese_leaderboard (id, name, rating, wins, losses, draws, is_bot, updated_at)
      VALUES (${id}, ${name}, ${rating}, ${wins}, ${losses}, ${draws}, ${isBot}, NOW())
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        rating = EXCLUDED.rating,
        wins = EXCLUDED.wins,
        losses = EXCLUDED.losses,
        draws = EXCLUDED.draws,
        updated_at = NOW()
    `;
  } catch (err) {
    console.error("[cheese.com] leaderboard upsert error:", err?.message || err);
  }
}

async function fetchLeaderboard() {
  const db = getDb();
  if (db) {
    try {
      const rows = await db.sql`
        SELECT id, name, rating, wins, losses, draws, is_bot
        FROM cheese_leaderboard
        ORDER BY rating DESC
        LIMIT 50
      `;
      return rows.map((r) => ({
        id: r.id,
        name: r.name,
        rating: Number(r.rating) || 1200,
        wins: Number(r.wins) || 0,
        losses: Number(r.losses) || 0,
        draws: Number(r.draws) || 0,
        isBot: !!r.is_bot,
        tier: computeTier(Number(r.rating) || 1200),
      }));
    } catch (err) {
      console.error("[cheese.com] leaderboard query error:", err?.message || err);
    }
  }

  return Array.from(memLeaderboard.values())
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 50)
    .map((e) => ({ ...e, tier: computeTier(e.rating) }));
}

async function resolveSession(token) {
  if (!token) return null;
  const db = getDb();
  if (db) {
    try {
      const rows = await db.sql`
        SELECT u.id, u.username, u.game_state
        FROM cheese_sessions s
        JOIN cheese_users u ON u.id = s.user_id
        WHERE s.token = ${token} AND s.expires_at > NOW()
        LIMIT 1
      `;
      if (rows.length > 0) {
        return {
          id: rows[0].id,
          username: rows[0].username,
          gameState: rows[0].game_state,
        };
      }
      return null;
    } catch (err) {
      console.error("[cheese.com] session query error:", err?.message || err);
    }
  }

  const sess = memSessions.get(token);
  if (!sess || sess.expiresAt < Date.now()) {
    memSessions.delete(token);
    return null;
  }
  const u = memUsersById.get(sess.userId);
  if (!u) return null;
  return { id: u.id, username: u.username, gameState: u.gameState };
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  memSessions.set(token, { userId, expiresAt: expiresAt.getTime() });

  const db = getDb();
  if (db) {
    try {
      await db.sql`
        INSERT INTO cheese_sessions (token, user_id, expires_at)
        VALUES (${token}, ${userId}, ${expiresAt.toISOString()})
      `;
    } catch (err) {
      console.error("[cheese.com] createSession error:", err?.message || err);
    }
  }
  return token;
}

// ==================== AUTH & CLOUD HTTP ROUTES ====================
async function handleSignup(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return jsonRes({ ok: false, message: "잘못된 요청 형식입니다." }, 400);
  }

  const username = String(body.username || "").trim();
  const password = String(body.password || "");
  if (username.length < 2 || username.length > 18) {
    return jsonRes({ ok: false, message: "아이디는 2~18자로 입력해 주세요." }, 400);
  }
  if (!/^[a-zA-Z0-9가-힣_-]+$/.test(username)) {
    return jsonRes({ ok: false, message: "아이디는 한글, 영문, 숫자, _, - 만 사용할 수 있습니다." }, 400);
  }
  if (password.length < 4 || password.length > 64) {
    return jsonRes({ ok: false, message: "비밀번호는 4자 이상 입력해 주세요." }, 400);
  }

  const lower = username.toLowerCase();
  const id = "U_" + crypto.randomBytes(6).toString("hex").toUpperCase();
  const passwordHash = hashPassword(password);

  const gameState = body.initialState && typeof body.initialState === "object" ? body.initialState : {};
  gameState.profile = { ...(gameState.profile || {}), id, nickname: username };
  const stats = extractTopStats(gameState, username);

  const db = getDb();
  if (db) {
    try {
      const existing = await db.sql`
        SELECT id FROM cheese_users WHERE username_lower = ${lower} LIMIT 1
      `;
      if (existing.length > 0) {
        return jsonRes({ ok: false, message: "이미 사용 중인 아이디입니다." }, 409);
      }
      await db.sql`
        INSERT INTO cheese_users (id, username, username_lower, password_hash, game_state, rating, wins, losses, draws)
        VALUES (${id}, ${username}, ${lower}, ${passwordHash}, ${JSON.stringify(gameState)}::jsonb, ${stats.rating}, ${stats.wins}, ${stats.losses}, ${stats.draws})
      `;
    } catch (err) {
      if (String(err?.message || "").includes("duplicate")) {
        return jsonRes({ ok: false, message: "이미 사용 중인 아이디입니다." }, 409);
      }
      console.error("[cheese.com] signup DB error:", err?.message || err);
      return jsonRes({ ok: false, message: "계정 생성 중 서버 오류가 발생했습니다." }, 500);
    }
  } else {
    if (memUsersByLower.has(lower)) {
      return jsonRes({ ok: false, message: "이미 사용 중인 아이디입니다." }, 409);
    }
    const rec = { id, username, usernameLower: lower, passwordHash, gameState };
    memUsersById.set(id, rec);
    memUsersByLower.set(lower, rec);
  }

  const token = await createSession(id);
  await upsertLeaderboardEntry({ id, name: stats.name, rating: stats.rating, wins: stats.wins, losses: stats.losses, draws: stats.draws, isBot: false });

  return jsonRes({
    ok: true,
    token,
    user: { id, username },
    gameState,
  }, 201);
}

async function handleLogin(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return jsonRes({ ok: false, message: "잘못된 요청 형식입니다." }, 400);
  }

  const username = String(body.username || "").trim();
  const password = String(body.password || "");
  if (!username || !password) {
    return jsonRes({ ok: false, message: "아이디와 비밀번호를 입력해 주세요." }, 400);
  }

  const lower = username.toLowerCase();
  let userRec = null;

  const db = getDb();
  if (db) {
    try {
      const rows = await db.sql`
        SELECT id, username, password_hash, game_state
        FROM cheese_users
        WHERE username_lower = ${lower}
        LIMIT 1
      `;
      if (rows.length > 0) {
        userRec = {
          id: rows[0].id,
          username: rows[0].username,
          passwordHash: rows[0].password_hash,
          gameState: rows[0].game_state,
        };
      }
    } catch (err) {
      console.error("[cheese.com] login DB error:", err?.message || err);
      return jsonRes({ ok: false, message: "로그인 처리 중 오류가 발생했습니다." }, 500);
    }
  } else {
    userRec = memUsersByLower.get(lower) || null;
  }

  if (!userRec || !verifyPassword(password, userRec.passwordHash)) {
    return jsonRes({ ok: false, message: "아이디 또는 비밀번호가 일치하지 않습니다." }, 401);
  }

  const token = await createSession(userRec.id);
  return jsonRes({
    ok: true,
    token,
    user: { id: userRec.id, username: userRec.username },
    gameState: userRec.gameState,
  });
}

async function handleLogout(req) {
  const token = extractBearer(req);
  if (token) {
    memSessions.delete(token);
    const db = getDb();
    if (db) {
      try {
        await db.sql`DELETE FROM cheese_sessions WHERE token = ${token}`;
      } catch {}
    }
  }
  return jsonRes({ ok: true });
}

async function handleCloudMe(req) {
  const token = extractBearer(req);
  const user = await resolveSession(token);
  if (!user) {
    return jsonRes({ ok: false, message: "로그인이 필요합니다." }, 401);
  }
  return jsonRes({
    ok: true,
    user: { id: user.id, username: user.username },
    gameState: user.gameState,
  });
}

async function handleCloudSave(req) {
  const token = extractBearer(req);
  const user = await resolveSession(token);
  if (!user) {
    return jsonRes({ ok: false, message: "로그인 세션이 만료되었습니다." }, 401);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return jsonRes({ ok: false, message: "저장 데이터 형식이 잘못되었습니다." }, 400);
  }

  const gameState = body.gameState;
  if (!gameState || typeof gameState !== "object") {
    return jsonRes({ ok: false, message: "저장할 게임 상태가 없습니다." }, 400);
  }

  const serialized = JSON.stringify(gameState);
  if (serialized.length > 450000) {
    return jsonRes({ ok: false, message: "저장 데이터 크기가 제한을 초과했습니다." }, 413);
  }

  gameState.profile = { ...(gameState.profile || {}), id: user.id };
  const stats = extractTopStats(gameState, user.username);

  const db = getDb();
  if (db) {
    try {
      await db.sql`
        UPDATE cheese_users
        SET game_state = ${JSON.stringify(gameState)}::jsonb,
            rating = ${stats.rating},
            wins = ${stats.wins},
            losses = ${stats.losses},
            draws = ${stats.draws},
            updated_at = NOW()
        WHERE id = ${user.id}
      `;
    } catch (err) {
      console.error("[cheese.com] cloud save DB error:", err?.message || err);
      return jsonRes({ ok: false, message: "클라우드 저장에 실패했습니다." }, 500);
    }
  } else {
    const rec = memUsersById.get(user.id);
    if (rec) rec.gameState = gameState;
  }

  await upsertLeaderboardEntry({
    id: user.id,
    name: stats.name,
    rating: stats.rating,
    wins: stats.wins,
    losses: stats.losses,
    draws: stats.draws,
    isBot: false,
  });

  return jsonRes({ ok: true, savedAt: Date.now() });
}

// ==================== REAL-TIME WEBSOCKET MULTIPLAYER ====================
function sendWs(session, obj) {
  if (!session || !session.connected || session.socket.readyState !== 1) return;
  try {
    session.socket.send(typeof obj === "string" ? obj : JSON.stringify(obj));
  } catch {
    session.connected = false;
  }
}

function buildPublicRoomList() {
  const list = [];
  for (const r of rooms.values()) {
    if (!r.isPublic || r.started) continue;
    const host = clients.get(r.hostId);
    if (!host || !host.connected) continue;
    list.push({
      code: r.code,
      hostName: host.name,
      hostRating: host.rating,
      timeControl: r.timeControl,
      budgetCap: r.budgetCap,
      isRated: r.isRated,
    });
  }
  return list;
}

function broadcastOnlineStats() {
  const payload = JSON.stringify({
    type: "online_stats",
    onlinePlayers: clients.size,
    queueCount: matchQueue.length,
  });
  for (const s of clients.values()) {
    sendWs(s, payload);
  }
}

function broadcastRoomListToLobby() {
  const payload = JSON.stringify({
    type: "room_list",
    rooms: buildPublicRoomList(),
    onlinePlayers: clients.size,
  });
  for (const s of clients.values()) {
    if (!s.roomCode) sendWs(s, payload);
  }
}

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = "";
    for (let i = 0; i < 4; i++) code += chars[Math.floor(Math.random() * chars.length)];
    if (!rooms.has(code)) return code;
  }
  return "C" + String(nextMatchSeq % 999).padStart(3, "0");
}

function removeFromQueue(clientId) {
  for (let i = matchQueue.length - 1; i >= 0; i--) {
    if (matchQueue[i].clientId === clientId) matchQueue.splice(i, 1);
  }
}

function getOpponent(room, myClientId) {
  const oppId = room.whiteClientId === myClientId ? room.blackClientId : room.whiteClientId;
  return oppId ? clients.get(oppId) || null : null;
}

function broadcastMatchStart(room, w, b) {
  const common = {
    matchId: room.matchId,
    roomCode: room.code,
    timeControl: room.timeControl,
    timeMs: room.timeMs,
    incrementMs: room.incrementMs,
    budgetCap: room.budgetCap,
    isRated: room.isRated,
    whitePlayer: { id: w.playerId, name: w.name, rating: w.rating, avatar: w.avatar },
    blackPlayer: { id: b.playerId, name: b.name, rating: b.rating, avatar: b.avatar },
    whiteDeck: room.whiteDeck || {},
    blackDeck: room.blackDeck || {},
  };
  sendWs(w, { type: "match_start", yourColor: "w", ...common });
  sendWs(b, { type: "match_start", yourColor: "b", ...common });
}

function applyRatedResult(room, winner) {
  const w = clients.get(room.whiteClientId);
  const b = clients.get(room.blackClientId);
  if (!w || !b) return;
  const expectedW = 1 / (1 + Math.pow(10, (b.rating - w.rating) / 400));
  const scoreW = winner === "w" ? 1 : winner === "draw" ? 0.5 : 0;
  const deltaW = Math.round(32 * (scoreW - expectedW));
  const deltaB = -deltaW;
  w.rating = Math.max(100, w.rating + deltaW);
  b.rating = Math.max(100, b.rating + deltaB);
  const payload = {
    type: "rating_update",
    winner,
    whiteRating: w.rating,
    whiteDelta: deltaW,
    blackRating: b.rating,
    blackDelta: deltaB,
  };
  sendWs(w, payload);
  sendWs(b, payload);
}

function leaveCurrentRoom(session, notifyOpponent) {
  if (!session.roomCode) return;
  const code = session.roomCode;
  session.roomCode = null;
  const room = rooms.get(code);
  if (!room) return;

  const opp = getOpponent(room, session.id);
  if (notifyOpponent && opp && opp.connected && room.started && !room.finished) {
    room.finished = true;
    const winner = room.whiteClientId === session.id ? "b" : "w";
    sendWs(opp, { type: "opponent_disconnected", winner });
    if (room.isRated) applyRatedResult(room, winner);
    opp.roomCode = null;
  }
  rooms.delete(code);
}

function handleWsMessage(session, rawText) {
  let msg;
  try {
    msg = JSON.parse(rawText);
  } catch {
    return;
  }
  if (!msg || typeof msg.type !== "string") return;

  switch (msg.type) {
    case "hello": {
      if (msg.playerId) session.playerId = String(msg.playerId).slice(0, 64);
      if (msg.name) session.name = String(msg.name).slice(0, 24);
      if (msg.avatar) session.avatar = String(msg.avatar).slice(0, 24);
      if (typeof msg.rating === "number") session.rating = Math.max(100, Math.round(msg.rating));
      if (msg.deck && typeof msg.deck === "object") session.deck = msg.deck;
      sendWs(session, {
        type: "hello_ok",
        onlinePlayers: clients.size,
        rooms: buildPublicRoomList(),
      });
      break;
    }

    case "list_rooms": {
      sendWs(session, {
        type: "room_list",
        rooms: buildPublicRoomList(),
        onlinePlayers: clients.size,
      });
      break;
    }

    case "join_queue": {
      const tc = String(msg.timeControl || "5+0");
      const timeMs = Number(msg.timeMs) || 300000;
      const incrementMs = Number(msg.incrementMs) || 0;
      const budgetCap = Number(msg.budgetCap) || 39;
      if (msg.deck && typeof msg.deck === "object") session.deck = msg.deck;

      leaveCurrentRoom(session, false);
      removeFromQueue(session.id);

      let oppIdx = -1;
      for (let i = 0; i < matchQueue.length; i++) {
        const cand = matchQueue[i];
        const peer = clients.get(cand.clientId);
        if (cand.clientId !== session.id && cand.timeControl === tc && cand.budgetCap === budgetCap && peer && peer.connected) {
          oppIdx = i;
          break;
        }
      }

      if (oppIdx === -1) {
        matchQueue.push({
          clientId: session.id,
          timeControl: tc,
          timeMs,
          incrementMs,
          budgetCap,
          deck: session.deck,
        });
        sendWs(session, { type: "queue_joined", timeControl: tc, queueCount: matchQueue.length });
        broadcastOnlineStats();
      } else {
        const oppEntry = matchQueue.splice(oppIdx, 1)[0];
        const opp = clients.get(oppEntry.clientId);
        if (opp) {
          const swap = Math.random() < 0.5;
          const w = swap ? session : opp;
          const b = swap ? opp : session;
          const wDeck = swap ? session.deck : oppEntry.deck;
          const bDeck = swap ? oppEntry.deck : session.deck;
          const code = generateRoomCode();
          const room = {
            code,
            matchId: "M" + nextMatchSeq++,
            hostId: w.id,
            whiteClientId: w.id,
            blackClientId: b.id,
            whiteDeck: wDeck,
            blackDeck: bDeck,
            timeControl: tc,
            timeMs,
            incrementMs,
            budgetCap,
            isPublic: false,
            isRated: true,
            started: true,
            finished: false,
            rematchVotes: new Set(),
          };
          rooms.set(code, room);
          w.roomCode = code;
          b.roomCode = code;
          broadcastMatchStart(room, w, b);
          broadcastOnlineStats();
        }
      }
      break;
    }

    case "leave_queue": {
      removeFromQueue(session.id);
      sendWs(session, { type: "queue_left" });
      broadcastOnlineStats();
      break;
    }

    case "create_room": {
      const tc = String(msg.timeControl || "5+0");
      const timeMs = Number(msg.timeMs) || 300000;
      const incrementMs = Number(msg.incrementMs) || 0;
      const budgetCap = Number(msg.budgetCap) || 39;
      const isPublic = msg.isPublic !== false;
      const isRated = msg.isRated !== false;
      if (msg.deck && typeof msg.deck === "object") session.deck = msg.deck;

      removeFromQueue(session.id);
      leaveCurrentRoom(session, false);

      const code = generateRoomCode();
      const room = {
        code,
        matchId: "M" + nextMatchSeq++,
        hostId: session.id,
        whiteClientId: session.id,
        blackClientId: null,
        whiteDeck: session.deck,
        blackDeck: null,
        timeControl: tc,
        timeMs,
        incrementMs,
        budgetCap,
        isPublic,
        isRated,
        started: false,
        finished: false,
        rematchVotes: new Set(),
      };
      rooms.set(code, room);
      session.roomCode = code;

      sendWs(session, { type: "room_created", code, timeControl: tc, budgetCap, isPublic });
      broadcastRoomListToLobby();
      break;
    }

    case "join_room": {
      const code = String(msg.code || "").trim().toUpperCase();
      if (!code) {
        sendWs(session, { type: "error", message: "방 코드를 입력해 주세요." });
        return;
      }
      if (msg.deck && typeof msg.deck === "object") session.deck = msg.deck;
      const room = rooms.get(code);
      if (!room) {
        sendWs(session, { type: "error", message: `존재하지 않는 방 코드입니다: ${code}` });
        return;
      }
      if (room.started || room.blackClientId) {
        sendWs(session, { type: "error", message: "이미 대국이 진행 중인 방입니다." });
        return;
      }
      if (room.hostId === session.id) {
        sendWs(session, { type: "error", message: "본인이 만든 방에는 참가할 수 없습니다." });
        return;
      }
      const host = clients.get(room.hostId);
      if (!host || !host.connected) {
        rooms.delete(code);
        sendWs(session, { type: "error", message: "방장이 연결을 종료했습니다." });
        return;
      }

      removeFromQueue(session.id);
      leaveCurrentRoom(session, false);
      room.blackClientId = session.id;
      room.blackDeck = session.deck;
      room.started = true;
      session.roomCode = code;

      broadcastMatchStart(room, host, session);
      broadcastRoomListToLobby();
      break;
    }

    case "leave_room": {
      leaveCurrentRoom(session, true);
      broadcastRoomListToLobby();
      break;
    }

    case "game_move": {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      const opp = getOpponent(room, session.id);
      if (opp) sendWs(opp, msg);
      break;
    }

    case "game_action": {
      if (!session.roomCode) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;
      const opp = getOpponent(room, session.id);
      const action = msg.action;

      if (action === "chat" || action === "offer_draw" || action === "decline_draw") {
        if (opp) sendWs(opp, msg);
        return;
      }

      if (action === "resign" || action === "accept_draw" || action === "timeout" || action === "game_over") {
        if (opp) sendWs(opp, msg);
        if (!room.finished) {
          room.finished = true;
          let winner = msg.winner;
          if (action === "resign") winner = room.whiteClientId === session.id ? "b" : "w";
          else if (action === "accept_draw") winner = "draw";
          if (room.isRated && winner) applyRatedResult(room, winner);
        }
        return;
      }

      if (action === "rematch_request") {
        room.rematchVotes.add(session.id);
        if (room.rematchVotes.size >= 2) {
          room.rematchVotes.clear();
          room.finished = false;
          const tmpId = room.whiteClientId;
          room.whiteClientId = room.blackClientId;
          room.blackClientId = tmpId;
          const tmpDeck = room.whiteDeck;
          room.whiteDeck = room.blackDeck;
          room.blackDeck = tmpDeck;
          room.matchId = "M" + nextMatchSeq++;
          const w = clients.get(room.whiteClientId);
          const b = clients.get(room.blackClientId);
          if (w && b) broadcastMatchStart(room, w, b);
        } else if (opp) {
          sendWs(opp, { type: "game_action", action: "rematch_offered", fromName: session.name });
        }
      }
      break;
    }

    default:
      break;
  }
}

function cleanupSession(session) {
  if (!session.connected) return;
  session.connected = false;
  clients.delete(session.id);
  removeFromQueue(session.id);
  leaveCurrentRoom(session, true);
  broadcastOnlineStats();
  broadcastRoomListToLobby();
}

// ==================== MAIN NETLIFY SERVER HANDLER ====================
export default async (req, context) => {
  const url = new URL(req.url);
  const path = url.pathname;

  // WebSocket endpoint for live real-time multiplayer
  if (path === "/ws" && req.headers.get("upgrade")?.toLowerCase() === "websocket") {
    const { socket, response } = upgradeWebSocket(req, { idleTimeout: 45 });
    const clientId = "C" + nextClientSeq++;
    const session = {
      id: clientId,
      socket,
      connected: true,
      playerId: "G_" + clientId,
      name: "user" + Math.floor(10000000 + Math.random() * 90000000),
      avatar: "knight",
      rating: 1200,
      deck: {},
      roomCode: null,
    };
    clients.set(clientId, session);

    socket.onopen = () => {
      sendWs(session, {
        type: "welcome",
        clientId,
        onlinePlayers: clients.size,
        rooms: buildPublicRoomList(),
      });
      broadcastOnlineStats();
    };

    // Also send welcome right away if socket is already open
    if (socket.readyState === 1) {
      sendWs(session, {
        type: "welcome",
        clientId,
        onlinePlayers: clients.size,
        rooms: buildPublicRoomList(),
      });
      broadcastOnlineStats();
    }

    socket.onmessage = (event) => {
      const text = typeof event.data === "string" ? event.data : String(event.data || "");
      handleWsMessage(session, text);
    };
    socket.onclose = () => cleanupSession(session);
    socket.onerror = () => cleanupSession(session);

    return response;
  }

  if (path === "/api/info" && req.method === "GET") {
    return jsonRes({
      onlinePlayers: clients.size,
      queueCount: matchQueue.length,
      rooms: buildPublicRoomList(),
      server: "netlify-server",
    });
  }

  if (path === "/api/leaderboard") {
    if (req.method === "POST") {
      try {
        const body = await req.json();
        await upsertLeaderboardEntry(body);
      } catch {}
    }
    const list = await fetchLeaderboard();
    return jsonRes(list);
  }

  if (path === "/api/auth/signup" && req.method === "POST") {
    return handleSignup(req);
  }
  if (path === "/api/auth/login" && req.method === "POST") {
    return handleLogin(req);
  }
  if (path === "/api/auth/logout" && req.method === "POST") {
    return handleLogout(req);
  }
  if (path === "/api/cloud/me" && req.method === "GET") {
    return handleCloudMe(req);
  }
  if (path === "/api/cloud/save" && req.method === "POST") {
    return handleCloudSave(req);
  }

  return jsonRes({ ok: false, message: "Not found" }, 404);
};
