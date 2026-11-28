// Run: node --experimental-strip-types src/server/session.check.ts
import assert from "node:assert/strict";

process.env.DB_PATH = ":memory:"; // set before db.server.ts opens the file
const { encodeSession, decodeSession } = await import("./session.server.ts");
const { isAdminEmail } = await import("./db.server.ts");

const now = Date.now();
const token = encodeSession(42, now);
assert.equal(decodeSession(token, now), 42, "round trip");
assert.equal(decodeSession(token.slice(0, -1) + (token.endsWith("A") ? "B" : "A"), now), null, "tampered signature");
assert.equal(decodeSession(token.replace(/^42\./, "1."), now), null, "tampered user id");
assert.equal(decodeSession(token, now + 8 * 24 * 60 * 60 * 1000), null, "expired");
assert.equal(decodeSession(undefined), null, "missing");
assert.equal(decodeSession("garbage"), null, "garbage");

const admins = " Boss@Kaido.ge, other@x.com ";
assert.equal(isAdminEmail("boss@kaido.ge", admins), true, "case-insensitive, trimmed");
assert.equal(isAdminEmail("OTHER@X.COM", admins), true, "second entry");
assert.equal(isAdminEmail("nobody@x.com", admins), false, "not listed");
assert.equal(isAdminEmail("ss@kaido.ge", admins), false, "no substring match");
assert.equal(isAdminEmail("", ","), false, "empty email never admin");
assert.equal(isAdminEmail("boss@kaido.ge", ""), false, "unset env = no admins");

console.log("session.check: ok");
