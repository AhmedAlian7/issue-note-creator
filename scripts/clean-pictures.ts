import "dotenv/config";
import { cleanupImages } from "../src/server/images";
import { db } from "../src/server/db";
try {
  await cleanupImages();
} finally {
  await db.$disconnect();
}
