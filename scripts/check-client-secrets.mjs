import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { config } from "dotenv";

for (const path of [
  ".env.production.local",
  ".env.local",
  ".env.production",
  ".env",
])
  config({ path, quiet: true });

const root = ".next/static";
const probes = [
  "CLOUDINARY_API_SECRET",
  process.env.CLOUDINARY_API_SECRET,
].filter(Boolean);
let scripts = 0;
for (const entry of await readdir(root, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile()) continue;
  const file = join(entry.parentPath, entry.name);
  if (file.endsWith(".js")) scripts++;
  const content = await readFile(file);
  if (probes.some((value) => content.includes(value)))
    throw new Error("Cloudinary credential in client output at " + file);
}
if (!scripts) throw new Error("No client scripts found");
console.log(
  "Checked Cloudinary secret isolation across %d client scripts",
  scripts,
);
