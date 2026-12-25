import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const guide = readFileSync(new URL("../sdk/identify.mdx", import.meta.url), "utf8");
const examples = Array.from(guide.matchAll(/```js\n([\s\S]*?)```/g), match => match[1]);
const tick = () => new Promise(resolve => setImmediate(resolve));

function example(marker, fetch) {
  const calls = [];
  const DeskHoot = {
    on: () => () => calls.push("unsubscribe"),
    getIdentityChallenge: async () => ({ challenge: "challenge" }),
    setUser: async value => calls.push(value.user || value.proof),
    reset: async () => calls.push("reset"),
    show: () => calls.push("show"),
    hide: () => calls.push("hide"),
  };
  const settings = { user: "old", hash: "old", appearance: { position: "left" } };
  const window = { DeskHoot, DeskHootSettings: settings };
  const context = vm.createContext({ window, DeskHoot, fetch, setTimeout, clearTimeout, AbortController });
  vm.runInContext(examples.find(code => code.includes(marker)), context);
  return { context, calls, settings };
}

test("a delayed signed pair cannot restore a logged-out account or overwrite a new login", async () => {
  const pending = [];
  const { context, calls, settings } = example("async function signOut()", () =>
    new Promise(resolve => pending.push(user => resolve({ ok: true, json: async () => ({ user, hash: "hash" }) }))));
  const old = context.signIn();
  await context.signOut();
  assert.deepEqual(settings, { appearance: { position: "left" } });
  const next = context.signIn();
  pending[1]("B");
  await next;
  pending[0]("A");
  await old;
  assert.deepEqual(calls, ["hide", "reset", "B", "show"]);
});

test("confirmed expiry keeps chat hidden and reports reset failure to the application", async () => {
  const { context, calls } = example("async function signOut()", async () => ({ status: 401 }));
  context.DeskHoot.reset = async () => { throw new Error("offline"); };
  await assert.rejects(context.signIn(), /offline/);
  assert.deepEqual(calls, ["hide"]);
});

test("ending a proof login removes the listener and discards a late proof", async () => {
  let release;
  const { context, calls } = example("async function stopIdentity()", () =>
    new Promise(resolve => { release = resolve; }));
  await tick();
  await context.stopIdentity();
  release({ ok: true, json: async () => ({ proof: "expired" }) });
  await tick();
  assert.deepEqual(calls, ["unsubscribe", "hide", "reset"]);
});

function serverExamples(language) {
  return Array.from(guide.matchAll(/^    ```([^\n]+)\n([\s\S]*?)```/gm))
    .filter(([, label]) => label === language)
    .map(([, , code]) => code.replace(/^    /gm, ""));
}

const env = { DESKHOOT_SIGNING_KEY: "example", DESKHOOT_KEY_ID: "example-key" };
const challenge = { issuer: "issuer", audience: "audience", challenge: "test" };
const email = "test@example.com";

function checkProfiles(sign) {
  for (const [address, flag, expected] of [
    [email, true, true], [email, false, false], [email, undefined, undefined],
    [email, "false", undefined], [email, "true", undefined], [undefined, true, undefined],
  ]) {
    const [signed, proof] = sign({ id: 42, name: "Test", plan: "Demo", email: address }, flag);
    assert.equal(signed.email, address);
    assert.equal(signed.email_verified, expected);
    const profile = JSON.parse(Buffer.from(proof.split(".")[1], "base64url")).profile;
    assert.equal(profile.email, address);
    assert.equal(profile.email_verified, address ? expected === true : undefined);
  }
}

test("Node signing examples only confirm a present address with a boolean true", () => {
  const [signed, proof] = serverExamples("js Node.js").map(code => code.replace(/^import .*$/gm, ""));
  checkProfiles((record, emailVerified) => vm.runInNewContext(
    signed + "\n" + proof + "\n;[JSON.parse(user), deskhootProof(customer, challenge)]",
    { customer: { ...record, emailVerified }, challenge, createHmac, randomUUID, Buffer, process: { env } },
  ));
});

test("Python signing examples never coerce strings into verified addresses", () => {
  const [signed, proof] = serverExamples("python Python");
  const script = [
    "import sys, json", "customer, challenge = json.load(sys.stdin)", signed, proof,
    "print(json.dumps([json.loads(user), deskhoot_proof(customer, challenge)]))",
  ].join("\n");
  checkProfiles((record, flag) => JSON.parse(execFileSync("python3", ["-c", script], {
    env: { ...env, PATH: process.env.PATH }, timeout: 5000,
    input: JSON.stringify([{ ...record, email_verified: flag }, challenge]),
  })));
});
