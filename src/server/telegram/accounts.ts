import { randomBytes } from "node:crypto";
import { db, type Prisma } from "../db";
import { digest } from "../auth";
import { audit } from "../audit";
import { allowed, authorize, type Actor } from "../permissions";

export const settingKey = "telegram.enabled";
export async function botEnabled() {
  const row = await db.setting.findUnique({ where: { key: settingKey } });
  return !row || row.value === true;
}
export async function setEnabled(actor: Actor, value: boolean) {
  authorize(actor, "telegram.manage");
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${settingKey}))::text`;
    await tx.setting.upsert({
      where: { key: settingKey },
      create: { key: settingKey, value },
      update: { value },
    });
    await audit(
      tx,
      actor.id,
      "telegram.enabled",
      "Setting",
      settingKey,
      undefined,
      { value },
    );
  });
}
async function lockAccount(tx: Prisma.TransactionClient, userId: string) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId} FOR UPDATE`;
  return tx.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, active: true, name: true, role: true },
  });
}
function invalidate(tx: Prisma.TransactionClient, userId: string) {
  return tx.telegramLinkCode.updateMany({
    where: { userId, usedAt: null },
    data: { usedAt: new Date() },
  });
}
export async function generateLink(actor: Actor, userId: string) {
  authorize(actor, "telegram.manage");
  const username = process.env.TELEGRAM_BOT_USERNAME;
  if (!username || !/^[a-zA-Z0-9_]+$/.test(username)) return null;
  return db.$transaction(async (tx) => {
    const user = await lockAccount(tx, userId);
    if (
      !user.active ||
      (user.role === "OWNER" && !allowed(actor.role, "user.owner"))
    )
      return null;
    const code = randomBytes(32).toString("base64url");
    await invalidate(tx, userId);
    await tx.telegramLinkCode.create({
      data: {
        userId,
        codeHash: digest(code),
        expiresAt: new Date(Date.now() + 15 * 60_000),
      },
    });
    await audit(tx, actor.id, "telegram.code.generate", "User", userId);
    return `https://t.me/${username}?start=${code}`;
  });
}
export async function revokeLink(actor: Actor, userId: string) {
  authorize(actor, "telegram.manage");
  await db.$transaction(async (tx) => {
    const user = await lockAccount(tx, userId);
    if (user.role === "OWNER") authorize(actor, "user.owner");
    await tx.telegramLink.updateMany({
      where: { userId },
      data: { active: false },
    });
    await invalidate(tx, userId);
    await tx.telegramDraftLog.updateMany({
      where: { userId, status: "OPEN" },
      data: { status: "CANCELLED" },
    });
    await tx.telegramSession.deleteMany({ where: { userId } });
    await audit(tx, actor.id, "telegram.revoke", "User", userId);
  });
}
export async function redeem(
  codeHash: string,
  senderId: number,
  chatId: number,
  updateId: number,
) {
  return db.$transaction(async (tx) => {
    const code = await tx.telegramLinkCode.findUnique({ where: { codeHash } });
    if (!code) return null;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(${BigInt(senderId)})::text`;
    const user = await lockAccount(tx, code.userId);
    if (!user.active || !allowed(user.role, "workspace")) return null;
    const existing = await tx.telegramLink.findUnique({
      where: { telegramUserId: senderId },
    });
    if (existing && existing.userId !== user.id) return null;
    // The worker can retry after linking commits but sending the greeting fails.
    if (existing?.active && existing.linkedUpdateId === BigInt(updateId))
      return user;
    const now = new Date();
    const claim = await tx.telegramLinkCode.updateMany({
      where: { codeHash, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (!claim.count) return null;
    const data = {
      telegramUserId: senderId,
      chatId,
      active: true,
      linkedAt: now,
      linkedUpdateId: updateId,
    };
    await tx.telegramSession.deleteMany({ where: { userId: user.id } });
    await tx.telegramLink.upsert({
      where: { userId: user.id },
      create: { ...data, userId: user.id },
      update: data,
    });
    await audit(tx, user.id, "telegram.link", "User", user.id);
    return user;
  });
}
export async function telegramAdmin(actor: Actor) {
  authorize(actor, "telegram.manage");
  const [enabled, users] = await Promise.all([
    botEnabled(),
    db.user.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        role: true,
        active: true,
        telegramLink: { select: { active: true, linkedAt: true } },
      },
    }),
  ]);
  return { enabled, users };
}
