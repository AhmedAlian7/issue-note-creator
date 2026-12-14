import { z } from "zod";
import { productInput, customerInput, userInput, id } from "@/lib/inputs";
import { authorize, type Actor } from "./permissions";
import { audit } from "./audit";
import { db, type Prisma } from "./db";
import { hashPin } from "./auth";
import {
  checkSetNames,
  lockProductCatalogue,
  ProductSetConflict,
} from "./product-sets";

export class MissingPin extends Error {}

const target = z.strictObject({ id: id.optional() });
export const catalogCommand = z
  .discriminatedUnion("kind", [
    target.extend({ kind: z.literal("product"), fields: productInput }),
    target.extend({ kind: z.literal("customer"), fields: customerInput }),
    target.extend({ kind: z.literal("user"), fields: userInput }),
    z.strictObject({
      kind: z.literal("state"),
      entity: z.enum(["product", "customer", "user"]),
      id,
      operation: z.enum(["archive", "review"]),
    }),
  ])
  .refine(
    (c) =>
      c.kind !== "state" || c.entity !== "user" || c.operation === "archive",
  );
type Command = z.infer<typeof catalogCommand>;
export async function changeCatalog(
  actor: Actor,
  command: Command,
  options?: { transaction: Prisma.TransactionClient; keeperProduct?: boolean },
) {
  const entity = command.kind === "state" ? command.entity : command.kind;
  const action =
    entity === "product"
      ? command.id || (command.kind === "product" && command.fields.components)
        ? "product.manage"
        : "product.add"
      : entity === "user"
        ? "user.manage"
        : "customer.manage";
  authorize(actor, action);
  const change = async (tx: Prisma.TransactionClient) => {
    if (entity === "user") {
      const userId = command.id;
      if (userId)
        await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId} FOR UPDATE`;
      const before = userId
        ? await tx.user.findUniqueOrThrow({ where: { id: userId } })
        : undefined;
      if (
        before?.role === "OWNER" ||
        (command.kind === "user" && command.fields.role === "OWNER")
      )
        authorize(actor, "user.owner");
      let after;
      if (command.kind === "user") {
        const { pin, ...fields } = command.fields;
        if (
          process.env.REQUIRE_PROVISIONED_PIN === "true" &&
          !before?.pinHash &&
          !pin
        )
          throw new MissingPin();
        const pinHash = pin ? await hashPin(pin) : undefined;
        after = userId
          ? await tx.user.update({
              where: { id: userId },
              data: { ...fields, pinHash },
            })
          : await tx.user.create({ data: { ...fields, pinHash } });
      } else if (command.kind === "state" && command.operation === "archive") {
        after = await tx.user.update({
          where: { id: userId },
          data: { active: false },
        });
      } else throw new Error("Invalid user operation");
      if (before) await tx.session.deleteMany({ where: { userId: after.id } });
      await audit(
        tx,
        actor.id,
        before ? "update" : "create",
        "User",
        after.id,
        before,
        after,
      );
      return after.id;
    }
    if (entity === "product") {
      await lockProductCatalogue(tx);
      if (command.id)
        await tx.$queryRaw`SELECT id FROM "Product" WHERE id=${command.id} FOR UPDATE`;
      const before = command.id
        ? await tx.product.findUniqueOrThrow({
            where: { id: command.id },
            include: { components: { orderBy: { position: "asc" } } },
          })
        : undefined;
      const flags = {
        createdByKeeper:
          actor.role === "KEEPER" || options?.keeperProduct === true,
        needsReview: actor.role === "KEEPER" || options?.keeperProduct === true,
      };
      let after;
      const include = { components: { orderBy: { position: "asc" } } } as const;
      if (command.kind === "product") {
        const { components, ...fields } = productInput.parse(command.fields);
        const catalog = fields.catalog ?? "ARABIC_STANDARD";
        if (before && before.catalog !== catalog)
          throw new ProductSetConflict();
        if (
          before &&
          fields.needsPicture &&
          (await tx.productImage.count({ where: { productId: before.id } }))
        )
          fields.needsPicture = false;
        if (components && catalog === "ENGLISH_PICTURE")
          fields.needsPicture = false;
        const kind = components ? "SET" : "PIECE";
        if (before && before.kind !== kind) throw new ProductSetConflict();
        if (before?.active !== false)
          await checkSetNames(tx, { id: before?.id, kind, catalog }, [
            fields.nameAr,
            ...fields.aliases,
          ]);
        if (
          catalog === "ENGLISH_PICTURE" &&
          before?.kind === "PIECE" &&
          before.nameEn !== fields.nameEn
        ) {
          const sibling = await tx.productComponent.findFirst({
            where: {
              pieceId: { not: before.id },
              piece: { nameEn: { equals: fields.nameEn, mode: "insensitive" } },
              set: { components: { some: { pieceId: before.id } } },
            },
          });
          if (sibling) throw new ProductSetConflict();
        }
        if (components) {
          const selected = await tx.product.findMany({
            select: { nameEn: true },
            where: {
              id: { in: components.map((c) => c.pieceId) },
              catalog,
              kind: "PIECE",
              active: true,
            },
          });
          if (
            selected.length !== components.length ||
            (catalog === "ENGLISH_PICTURE" &&
              new Set(selected.map((p) => p.nameEn?.toLowerCase())).size !==
                components.length)
          )
            throw new ProductSetConflict();
        }
        const create = components?.map((c, position) => ({ ...c, position }));
        if (before && create)
          await tx.productComponent.deleteMany({ where: { setId: before.id } });
        after = before
          ? await tx.product.update({
              where: { id: before.id },
              data: { ...fields, components: create ? { create } : undefined },
              include,
            })
          : await tx.product.create({
              data: {
                ...fields,
                ...flags,
                kind,
                components: create ? { create } : undefined,
              },
              include,
            });
      } else {
        const review =
          command.kind === "state" && command.operation === "review";
        if (
          !review &&
          (await tx.productComponent.findFirst({
            where: { pieceId: command.id, set: { active: true } },
            select: { pieceId: true },
          }))
        )
          throw new ProductSetConflict();
        after = await tx.product.update({
          where: { id: command.id },
          data: review ? { needsReview: false } : { active: false },
          include,
        });
      }
      await audit(
        tx,
        actor.id,
        before ? "update" : "create",
        "Product",
        after.id,
        before,
        after,
      );
      return after.id;
    }
    if (command.id)
      await tx.$queryRaw`SELECT id FROM "Customer" WHERE id=${command.id} FOR UPDATE`;
    const before = command.id
      ? await tx.customer.findUniqueOrThrow({ where: { id: command.id } })
      : undefined;
    const after =
      command.kind === "customer"
        ? before
          ? await tx.customer.update({
              where: { id: before.id },
              data: command.fields,
            })
          : await tx.customer.create({
              data: { ...command.fields, needsReview: true },
            })
        : await tx.customer.update({
            where: { id: command.id },
            data:
              command.kind === "state" && command.operation === "review"
                ? { needsReview: false }
                : { active: false },
          });
    await audit(
      tx,
      actor.id,
      before ? "update" : "create",
      "Customer",
      after.id,
      before,
      after,
    );
    return after.id;
  };
  return options ? change(options.transaction) : db.$transaction(change);
}
