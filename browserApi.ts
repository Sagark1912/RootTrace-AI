let worker: Worker | undefined;
let serial = 0;
const pending = new Map<
  number,
  { resolve: (s: string) => void; reject: (e: Error) => void }
>();
let dataset: { key: string; json: string } | undefined;

function compute(action: string, files: File[], config: string) {
  if (!worker) {
    worker = new Worker(new URL("./compute.js", import.meta.url));
    worker.onmessage = ({ data: { id, json, error } }) => {
      const job = pending.get(id);
      pending.delete(id);
      if (error) job?.reject(Error(error));
      else job?.resolve(json);
    };
    worker.onerror = () => {
      worker?.terminate();
      worker = undefined;
      for (const job of pending.values())
        job.reject(
          Error(
            "Could not start browser analysis. Reload the page and try again.",
          ),
        );
      pending.clear();
    };
  }
  return new Promise<string>((resolve, reject) => {
    const id = ++serial;
    pending.set(id, { resolve, reject });
    worker!.postMessage({ id, action, files, config });
  });
}
const reply = (json: string, status = 200) =>
  new Response(json, {
    status,
    headers: { "Content-Type": "application/json" },
  });
export async function browserRequest(path: string, options?: RequestInit) {
  if (path === "/api/examples") return fetch("/examples.json");
  if (dataset && path === "/api/data/" + dataset.key)
    return reply(dataset.json);
  const url = new URL(path, location.href);
  let json: string;
  if (url.pathname === "/api/benchmark") {
    const seed = url.searchParams.get("seed");
    if (!seed || !/^\d+$/.test(seed) || Number(seed) > 2147483647)
      throw Error("Choose a valid integer seed.");
    json = await compute("benchmark", [], seed);
  } else if (
    path.startsWith("/api/fusion/") &&
    options?.body instanceof FormData
  ) {
    const files = options.body.getAll("files") as File[];
    if (
      files.length < 1 ||
      files.length > 12 ||
      files.reduce((sum, f) => sum + f.size, 0) > 8000000
    )
      throw Error("Choose up to 12 files, 8 MB combined.");
    const action = path.split("/").pop()!;
    json = await compute(action, files, String(options.body.get("config")));
    if (action === "commit" && !json.startsWith('{"detail":')) {
      dataset = { key: crypto.randomUUID(), json };
      return Response.json({ key: dataset.key });
    }
  } else throw Error("Dataset unavailable. Import the files again.");
  return reply(json, json.startsWith('{"detail":') ? 422 : 200);
}
