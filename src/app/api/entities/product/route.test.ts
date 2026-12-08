import { expect, it, vi } from "vitest";

vi.mock("@/entities/product", () => import("../../../../entities/product/model/schema"));
vi.mock("@/server/one-c/client", () => import("../../../../server/one-c/client"));
vi.mock("@/server/rms/client", () => ({ requireSession: async () => null }));

import { GET } from "./route";

it("returns and caches only the products in GetGoods items", async () => {
  const product = {
    uid: "product-id",
    code: "ЦБ-00001976",
    name: "Икра",
    markingType: "БезОсобенностейУчета",
    isWeight: false,
    isThermalMode: true,
    barcodes: [{ barcode: "4670005504610", unit: "шт", ratio: 1, isBase: false }]
  };
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.json({
    items: [{ ...product, parent_id: "", marked: false, images: [], receipts: [] }],
    hierarchy: [{ uid: "", name: "Готовая продукция" }]
  }));
  const request = new Request("http://app.test/api/entities/product");

  try {
    const response = await GET(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([product]);
    expect(await (await GET(request)).json()).toEqual([product]);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/\/GetGoods$/),
      expect.objectContaining({ cache: "no-store" })
    );
  } finally {
    fetch.mockRestore();
  }
});
