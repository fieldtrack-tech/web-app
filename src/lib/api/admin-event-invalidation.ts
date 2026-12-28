type AdminQueryKey = readonly string[];

const sharedKeys = [["adminDashboard"], ["employees", "profile"]] as const;
export const sessionEventKeys = [
  ["sessions"],
  ["adminMap"],
  ["field", "report"],
  ["employees", "list"],
  ["employees", "detail"],
  ...sharedKeys,
] as const;
const expenseEventKeys = [["expenses"], ...sharedKeys] as const;

export async function readAdminEvents(
  stream: ReadableStream<Uint8Array>,
  onEvent: (event: string) => void,
) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let unfinished = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return;
      const lines = (unfinished + decoder.decode(value, { stream: true })).split("\n");
      unfinished = lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("event:")) onEvent(line.slice("event:".length).trim());
      }
    }
  } finally {
    reader.releaseLock();
  }
}

export function createAdminEventHandler(invalidate: (queryKey: AdminQueryKey) => void) {
  let hasConnected = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const pending = new Set<AdminQueryKey>();

  function cancel() {
    clearTimeout(timer);
    timer = undefined;
    pending.clear();
  }

  function handle(event: string) {
    if (event === "connected" && !hasConnected) {
      hasConnected = true;
      return;
    }
    // Redis Pub/Sub cannot replay events lost during either kind of reconnect.
    const refresh = event === "connected" || event === "system.refresh";
    if (refresh || event === "session.checkin" || event === "session.checkout") {
      sessionEventKeys.forEach((key) => pending.add(key));
    }
    if (refresh || event === "expense.created" || event === "expense.status") {
      expenseEventKeys.forEach((key) => pending.add(key));
    }
    if (pending.size && timer === undefined) {
      timer = setTimeout(() => {
        timer = undefined;
        pending.forEach(invalidate);
        pending.clear();
      }, 100);
    }
  }

  return { handle, cancel };
}
