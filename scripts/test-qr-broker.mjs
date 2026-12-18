import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";

const sessions = [];
const approvedUser = "11111111-1111-4111-8111-111111111111";
let linkedUser = approvedUser;
let verifiedFactor = false;

function from(table) {
  assert.equal(table, "qr_login_sessions");
  let action = "select";
  let values = {};
  const filters = [];
  const query = {
    insert(value) { action = "insert"; values = value; return this; },
    update(value) { action = "update"; values = value; return this; },
    select() { return this; },
    eq(field, value) { filters.push((row) => row[field] === value); return this; },
    gt(field, value) { filters.push((row) => row[field] > value); return this; },
    async single() {
      assert.equal(action, "insert");
      const row = { id: randomUUID(), status: "pending", ...values };
      sessions.push(row);
      return { data: row, error: null };
    },
    async maybeSingle() {
      const row = sessions.find((item) => filters.every((filter) => filter(item)));
      if (!row) return { data: null, error: null };
      if (action === "update") Object.assign(row, values);
      return { data: { ...row }, error: null };
    },
  };
  return query;
}

const client = {
  from,
  rpc: async () => ({ data: true, error: null }),
  auth: { admin: {
    getUserById: async (id) => ({ data: { user: { id, email: "test@example.invalid" } }, error: null }),
    generateLink: async () => ({ data: { user: { id: linkedUser }, properties: { hashed_token: "one-time-auth-hash" } }, error: null }),
    mfa: { listFactors: async () => ({ data: { factors: verifiedFactor ? [{ status: "verified" }] : [] }, error: null }) },
  } },
};

const context = vm.createContext({ process: { env: { NEXT_PUBLIC_SUPABASE_URL: "https://example.invalid", SUPABASE_SECRET_KEY: "test" } }, Date, console });
const mocks = {
  "server-only": {},
  "node:crypto": { createHash, randomBytes },
  "@supabase/supabase-js": { createClient: () => client },
};
const source = ts.transpileModule(await readFile(new URL("../lib/supabase/qr-broker.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const compiledModule = new vm.SourceTextModule(source, { context });
await compiledModule.link((specifier) => {
  const values = mocks[specifier];
  if (!values) throw new Error(`Unexpected import: ${specifier}`);
  return new vm.SyntheticModule(Object.keys(values), function () {
    for (const [name, value] of Object.entries(values)) this.setExport(name, value);
  }, { context });
});
await compiledModule.evaluate();
const broker = compiledModule.namespace;

const pair = await broker.createQrPair();
assert.equal(broker.validQrToken(pair.token), true);
assert.notEqual(sessions[0].token, pair.token);
assert.notEqual(sessions[0].exchange_code, pair.cookie.split(".")[1]);
assert.equal((await broker.qrStatus(pair.cookie)).status, "pending");
assert.equal(await broker.qrStatus(`${sessions[0].id}.${pair.token}`), null);
assert.equal(await broker.approveQr(pair.token, approvedUser), true);
assert.equal(await broker.approveQr(pair.token, approvedUser), false);
assert.equal((await broker.qrStatus(pair.cookie)).status, "approved");
const exchanges = await Promise.all([broker.consumeQr(pair.cookie), broker.consumeQr(pair.cookie)]);
assert.deepEqual(exchanges.filter(Boolean), ["one-time-auth-hash"]);
assert.equal((await broker.qrStatus(pair.cookie)).status, "consumed");
console.log("PASS hashed, separate pairing secrets and one-time concurrent exchange");

const expired = await broker.createQrPair();
sessions.at(-1).expires_at = new Date(Date.now() - 1000).toISOString();
assert.equal((await broker.qrStatus(expired.cookie)).status, "expired");
assert.equal(await broker.approveQr(expired.token, approvedUser), false);
assert.equal(await broker.consumeQr(expired.cookie), null);
console.log("PASS expired QR sessions cannot be approved or exchanged");

const mismatch = await broker.createQrPair();
await broker.approveQr(mismatch.token, approvedUser);
linkedUser = "22222222-2222-4222-8222-222222222222";
await assert.rejects(() => broker.consumeQr(mismatch.cookie), /Could not create a sign-in token/);
assert.equal(await broker.consumeQr(mismatch.cookie), null);
console.log("PASS account mismatch is rejected and cannot be replayed");

const mfa = await broker.createQrPair();
await broker.approveQr(mfa.token, approvedUser);
verifiedFactor = true;
await assert.rejects(() => broker.consumeQr(mfa.cookie), /MFA-enabled/);
assert.equal(await broker.consumeQr(mfa.cookie), null);
console.log("PASS MFA enrollment before exchange prevents a lower-assurance session");

const request = { nextUrl: { origin: "https://example.test" }, headers: new Headers({ origin: "https://example.test" }) };
assert.equal(broker.sameOrigin(request), true);
request.headers.set("origin", "https://attacker.test");
assert.equal(broker.sameOrigin(request), false);
console.log("PASS cross-origin requests are rejected");