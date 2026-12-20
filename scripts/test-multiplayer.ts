import WebSocket from 'ws';
import {
  MP_PROTOCOL_VERSION,
  NetAppearance,
  NetPlayerStateDelta,
  ServerToClientMsg,
} from '../src/game/netProtocol';

const TEST_APPEARANCE: NetAppearance = {
  jacketStyle: 'hoodie',
  jacketColor: '#1e293b',
  pantsStyle: 'classic',
  pantsColor: '#0f172a',
  shoeStyle: 'sneaker',
  shoeColor: '#e2e8f0',
  helmetType: 'full',
  helmetColor: '#ef4444',
  sunglasses: false,
  hairStyle: 'fade',
  hairColor: '#1f1612',
};

const BASE_HTTP = process.env.TEST_HTTP_URL || 'http://127.0.0.1:3000';
const BASE_WS = process.env.TEST_WS_URL || 'ws://127.0.0.1:3000/ws';

interface TestClient {
  name: string;
  ws: WebSocket;
  inbox: ServerToClientMsg[];
  close: () => Promise<void>;
  send: (payload: unknown) => void;
  sendRaw: (raw: string) => void;
  waitFor: <T extends ServerToClientMsg['type']>(
    type: T,
    predicate?: (msg: Extract<ServerToClientMsg, { type: T }>) => boolean,
    timeoutMs?: number
  ) => Promise<Extract<ServerToClientMsg, { type: T }>>;
  clearInbox: () => void;
}

function makeState(overrides: Partial<NetPlayerStateDelta> = {}): NetPlayerStateDelta {
  return {
    x: 0,
    y: 0,
    z: 0,
    rotY: 0,
    speed: 0,
    onBike: true,
    inTaxi: false,
    bikeId: 'mondial_50_znu',
    bikeColor: '#ef4444',
    leanAngle: 0,
    wheelieAngle: 0,
    headlightOn: true,
    turnSignal: 'off',
    isBurnout: false,
    isDrifting: false,
    animState: 'ride',
    isSmoking: false,
    seq: 1,
    ...overrides,
  };
}

function openClient(name: string): Promise<TestClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(BASE_WS, {
      headers: { Origin: BASE_HTTP },
    });
    const inbox: ServerToClientMsg[] = [];
    const waiters: Array<{
      type: ServerToClientMsg['type'];
      predicate?: (m: ServerToClientMsg) => boolean;
      resolve: (m: ServerToClientMsg) => void;
      timer: NodeJS.Timeout;
    }> = [];

    ws.on('message', (data) => {
      let msg: ServerToClientMsg;
      try {
        msg = JSON.parse(String(data)) as ServerToClientMsg;
      } catch {
        return;
      }
      inbox.push(msg);
      for (let i = waiters.length - 1; i >= 0; i--) {
        const w = waiters[i];
        if (w.type === msg.type && (!w.predicate || w.predicate(msg))) {
          clearTimeout(w.timer);
          waiters.splice(i, 1);
          w.resolve(msg);
        }
      }
    });

    const timeout = setTimeout(() => {
      reject(new Error(`WS connect timeout for ${name}`));
    }, 5000);

    ws.once('open', () => {
      clearTimeout(timeout);
      resolve({
        name,
        ws,
        inbox,
        send: (payload) => ws.send(JSON.stringify(payload)),
        sendRaw: (raw) => ws.send(raw),
        clearInbox: () => {
          inbox.length = 0;
        },
        waitFor: (type, predicate, timeoutMs = 4500) => {
          const existing = inbox.find(
            (m) => m.type === type && (!predicate || predicate(m as Extract<ServerToClientMsg, { type: typeof type }>))
          );
          if (existing) {
            return Promise.resolve(existing as Extract<ServerToClientMsg, { type: typeof type }>);
          }
          return new Promise((res, rej) => {
            const timer = setTimeout(() => {
              const idx = waiters.findIndex((w) => w.timer === timer);
              if (idx >= 0) waiters.splice(idx, 1);
              rej(new Error(`${name}: timed out waiting for "${type}"`));
            }, timeoutMs);
            waiters.push({
              type,
              predicate: predicate as ((m: ServerToClientMsg) => boolean) | undefined,
              resolve: res as (m: ServerToClientMsg) => void,
              timer,
            });
          });
        },
        close: () =>
          new Promise<void>((res) => {
            if (ws.readyState === WebSocket.CLOSED) return res();
            ws.once('close', () => res());
            ws.close(1000, 'test done');
          }),
      });
    });

    ws.once('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function runTests(): Promise<void> {
  const results: Array<{ test: string; pass: boolean; detail: string }> = [];
  const clients: TestClient[] = [];

  const check = async (name: string, fn: () => Promise<string>) => {
    try {
      const detail = await fn();
      results.push({ test: name, pass: true, detail });
      console.log(`PASS | ${name} — ${detail}`);
    } catch (err) {
      const detail = err instanceof Error ? err.message : String(err);
      results.push({ test: name, pass: false, detail });
      console.log(`FAIL | ${name} — ${detail}`);
    }
  };

  try {
    await check('1. /api/online/status HTTP 200', async () => {
      const resp = await fetch(`${BASE_HTTP}/api/online/status`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = (await resp.json()) as { ok?: boolean; protocol?: number; maxPlayersPerRoom?: number };
      if (!json.ok || json.protocol !== MP_PROTOCOL_VERSION) {
        throw new Error(`Unexpected payload: ${JSON.stringify(json)}`);
      }
      return `protocol=${json.protocol}, maxPlayersPerRoom=${json.maxPlayersPerRoom}`;
    });

    const a = await openClient('OyuncuA');
    const b = await openClient('OyuncuB');
    const c = await openClient('OyuncuC');
    clients.push(a, b, c);

    let aId = '';
    let aGuestToken = '';
    let bId = '';

    await check('2. Two players connect & join mahalle-1', async () => {
      a.send({
        type: 'hello',
        protocol: MP_PROTOCOL_VERSION,
        name: 'Ali',
        roomId: 'mahalle-1',
        appearance: TEST_APPEARANCE,
        bikeId: 'mondial_50_znu',
        bikeColor: '#ef4444',
        state: makeState({ x: 0, z: 0 }),
      });
      const welcomeA = await a.waitFor('welcome');
      aId = welcomeA.playerId;
      aGuestToken = welcomeA.guestToken || '';

      b.send({
        type: 'hello',
        protocol: MP_PROTOCOL_VERSION,
        name: 'Veli',
        roomId: 'mahalle-1',
        appearance: TEST_APPEARANCE,
        bikeId: 'yamaha_r25',
        bikeColor: '#2563eb',
        state: makeState({ x: 4, z: 2 }),
      });
      const welcomeB = await b.waitFor('welcome');
      bId = welcomeB.playerId;
      if (!welcomeB.players.some((p) => p.id === aId)) {
        throw new Error('OyuncuB did not see OyuncuA in welcome roster');
      }
      await a.waitFor('player_joined', (m) => m.player.id === bId);
      return `aId=${aId.slice(0, 8)}, bId=${bId.slice(0, 8)}, room=mahalle-1`;
    });

    await check('3. Movement broadcast A -> B', async () => {
      b.clearInbox();
      a.send({
        type: 'state',
        state: makeState({ x: 10, z: 4, speed: 12, seq: 2 }),
      });
      const snap = await b.waitFor(
        'snapshot',
        (m) => m.players.some((p) => p.id === aId && Math.abs((p.x ?? 0) - 10) < 0.5),
        4000
      );
      const patched = snap.players.find((p) => p.id === aId);
      return `B received A at (${patched?.x}, ${patched?.z})`;
    });

    await check('4. Room isolation (mahalle-2 does not see mahalle-1)', async () => {
      c.send({
        type: 'hello',
        protocol: MP_PROTOCOL_VERSION,
        name: 'Can',
        roomId: 'mahalle-2',
        appearance: TEST_APPEARANCE,
        bikeId: 'honda_pcx_125',
        bikeColor: '#f8fafc',
        state: makeState({ x: 2, z: 2 }),
      });
      const welcomeC = await c.waitFor('welcome');
      if (welcomeC.players.some((p) => p.id === aId || p.id === bId)) {
        throw new Error('Cross-room leak detected in welcome payload');
      }
      return `room=mahalle-2 players=${welcomeC.players.length}`;
    });

    await check('5. Room-scoped chat & cross-room isolation', async () => {
      b.clearInbox();
      c.clearInbox();
      a.send({ type: 'chat', text: 'Selam mahalle!' });
      const msgB = await b.waitFor('chat_msg', (m) => m.message.senderId === aId);
      await sleep(300);
      const leakedToC = c.inbox.some((m) => m.type === 'chat_msg' && m.message.text === 'Selam mahalle!');
      if (leakedToC) throw new Error('Chat leaked across rooms!');
      return `B received "${msgB.message.text}", C isolated`;
    });

    await check('6. Anti-cheat teleport rejected with position_correction', async () => {
      a.clearInbox();
      await sleep(120);
      a.send({
        type: 'state',
        state: makeState({ x: 185, z: 120, speed: 50, seq: 3 }),
      });
      const corr = await a.waitFor('position_correction', undefined, 3000);
      return `corrected to (${corr.x}, ${corr.z}) — ${corr.reason}`;
    });

    await check('7. Tampered economy packet (set_money) rejected', async () => {
      a.clearInbox();
      a.send({ type: 'set_money', amount: 99999999 });
      const err = await a.waitFor('error', (m) => m.code === 'UNAUTHORIZED_ACTION', 3000);
      return `code=${err.code}`;
    });

    await check('8. Invalid JSON rejected cleanly', async () => {
      a.clearInbox();
      a.sendRaw('{broken json');
      const err = await a.waitFor('error', (m) => m.code === 'INVALID_JSON', 3000);
      return `code=${err.code}`;
    });

    await check('9. Block list suppresses messages from blocked player', async () => {
      b.clearInbox();
      b.send({ type: 'block_player', targetId: aId, blocked: true });
      const bl = await b.waitFor('blocked_list', (m) => m.ids.includes(aId), 3000);
      await sleep(950); // respect chat cooldown
      a.send({ type: 'chat', text: 'Engelli deneme mesaji' });
      await sleep(350);
      const received = b.inbox.some((m) => m.type === 'chat_msg' && m.message.senderId === aId);
      if (received) throw new Error('Blocked player message still delivered to B!');
      return `blocked=${bl.ids.length}, suppressed`;
    });

    await check('10. Disconnect broadcasts player_left cleanly', async () => {
      b.clearInbox();
      await a.close();
      const left = await b.waitFor('player_left', (m) => m.playerId === aId, 4000);
      return `player_left=${left.playerId.slice(0, 8)}`;
    });

    await check('11. Reconnect restores session using guestToken', async () => {
      if (!aGuestToken) throw new Error('No guestToken issued on initial welcome');
      const a2 = await openClient('OyuncuA_Reconnect');
      clients.push(a2);
      a2.send({
        type: 'hello',
        protocol: MP_PROTOCOL_VERSION,
        name: 'Ali',
        roomId: 'mahalle-1',
        guestToken: aGuestToken,
        appearance: TEST_APPEARANCE,
        bikeId: 'mondial_50_znu',
        bikeColor: '#ef4444',
        state: makeState({ x: 8, z: 4 }),
      });
      const w2 = await a2.waitFor('welcome', undefined, 4000);
      if (w2.playerId !== aId) {
        throw new Error(`Expected restored id=${aId}, got ${w2.playerId}`);
      }
      return `restored id=${w2.playerId.slice(0, 8)}`;
    });
  } finally {
    await Promise.allSettled(clients.map((cl) => cl.close()));
  }

  const passed = results.filter((r) => r.pass).length;
  console.log(`\nSUMMARY: ${passed}/${results.length} PASS`);
  if (passed !== results.length) {
    process.exitCode = 1;
  }
}

void runTests();
