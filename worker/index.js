const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8"
};
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: cors });
const roomCode = () => crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (url.pathname === "/health" && request.method === "GET") {
      return json({ ok: true, service: "flagtone-rooms", durableObjects: "configured" });
    }
    const match = url.pathname.match(/^\/api\/rooms(?:\/([A-Z0-9]{6})(?:\/(join|ws))?)?$/);
    if (!match) return json({ error: "Not found" }, 404);

    if (request.method === "POST" && !match[1]) {
      const body = await request.json().catch(() => ({}));
      const code = roomCode();
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      const result = await stub.fetch("https://room.internal/create", {
        method: "POST", body: JSON.stringify({ name: body.name || "لاعب 1", code })
      });
      const payload = await result.json();
      return json({ ...payload, code }, result.status);
    }

    const code = match[1];
    if (!code) return json({ error: "Room code required" }, 400);
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    if (request.method === "GET" && match[2] === "ws") {
      return stub.fetch(new Request("https://room.internal/ws" + url.search, request));
    }
    if (request.method === "GET") return stub.fetch("https://room.internal/state");
    if (request.method === "POST" && match[2] === "join") {
      const body = await request.json().catch(() => ({}));
      const result = await stub.fetch("https://room.internal/join", {
        method: "POST", body: JSON.stringify({ name: body.name || "لاعب" })
      });
      return new Response(await result.text(), { status: result.status, headers: cors });
    }
    return json({ error: "Method not allowed" }, 405);
  }
};

export class Room {
  constructor(state) {
    this.state = state;
    this.sockets = new Set();
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/create" && request.method === "POST") {
      const existing = await this.state.storage.get("room");
      if (existing) return json({ error: "Room already exists" }, 409);
      const body = await request.json();
      const player = { id: crypto.randomUUID(), name: cleanName(body.name), host: true, connected: false, ready: false, submitted: false, guess: null, score: 0 };
      const room = { code: body.code, status: "waiting", hostId: player.id, players: [player], round: 0, current: null };
      await this.state.storage.put("room", room);
      return json({ code: room.code, playerId: player.id, room: this.publicRoom(room) });
    }

    if (url.pathname === "/join" && request.method === "POST") {
      const room = await this.getRoom();
      if (!room) return json({ error: "Room not found" }, 404);
      if (room.status !== "waiting") return json({ error: "اللعبة بدأت بالفعل" }, 409);
      if (room.players.length >= 4) return json({ error: "الغرفة مكتملة" }, 409);
      const player = { id: crypto.randomUUID(), name: cleanName((await request.json()).name), host: false, connected: false, ready: false, submitted: false, guess: null, score: 0 };
      room.players.push(player);
      await this.save(room);
      this.broadcast({ type: "room", room: this.publicRoom(room) });
      return json({ playerId: player.id, room: this.publicRoom(room) });
    }

    if (url.pathname === "/state") {
      const room = await this.getRoom();
      return room ? json({ room: this.publicRoom(room) }) : json({ error: "Room not found" }, 404);
    }

    if (url.pathname === "/ws") return this.connect(request);
    return json({ error: "Not found" }, 404);
  }

  async connect(request) {
    if (request.headers.get("Upgrade") !== "websocket") return json({ error: "WebSocket upgrade required" }, 426);
    const room = await this.getRoom();
    if (!room) return json({ error: "Room not found" }, 404);
    const playerId = new URL(request.url).searchParams.get("playerId");
    const player = room.players.find(p => p.id === playerId);
    if (!player) return json({ error: "Unknown player" }, 403);
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ playerId });
    this.sockets.add(server);
    player.connected = true;
    await this.save(room);
    server.send(JSON.stringify({ type: "room", room: this.publicRoom(room) }));
    this.broadcast({ type: "room", room: this.publicRoom(room) });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket, message) {
    let data;
    try { data = JSON.parse(message); } catch { return; }
    const attachment = socket.deserializeAttachment();
    const room = await this.getRoom();
    if (!room || !attachment) return;
    const player = room.players.find(p => p.id === attachment.playerId);
    if (!player) return;

    if (data.type === "ready" && room.status === "waiting") {
      player.ready = !!data.ready;
    } else if (data.type === "start" && player.host && (room.status === "waiting" || room.status === "results")) {
      if (room.players.length < 2) {
        socket.send(JSON.stringify({ type: "error", message: "تحتاج لاعبين على الأقل لبدء الأونلاين" }));
        return;
      }
      room.status = "playing";
      room.round += 1;
      room.current = {
        public: { countryId: data.flag?.id, imageUrl: data.flag?.image_url, fieldCount: data.flag?.field_colors?.length, duration: 45 },
        answer: data.flag?.field_colors || [],
        memorizeSeconds: Math.max(0, Math.min(1800, Number(data.memorizeSeconds ?? 120))),
        colorSeconds: Math.max(0, Math.min(1800, Number(data.colorSeconds ?? 120))),
        phase: "memorize",
        deadline: Number(data.memorizeSeconds ?? 120) > 0 ? Date.now() + Math.max(0, Math.min(1800, Number(data.memorizeSeconds ?? 120))) * 1000 : null
      };
      room.players.forEach(p => { p.guess = null; p.submitted = false; });
      await this.save(room);
      if (room.current.deadline) await this.state.storage.setAlarm(room.current.deadline);
      this.broadcast({ type: "round-memorize", round: room.round, memorizeSeconds: room.current.memorizeSeconds, colorSeconds: room.current.colorSeconds, flag: room.current.public, players: this.publicRoom(room).players });
      
    } else if (data.type === "memorize-end" && player.host && room.status === "playing" && room.current?.phase === "memorize") {
      room.current.phase = "playing";
      room.current.deadline = room.current.colorSeconds > 0 ? Date.now() + room.current.colorSeconds * 1000 + 3000 : null;
      await this.save(room);
      if (room.current.deadline) await this.state.storage.setAlarm(room.current.deadline); else await this.state.storage.deleteAlarm();
      this.broadcast({ type: "round-start", round: room.round, colorSeconds: room.current.colorSeconds, flag: room.current.public, players: this.publicRoom(room).players });
      return;
    } else if (data.type === "guess" && room.status === "playing" && !player.submitted) {
      player.guess = Array.isArray(data.colors) ? data.colors.slice(0, 12) : null;
    } else if (data.type === "scores" && player.host && room.status === "results") {
      for (const item of (Array.isArray(data.scores) ? data.scores : [])) {
        const target = room.players.find(p => p.id === item.id);
        if (target) target.score += Math.max(0, Math.min(100, Number(item.points) || 0));
      }
      await this.save(room);
      this.broadcast({ type: "room", room: this.publicRoom(room) });
      return;
    } else if (data.type === "submit" && room.status === "playing") {
      player.guess = Array.isArray(data.colors) ? data.colors.slice(0, 12) : player.guess;
      player.submitted = true;
      const done = room.players.every(p => p.submitted);
      await this.save(room);
      if (done) await this.finish(room, false);
      else this.broadcast({ type: "player-submitted", playerId: player.id, submitted: room.players.filter(p => p.submitted).length });
      return;
    } else {
      return;
    }
    await this.save(room);
    this.broadcast({ type: "room", room: this.publicRoom(room) });
  }

  async webSocketClose(socket) {
    this.sockets.delete(socket);
    const attachment = socket.deserializeAttachment();
    if (!attachment) return;
    const room = await this.getRoom();
    if (!room) return;
    const player = room.players.find(p => p.id === attachment.playerId);
    if (player) { player.connected = false; await this.save(room); this.broadcast({ type: "room", room: this.publicRoom(room) }); }
  }

  async alarm() {
    const room = await this.getRoom();
    if (!room || room.status !== "playing" || !room.current) return;
    if (room.current.phase === "memorize") {
      room.current.phase = "playing";
      room.current.deadline = room.current.colorSeconds > 0 ? Date.now() + room.current.colorSeconds * 1000 + 3000 : null;
      await this.save(room);
      if (room.current.deadline) await this.state.storage.setAlarm(room.current.deadline); else await this.state.storage.deleteAlarm();
      this.broadcast({ type: "round-start", round: room.round, colorSeconds: room.current.colorSeconds, flag: room.current.public, players: this.publicRoom(room).players });
      return;
    }
    await this.finish(room, true);
  }

  async finish(room, timedOut) {
    room.status = "results";
    await this.save(room);
    await this.state.storage.deleteAlarm();
    this.broadcast({
      type: "round-result",
      timedOut,
      round: room.round,
      answer: room.current?.answer || [],
      players: room.players.map(p => ({ id: p.id, name: p.name, guess: p.guess, submitted: p.submitted }))
    });
    this.broadcast({ type: "room", room: this.publicRoom(room) });
  }

  async getRoom() { return this.state.storage.get("room"); }
  async save(room) { await this.state.storage.put("room", room); }
  publicRoom(room) {
    return { code: room.code, status: room.status, hostId: room.hostId, round: room.round, players: room.players.map(p => ({ id: p.id, name: p.name, host: p.host, connected: p.connected, ready: p.ready, submitted: p.submitted, score: p.score })) };
  }
  broadcast(data) {
    const payload = JSON.stringify(data);
    for (const socket of this.state.getWebSockets()) {
      try { socket.send(payload); } catch { this.sockets.delete(socket); }
    }
  }
}

function cleanName(value) {
  return String(value || "لاعب").trim().slice(0, 18) || "لاعب";
}
