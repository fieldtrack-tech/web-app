import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { env } from "@/lib/env";
import { createSupabaseFetch } from "@/lib/supabase-fetch";

/**
 * Dev-internal route guard for /admin/audit-logs.
 *
 * Access is restricted to users who have `is_dev: true` set in their
 * Supabase app_metadata (set via the Supabase admin API or dashboard —
 * never writable by the client). The middleware already ensures ADMIN role;
 * this layout adds a second, user-level gate so that not all admins can
 * reach the immutable audit trail viewer in production.
 *
 * To grant access: set `app_metadata.is_dev = true` for the user via
 * the Supabase dashboard or service-role API.
 */
export default async function AuditLogsDevLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();

  const supabase = createServerClient(
    env.SUPABASE_URL,
    env.SUPABASE_PUBLIC_KEY,
    {
      global: { fetch: createSupabaseFetch(env.SUPABASE_PUBLIC_KEY) },
      cookies: { getAll: () => cookieStore.getAll() },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // app_metadata is set server-side only (not writable by the browser) so
  // this flag cannot be forged by a client.
  // Use explicit guard against undefined/null to prevent any edge cases.
  const appMetadata = user?.app_metadata as Record<string, unknown> | undefined;
  const isDev = appMetadata?.is_dev === true;

  if (!isDev) {
    notFound();
  }

  return <>{children}</>;
}
