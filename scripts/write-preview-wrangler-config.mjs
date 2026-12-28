import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const destination = process.env.API_DESTINATION_URL;
if (!destination) {
  throw new Error("API_DESTINATION_URL is required to prepare a Preview-only Worker configuration.");
}

let parsed;
try {
  parsed = new URL(destination);
} catch {
  throw new Error("API_DESTINATION_URL must be an absolute HTTPS URL.");
}
if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) {
  throw new Error("API_DESTINATION_URL must use HTTPS and cannot contain credentials, query, or fragment.");
}
if (parsed.hostname.replace(/\.$/, "") === "api.getfieldtrack.app") {
  throw new Error("Preview must use a non-production API destination.");
}

const configPath = resolve(".wrangler-preview.jsonc");
const config = JSON.parse(await readFile("wrangler.jsonc", "utf8"));
if (
  config.name !== "fieldtrack-web-preview" ||
  config.workers_dev !== true ||
  config.preview_urls !== false ||
  config.route ||
  config.routes ||
  config.dns_records
) {
  throw new Error("Preview configuration must target only the workers.dev Preview Worker without routes or DNS records.");
}
const basePath = parsed.pathname.replace(/\/+$/, "");
config.vars = { ...(config.vars ?? {}), API_DESTINATION_URL: `${parsed.origin}${basePath}` };
await writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
