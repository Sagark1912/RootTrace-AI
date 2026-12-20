/// <reference types="vite/client" />

// This is a public HTTPS origin, never an API key.
const origin = (import.meta.env.VITE_API_ORIGIN || "")
  .trim()
  .replace(/\/+$/, "");
export const browserMode = import.meta.env.MODE === "browser";
export const netlifyBuild = browserMode || import.meta.env.MODE === "static";
export const staticDemo = !browserMode && netlifyBuild && !origin;

export async function request(path: string, options?: RequestInit) {
  if (browserMode && path.startsWith("/api/"))
    return (await import("./browserApi")).browserRequest(path, options);
  const remote = origin && path.startsWith("/api/");
  if (remote) {
    const target = new URL(origin);
    if (
      target.origin !== origin ||
      (target.protocol !== "https:" &&
        !["127.0.0.1", "localhost"].includes(target.hostname))
    ) {
      throw Error(
        "Set VITE_API_ORIGIN to the HTTPS backend origin without a path.",
      );
    }
  }
  try {
    return await fetch(remote ? origin + path : path, options);
  } catch (error) {
    if (!remote) throw error;
    throw Error(
      "Could not reach the backend. It may be waking up. Retry in a minute or check the backend URL and allowed site origin.",
    );
  }
}
