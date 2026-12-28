export type SupabasePublicKeyKind = "publishable" | "legacy-anon";

export type SupabasePublicKey = Readonly<{
  key: string;
  kind: SupabasePublicKeyKind;
}>;

const PUBLISHABLE_PREFIX = "sb_publishable_";
const SAFE_PUBLISHABLE_SUFFIX = /^[A-Za-z0-9_-]+$/;

function decodeBase64Url(input: string): string {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");

  if (typeof atob === "function") {
    return atob(padded);
  }

  const nodeBuffer = (
    globalThis as {
      Buffer?: {
        from: (data: string, enc: string) => { toString: (enc: string) => string };
      };
    }
  ).Buffer;

  if (!nodeBuffer) {
    throw new Error("No base64 decoder available in the current runtime.");
  }

  return nodeBuffer.from(padded, "base64").toString("utf-8");
}

function legacyJwtRole(key: string): unknown {
  const parts = key.split(".");
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    return undefined;
  }

  try {
    const payload = JSON.parse(decodeBase64Url(parts[1])) as Record<string, unknown>;
    return payload.role;
  } catch {
    return undefined;
  }
}

export function classifySupabasePublicKey(key: string): SupabasePublicKeyKind {
  if (key.length === 0 || key.trim() !== key) {
    throw new Error("The Supabase public key must be a non-empty value without surrounding whitespace.");
  }

  if (key.startsWith(PUBLISHABLE_PREFIX)) {
    const suffix = key.slice(PUBLISHABLE_PREFIX.length);
    if (suffix.length > 0 && SAFE_PUBLISHABLE_SUFFIX.test(suffix)) {
      return "publishable";
    }
    throw new Error("The Supabase publishable key has an invalid format.");
  }

  const role = legacyJwtRole(key);
  if (role === "anon") {
    return "legacy-anon";
  }

  throw new Error("The Supabase public key must be a publishable key or a legacy JWT with role anon.");
}

export function resolveSupabasePublicKey(input: {
  publishableKey?: string;
  legacyAnonKey?: string;
}): SupabasePublicKey {
  const configured = [
    ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", input.publishableKey],
    ["NEXT_PUBLIC_SUPABASE_ANON_KEY", input.legacyAnonKey],
  ] as const;

  if (configured.every(([, value]) => value === undefined)) {
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or the temporary NEXT_PUBLIC_SUPABASE_ANON_KEY fallback."
    );
  }

  let selected: SupabasePublicKey | undefined;
  for (const [name, value] of configured) {
    if (value === undefined) continue;

    try {
      const kind = classifySupabasePublicKey(value);
      if (!selected && (name === "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY" || kind === "legacy-anon")) {
        selected = { key: value, kind };
      }
    } catch (error) {
      throw new Error(
        `${name} is invalid: ${error instanceof Error ? error.message : "unsupported value."}`
      );
    }
  }

  if (!selected) {
    throw new Error("No usable Supabase public key is configured.");
  }

  return Object.freeze(selected);
}
