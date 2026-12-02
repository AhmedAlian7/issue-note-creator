"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { guard } from "@/server/session";
import { removeLearnedAlias } from "@/server/telegram/aliases";
import { registerTelegramWebhook } from "@/server/telegram/webhook";
import {
  generateLink,
  revokeLink,
  setEnabled,
} from "@/server/telegram/accounts";
export async function generate(_previous: string | null, form: FormData) {
  const actor = await guard("telegram.manage");
  return (await generateLink(actor, z.uuid().parse(form.get("userId")))) ?? "";
}
export async function revoke(form: FormData) {
  await revokeLink(
    await guard("telegram.manage"),
    z.uuid().parse(form.get("userId")),
  );
  revalidatePath("/admin/telegram");
}
export async function toggle(form: FormData) {
  await setEnabled(
    await guard("telegram.manage"),
    z.stringbool().parse(form.get("enabled")),
  );
  revalidatePath("/admin/telegram");
  revalidatePath("/settings");
}

export async function removeAlias(form: FormData) {
  const actor = await guard("telegram.manage");
  const fields = z
    .object({ productId: z.uuid(), alias: z.string().min(1).max(4096) })
    .parse({
      productId: form.get("productId"),
      alias: form.get("alias"),
    });
  await removeLearnedAlias(actor, fields.productId, fields.alias);
  revalidatePath("/admin/telegram");
}

export async function registerWebhook() {
  await guard("telegram.manage");
  const registered = await registerTelegramWebhook();
  revalidatePath("/admin/telegram");
  return registered;
}
