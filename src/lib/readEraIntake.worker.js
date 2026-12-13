import { extractBooksLocally } from "./readEraIntake";

self.onmessage = async ({ data: file }) => {
  try {
    self.postMessage({ result: await extractBooksLocally(file) });
  } catch (error) {
    self.postMessage({ error: error?.message || "Invalid file format" });
  }
};
