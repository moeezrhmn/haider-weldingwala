// Adds Communication Key (password) support to zkteco-js.
// The machine answers CMD_CONNECT with ACK_UNAUTH (2005) when a key is set;
// the client must then send CMD_AUTH (1102) with a scrambled key.

const CMD_CONNECT = 1000;
const CMD_AUTH = 1102;
const ACK_OK = 2000;
const ACK_UNAUTH = 2005;

export const makeCommKey = (key, sessionId, ticks = 50) => {
  key = Number(key) >>> 0;
  let k = 0;
  for (let i = 0; i < 32; i++) {
    k = key & (1 << i) ? ((k << 1) | 1) >>> 0 : (k << 1) >>> 0;
  }
  k = (k + sessionId) >>> 0;

  const b = Buffer.alloc(4);
  b.writeUInt32LE(k);
  b[0] ^= "Z".charCodeAt(0);
  b[1] ^= "K".charCodeAt(0);
  b[2] ^= "S".charCodeAt(0);
  b[3] ^= "O".charCodeAt(0);

  // swap the two 16-bit halves
  const s = Buffer.from([b[2], b[3], b[0], b[1]]);

  const B = ticks & 0xff;
  return Buffer.from([s[0] ^ B, s[1] ^ B, B, s[3] ^ B]);
};

// Call right after `new ZKLib(...)`, before createSocket()
export const enableCommKey = (zk, commKey) => {
  if (commKey === undefined || commKey === null || commKey === "") return zk;
  const tcp = zk.ztcp;
  const original = tcp.executeCmd.bind(tcp);
  tcp.executeCmd = async (command, data) => {
    const reply = await original(command, data);
    if (command === CMD_CONNECT && reply && reply.length >= 2 && reply.readUInt16LE(0) === ACK_UNAUTH) {
      const auth = await original(CMD_AUTH, makeCommKey(commKey, tcp.sessionId));
      if (!auth || auth.readUInt16LE(0) !== ACK_OK) {
        throw new Error("Machine rejected the Comm Key (check ZK_COMMKEY)");
      }
    }
    return reply;
  };
  return zk;
};
