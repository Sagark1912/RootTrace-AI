// Classic worker. All executable assets come from this Netlify deployment.
const root = new URL("/runtime/", self.location.href).href;
let ready;
async function asset(name) {
  const response = await fetch(root + name);
  if (!response.ok) throw Error("Missing runtime file: " + name);
  return response;
}
async function start() {
  importScripts(root + "pyodide.js");
  const py = await self.loadPyodide({ indexURL: root });
  const pure = await (await asset("pure.json")).json();
  await Promise.all([
    ...pure.map(async (name) =>
      py.unpackArchive(await (await asset(name)).arrayBuffer(), "zip"),
    ),
    ...[
      "engine",
      "fusion",
      "benchmark",
      "imports",
      "isolation",
      "browser_engine",
    ].map(async (name) => {
      const file = name + ".py";
      py.FS.writeFile(file, await (await asset(file)).text());
    }),
  ]);
  py.runPython("from browser_engine import execute");
  return py;
}
async function handle({ id, action, files, config }) {
  let py;
  const paths = [];
  try {
    py = await (ready ??= start());
    for (const file of files) {
      const path = "/tmp/input-" + paths.length;
      paths.push(path);
      py.FS.writeFile(path, new Uint8Array(await file.arrayBuffer()));
    }
    py.globals.set("action", action);
    py.globals.set("config", config);
    py.globals.set("names", JSON.stringify(files.map((f) => f.name)));
    const json = py.runPython("execute(action, config, names)");
    self.postMessage({ id, json });
  } catch (error) {
    console.error(error);
    if (!py) ready = undefined;
    self.postMessage({
      id,
      error:
        "Browser analysis failed. Check your connection and retry in a current browser.",
    });
  } finally {
    if (py) {
      for (const path of paths)
        if (py.FS.analyzePath(path).exists) py.FS.unlink(path);
      for (const name of ["config", "action", "names"]) py.globals.delete(name);
    }
  }
}
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(() => handle(data));
};
