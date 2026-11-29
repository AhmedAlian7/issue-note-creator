"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { guard } from "@/server/session";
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
}
