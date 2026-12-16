import { it, expect, vi } from "vitest";
import { auditImages } from "@/server/images/audit";

const rows = ["products/one/a", "products/two/b", "previous/item"].map(
  (cloudinaryPublicId, i) => ({
    id: String(i),
    productId: String(i),
    cloudinaryPublicId,
  }),
);
const resources = (...ids: string[]) => ids.map((public_id) => ({ public_id }));
it("reads every folder page and checks older locations separately", async () => {
  const list = vi.fn(async (cursor?: string) =>
    cursor
      ? { resources: resources("products/one/a") }
      : { resources: resources("products/unused"), next_cursor: "more" },
  );
  const lookup = vi.fn(async () => ({ resources: resources("previous/item") }));
  expect(await auditImages(rows, "products/", list, lookup)).toEqual({
    missing: [rows[1]],
    unused: ["products/unused"],
  });
  expect(list.mock.calls).toEqual([[undefined], ["more"]]);
  expect(lookup).toHaveBeenCalledWith(["previous/item"]);
});
it("never emits a partial inventory on provider or pagination errors", async () => {
  for (const list of [
    async () => {
      throw Error("429");
    },
    async () => ({}),
    async () => ({ resources: [], next_cursor: "same" }),
    async () => ({ resources: resources("products-backup/x") }),
  ]) {
    await expect(
      auditImages(rows, "products/", list, vi.fn()),
    ).rejects.toThrow();
  }
});
