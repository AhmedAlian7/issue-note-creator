import { z } from "zod";
import { db, type Prisma } from "../db";
import { audit } from "../audit";
import { authorize, type Actor } from "../permissions";

export const previewModes = ["text", "numbered", "image"] as const;

export const telegramSettingsInput = z.strictObject({
  enabled: z.boolean(),
  draftExpiryMinutes: z.int().min(1).max(1440),
  quantityWarningThreshold: z.int().min(1).max(2147483647),
  duplicateWindowMinutes: z.int().min(1).max(1440),
  previewMode: z.enum(previewModes),
  notifyOwnerEmail: z.boolean(),
});
export type TelegramSettings = z.infer<typeof telegramSettingsInput>;

export const telegramDefaults: TelegramSettings = {
  enabled: true,
  draftExpiryMinutes: 30,
  quantityWarningThreshold: 100,
  duplicateWindowMinutes: 10,
  previewMode: "text",
  notifyOwnerEmail: true,
};

const keys = {
  enabled: "telegram.enabled",
  draftExpiryMinutes: "telegram.draftExpiryMinutes",
  quantityWarningThreshold: "telegram.quantityWarningThreshold",
  duplicateWindowMinutes: "telegram.duplicateWindowMinutes",
  previewMode: "telegram.previewMode",
  notifyOwnerEmail: "telegram.notifyOwnerEmail",
} as const;

type Client = Pick<Prisma.TransactionClient, "setting">;

function read<T>(
  rows: { key: string; value: Prisma.JsonValue }[],
  key: string,
  schema: z.ZodType<T>,
  fallback: T,
) {
  const parsed = schema.safeParse(rows.find((row) => row.key === key)?.value);
  return parsed.success ? parsed.data : fallback;
}

export async function loadTelegramSettings(
  client: Client = db,
): Promise<TelegramSettings> {
  const rows = await client.setting.findMany({
    where: { key: { in: Object.values(keys) } },
  });
  return {
    enabled: read(
      rows,
      keys.enabled,
      telegramSettingsInput.shape.enabled,
      telegramDefaults.enabled,
    ),
    draftExpiryMinutes: read(
      rows,
      keys.draftExpiryMinutes,
      telegramSettingsInput.shape.draftExpiryMinutes,
      telegramDefaults.draftExpiryMinutes,
    ),
    quantityWarningThreshold: read(
      rows,
      keys.quantityWarningThreshold,
      telegramSettingsInput.shape.quantityWarningThreshold,
      telegramDefaults.quantityWarningThreshold,
    ),
    duplicateWindowMinutes: read(
      rows,
      keys.duplicateWindowMinutes,
      telegramSettingsInput.shape.duplicateWindowMinutes,
      telegramDefaults.duplicateWindowMinutes,
    ),
    previewMode: read(
      rows,
      keys.previewMode,
      telegramSettingsInput.shape.previewMode,
      telegramDefaults.previewMode,
    ),
    notifyOwnerEmail: read(
      rows,
      keys.notifyOwnerEmail,
      telegramSettingsInput.shape.notifyOwnerEmail,
      telegramDefaults.notifyOwnerEmail,
    ),
  };
}

export async function saveTelegramSettings(actor: Actor, input: unknown) {
  authorize(actor, "telegram.manage");
  const settings = telegramSettingsInput.parse(input);
  await db.$transaction(async (tx) => {
    for (const [field, key] of Object.entries(keys)) {
      const value = settings[field as keyof TelegramSettings];
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))::text`;
      const before = await tx.setting.findUnique({ where: { key } });
      const after = await tx.setting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      });
      await audit(
        tx,
        actor.id,
        before ? "update" : "create",
        "Setting",
        key,
        before ?? undefined,
        after,
      );
    }
  });
  return settings;
}

export async function telegramNotifyOwner(client: Client = db) {
  return read(
    await client.setting.findMany({
      where: { key: keys.notifyOwnerEmail },
    }),
    keys.notifyOwnerEmail,
    telegramSettingsInput.shape.notifyOwnerEmail,
    telegramDefaults.notifyOwnerEmail,
  );
}
