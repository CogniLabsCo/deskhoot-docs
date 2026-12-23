import assert from "node:assert/strict";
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
