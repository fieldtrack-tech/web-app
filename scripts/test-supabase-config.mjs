import assert from "node:assert/strict";
import { test } from "node:test";
import {
  classifySupabasePublicKey,
  resolveSupabasePublicKey,
} from "../src/lib/supabase-key.ts";
import { createSupabaseFetch } from "../src/lib/supabase-fetch.ts";

function jwt(payload) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}.signature`;
}

test("accepts publishable keys and temporary legacy anon JWTs", () => {
  assert.equal(classifySupabasePublicKey("sb_publishable_test_123"), "publishable");
  assert.equal(classifySupabasePublicKey(jwt({ role: "anon" })), "legacy-anon");
});

test("rejects service and authenticated JWTs, malformed values, and privileged formats", () => {
  for (const value of [
    "service_role",
    "sb_secret_do_not_use",
    "sb_publishable_",
    jwt({ role: "service_role" }),
    jwt({ role: "authenticated" }),
    "not-a-key",
  ]) {
    assert.throws(() => classifySupabasePublicKey(value), /Supabase public key|publishable key/);
  }
});

test("prefers the publishable key but validates every configured candidate", () => {
  const publishableKey = "sb_publishable_preferred_123";
  const legacyAnonKey = jwt({ role: "anon" });
  assert.deepEqual(resolveSupabasePublicKey({ publishableKey, legacyAnonKey }), {
    key: publishableKey,
    kind: "publishable",
  });
  assert.deepEqual(resolveSupabasePublicKey({ legacyAnonKey }), {
    key: legacyAnonKey,
    kind: "legacy-anon",
  });
  assert.throws(
    () => resolveSupabasePublicKey({ publishableKey, legacyAnonKey: "sb_secret_invalid" }),
    /NEXT_PUBLIC_SUPABASE_ANON_KEY is invalid/,
  );
  assert.throws(() => resolveSupabasePublicKey({}), /Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
});

test("suppresses only the automatic application-key bearer and preserves real session tokens", async () => {
  const publicKey = "sb_publishable_key_for_test_123";
  const calls = [];
  const authenticatedFetch = createSupabaseFetch(publicKey, async (input, init) => {
    calls.push({ input, headers: new Headers(init?.headers) });
    return new Response("ok");
  });

  await authenticatedFetch("https://project.supabase.co/auth/v1/token", {
    headers: {
      Authorization: `Bearer ${publicKey}`,
      apikey: publicKey,
    },
  });
  assert.equal(calls[0].headers.get("authorization"), null);
  assert.equal(calls[0].headers.get("apikey"), publicKey);

  await authenticatedFetch("https://project.supabase.co/rest/v1/profile", {
    headers: { Authorization: "Bearer eyJuser-session" },
  });
  assert.equal(calls[1].headers.get("authorization"), "Bearer eyJuser-session");
  assert.equal(calls[1].headers.get("apikey"), null);
});
