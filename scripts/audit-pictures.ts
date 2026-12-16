import "dotenv/config";
import { cloudinaryAudit } from "../src/server/images/audit";
import { db } from "../src/server/db";

try {
  console.log(JSON.stringify(await cloudinaryAudit(), null, 2));
} catch {
  console.error(
    "Picture inventory incomplete. Check database, Cloudinary credentials, folder and API quota. No changes made.",
  );
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
