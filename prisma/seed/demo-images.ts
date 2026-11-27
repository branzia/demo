/**
 * Download the demo catalogue's product photos into public/demo/products/.
 *   npm run demo:images
 * Run it before `npm run db:seed:demo` so the demo store serves its own copies.
 * Photos come from dummyjson.com (free product images for demos and testing).
 */
import fs from "node:fs";
import path from "node:path";
import { DEMO_CATALOG, DEMO_IMAGE_CDN, demoPhotoFile } from "./demo-catalog";

async function main() {
  let saved = 0;
  let skipped = 0;
  for (const p of DEMO_CATALOG.flatMap((c) => c.products)) {
    for (let n = 1; n <= (p.photos ?? 1); n++) {
      const file = path.join("public", demoPhotoFile(p, n));
      if (fs.existsSync(file)) {
        skipped++;
        continue;
      }
      const res = await fetch(encodeURI(`${DEMO_IMAGE_CDN}/${p.photo}/${n}.webp`));
      if (!res.ok) {
        console.warn(`! ${p.name} photo ${n}: HTTP ${res.status}`);
        continue;
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      saved++;
    }
  }
  console.log(`• Demo photos: ${saved} downloaded, ${skipped} already there.`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
