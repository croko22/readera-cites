// Keep large JSON parsing and archive inflation away from input/paint work.
export function extractInWorker(file, signal) {
  let worker;
  try {
    worker = new Worker(new URL("./readEraIntake.worker.js", import.meta.url), { type: "module" });
  } catch {
    // Older browsers and restrictive environments retain the local import path.
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const finish = (error, result) => {
      signal?.removeEventListener("abort", abort);
      worker.terminate();
      if (error) reject(error);
      else resolve(result);
    };
    const abort = () => finish(new DOMException("Import aborted", "AbortError"));
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }) => {
      finish(data.error ? new Error(data.error) : null, data.result);
    };
    worker.onerror = () => {
      finish(new Error("Could not process this backup. Try a library.json file instead"));
    };
    try { worker.postMessage(file); } catch (error) { finish(error); }
  });
}
