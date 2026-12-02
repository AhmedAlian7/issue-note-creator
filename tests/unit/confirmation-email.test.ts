import { randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import {
  saveConfirmationJob,
  sendConfirmation,
} from "@/server/reports/confirmation";
import { sendMail } from "@/server/reports/mailer";

vi.mock("@/server/reports/mailer", () => ({
  sendMail: vi.fn().mockResolvedValue({ rejected: [] }),
}));
afterEach(() => vi.unstubAllEnvs());

it("defaults off and delivers one short email with a signed PDF link when enabled", async () => {
  vi.stubEnv("SESSION_SECRET", "test-confirmation-secret");
  vi.stubEnv("APP_BASE_URL", "https://warehouse.example.test");
  const key = "confirmationEmail";
  const actor = await db.user.create({
    data: { name: "Keeper", username: randomUUID(), role: "KEEPER" },
  });
  const customer = await db.customer.create({ data: { nameAr: "اختبار" } });
  const note = await db.issueNote.create({
    data: {
      status: "CONFIRMED",
      number: 851321,
      date: new Date(),
      customerId: customer.id,
      createdById: actor.id,
    },
  });
  const where = { type_period: { type: "confirmation", period: note.id } };
  try {
    await db.$transaction((tx) => saveConfirmationJob(tx, note.id));
    expect(await db.reportLog.findUnique({ where })).toBeNull();
    await db.setting.create({
      data: {
        key,
        value: { enabled: true, recipients: ["owner@example.test"] },
      },
    });
    const telegramKey = "telegram.notifyOwnerEmail";
    await db.setting.create({ data: { key: telegramKey, value: false } });
    try {
      await db.$transaction((tx) =>
        saveConfirmationJob(tx, note.id, "TELEGRAM"),
      );
      expect(await db.reportLog.findUnique({ where })).toBeNull();
      await db.setting.update({
        where: { key: telegramKey },
        data: { value: true },
      });
      await db.$transaction((tx) =>
        saveConfirmationJob(tx, note.id, "TELEGRAM"),
      );
      expect(await db.reportLog.findUnique({ where })).toMatchObject({
        status: "ready",
      });
      await db.reportLog.delete({ where });
    } finally {
      await db.setting.delete({ where: { key: telegramKey } });
    }
    await db.$transaction((tx) => saveConfirmationJob(tx, note.id));
    await Promise.all([sendConfirmation(note.id), sendConfirmation(note.id)]);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: ["owner@example.test"],
        subject: expect.stringContaining("851321"),
        html: expect.stringContaining(
          "https://warehouse.example.test/api/reports/pdf/" + note.id,
        ),
      }),
    );
    expect((await db.reportLog.findUnique({ where }))?.status).toBe("sent");
  } finally {
    await db.reportLog.deleteMany({
      where: { type: "confirmation", period: note.id },
    });
    await db.setting.deleteMany({ where: { key } });
    // The test database is dropped by the runner. Issued notes are immutable.
  }
});
