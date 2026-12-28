import { z } from "zod";
import { resolveSupabasePublicKey } from "@/lib/supabase-key";

const RawEnvSchema = z.object({
  NEXT_PUBLIC_API_BASE_URL: z
    .string()
    .min(1, { message: "NEXT_PUBLIC_API_BASE_URL is required." })
    .refine(
      (v) => v.startsWith("/") || z.string().url().safeParse(v).success,
      { message: "NEXT_PUBLIC_API_BASE_URL must be a valid absolute URL or the proxy path /api/proxy." }
    ),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url({ message: "NEXT_PUBLIC_SUPABASE_URL must be a valid URL." }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().min(1).optional(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1).optional(),
});

type ParsedEnv = z.infer<typeof RawEnvSchema>;

export type Env = Readonly<{
  API_BASE_URL: ParsedEnv["NEXT_PUBLIC_API_BASE_URL"];
  SUPABASE_URL: ParsedEnv["NEXT_PUBLIC_SUPABASE_URL"];
  SUPABASE_PUBLIC_KEY: string;
}>;

function buildErrorMessage(issues: z.ZodIssue[]): string {
  return [
    "[FieldTrack] Invalid environment configuration:",
    ...issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`),
    "Required: NEXT_PUBLIC_API_BASE_URL, NEXT_PUBLIC_SUPABASE_URL, and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or the temporary legacy anon fallback).",
  ].join("\n");
}

function parseEnv(): Env {
  const parsed = RawEnvSchema.safeParse({
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });

  if (!parsed.success) {
    throw new Error(buildErrorMessage(parsed.error.issues));
  }

  let publicKey: string;
  try {
    publicKey = resolveSupabasePublicKey({
      publishableKey: parsed.data.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      legacyAnonKey: parsed.data.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    }).key;
  } catch (error) {
    throw new Error([
      "[FieldTrack] Invalid environment configuration:",
      `  - ${error instanceof Error ? error.message : "Invalid Supabase public key."}`,
      "Required: NEXT_PUBLIC_API_BASE_URL, NEXT_PUBLIC_SUPABASE_URL, and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or the temporary legacy anon fallback).",
    ].join("\n"));
  }

  return {
    API_BASE_URL: parsed.data.NEXT_PUBLIC_API_BASE_URL,
    SUPABASE_URL: parsed.data.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_PUBLIC_KEY: publicKey,
  };
}

export const env: Env = Object.freeze(parseEnv());
