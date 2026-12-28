export function createSupabaseFetch(
  publicKey: string,
  baseFetch: typeof fetch = globalThis.fetch.bind(globalThis),
): typeof fetch {
  return async (input, init) => {
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((value, name) => headers.set(name, value));

    if (headers.get("authorization") === `Bearer ${publicKey}`) {
      headers.delete("authorization");
    }

    return baseFetch(input, { ...init, headers });
  };
}
