"use client";

import { useEffect, useMemo } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiOpenEventStream } from "@/lib/api/client";
import { API } from "@/lib/api/endpoints";
import { createAdminEventHandler, readAdminEvents } from "@/lib/api/admin-event-invalidation";

export function useAdminSSE(enabled: boolean, accessToken?: string) {
  const queryClient = useQueryClient();
  // Token renewal restarts the transport, but the same identity may have missed events.
  const events = useMemo(() => createAdminEventHandler((queryKey) => {
    void queryClient.invalidateQueries({ queryKey });
  }), [queryClient]);

  useEffect(() => {
    if (!enabled || !accessToken) return;

    const abort = new AbortController();
    let reconnect: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;

    function onEvent(event: string) {
      if (abort.signal.aborted) return;
      if (event === "connected") failures = 0;
      events.handle(event);
    }

    async function connect() {
      try {
        const response = await apiOpenEventStream(API.adminEvents, abort.signal);
        if (response.body) await readAdminEvents(response.body, onEvent);
      } catch (error) {
        if (abort.signal.aborted) return;
        console.warn("Admin event stream interrupted; reconnecting.", error);
      }
      if (abort.signal.aborted) return;
      const delay = Math.min(30_000, 1000 * 2 ** failures);
      failures++;
      reconnect = setTimeout(connect, delay);
    }

    void connect();
    return () => {
      abort.abort();
      clearTimeout(reconnect);
      events.cancel();
    };
  }, [enabled, accessToken, events]);
}
