import { beforeEach, expect, it, vi } from "vitest";
vi.mock("@/server/rms/client", () => ({ requireSession: vi.fn(), proxyRMS: vi.fn(), authError: (status: number) => new Response(null, { status }) }));
import { requireSession, proxyRMS } from "@/server/rms/client";
import { DELETE, GET, POST, PUT } from "./route";
import { NextResponse } from "next/server";
const handlers = { GET, POST, PUT, DELETE };
type Method = keyof typeof handlers;
const context = (path: string) => ({ params: Promise.resolve({ path: path.split("/") }) });
const call = (method: Method, path: string) => handlers[method](new Request(`http://app.test/api/rms/${path}`, { method }), context(path.split("?")[0]));
beforeEach(() => { vi.resetAllMocks(); vi.mocked(requireSession).mockResolvedValue(null); vi.mocked(proxyRMS).mockResolvedValue(new NextResponse()); });
it.each<[Method, string, string]>([
  ["GET", "admin/stores", "/admin/stores/"],
  ["PUT", "admin/stores/00000000-0000-0000-0000-000000000001", "/admin/stores/00000000-0000-0000-0000-000000000001"],
  ["PUT", "admin/stores", "/admin/stores/"],
  ["GET", "admin/store_directory", "/admin/store_directory"],
  ["GET", "admin/store_owners", "/admin/store_owners/"],
  ["POST", "admin/store_owners", "/admin/store_owners/"],
  ["PUT", "admin/store_owners/2", "/admin/store_owners/2"],
  ["DELETE", "admin/store_owners/2", "/admin/store_owners/2"],
  ["GET", "admin/regions", "/admin/regions/"],
  ["POST", "admin/regions", "/admin/regions/"],
  ["PUT", "admin/regions/3", "/admin/regions/3"],
  ["DELETE", "admin/regions/3", "/admin/regions/3"],
])("checks admin access for %s %s", async (method, path, target) => {
  vi.mocked(requireSession).mockResolvedValueOnce(new NextResponse(null, { status: 403 }));
  expect((await call(method, path)).status).toBe(403);
  expect(requireSession).toHaveBeenCalledWith(expect.any(Request), true);
  expect(proxyRMS).not.toHaveBeenCalled();

  expect((await call(method, path)).status).toBe(200);
  expect(proxyRMS).toHaveBeenCalledWith(expect.any(Request), target);
});
it.each<[Method, string, string]>([
  ["GET", "stoppers", "/stoppers/"],
  ["POST", "stoppers", "/stoppers/"],
  ["PUT", "stoppers/3", "/stoppers/3"],
  ["DELETE", "stoppers/3", "/stoppers/3"],
  ["GET", "stoppers/positions?from=2026-11-02&to=2026-11-16&store_id=a&store_id=b", "/stoppers/positions?from=2026-11-02&to=2026-11-16&store_id=a&store_id=b"],
  ["POST", "stoppers/positions", "/stoppers/positions"],
  ["PUT", "stoppers/positions/stopper", "/stoppers/positions/stopper"],
  ["PUT", "stoppers/positions/period", "/stoppers/positions/period"],
  ["GET", "stoppers/products?q=%D0%B8%D0%BA", "/stoppers/products?q=%D0%B8%D0%BA"],
  ["GET", "storage_groups", "/storage_groups/"],
  ["POST", "storage_groups", "/storage_groups/"],
  ["PUT", "storage_groups/2", "/storage_groups/2"],
  ["DELETE", "storage_groups/2", "/storage_groups/2"],
  ["GET", "storage_groups/products", "/storage_groups/products"],
  ["PUT", "storage_groups/products", "/storage_groups/products"],
  ["GET", "storage_groups/hierarchy", "/storage_groups/hierarchy"],
  ["GET", "products", "/products"],
  ["GET", "product_hierarchy", "/product_hierarchy"],
  ["GET", "product_categories", "/product_categories"],
  ["PUT", "storage_groups/hierarchy", "/storage_groups/hierarchy"],
  ["GET", "equipment_types", "/equipment_types/"],
  ["POST", "equipment_types", "/equipment_types/"],
  ["PUT", "equipment_types/4", "/equipment_types/4"],
  ["DELETE", "equipment_types/4", "/equipment_types/4"],
  ["GET", "equipment_models", "/equipment_models/"],
  ["POST", "equipment_models", "/equipment_models/"],
  ["PUT", "equipment_models/12", "/equipment_models/12"],
  ["DELETE", "equipment_models/12", "/equipment_models/12"],
  ["GET", "store_equipment", "/store_equipment/"],
  ["POST", "store_equipment", "/store_equipment/"],
  ["GET", "store_equipment/stores", "/store_equipment/stores"],
  ["GET", "store_equipment?store_id=018e166f-4220-11f1-95f7-00155d1a2b22", "/store_equipment/?store_id=018e166f-4220-11f1-95f7-00155d1a2b22"],
  ["PUT", "store_equipment/5", "/store_equipment/5"],
  ["PUT", "store_equipment/layout", "/store_equipment/layout"],
  ["DELETE", "store_equipment/5", "/store_equipment/5"],
  ["GET", "markdowns?store_id=s", "/markdowns/?store_id=s"],
  ["POST", "markdowns", "/markdowns/"],
  ["GET", "markdowns/product?store_id=s&barcode=2210234012344", "/markdowns/product?store_id=s&barcode=2210234012344"],
  ["PUT", "markdowns/7/finish", "/markdowns/7/finish"],
  ["PUT", "markdowns/7/withdraw", "/markdowns/7/withdraw"],
  ["PUT", "markdowns/7/document", "/markdowns/7/document"],
  ["POST", "markdowns/send", "/markdowns/send"],
  ["GET", "franchise/stores?day=today", "/franchise/stores/?day=today"],
  ["GET", "franchise/stores/921ce2aa-913c-11ee-8d9f-00155d1a6906/hours?day=today", "/franchise/stores/921ce2aa-913c-11ee-8d9f-00155d1a6906/hours?day=today"],
  ["GET", "franchise/stores/921ce2aa-913c-11ee-8d9f-00155d1a6906/days", "/franchise/stores/921ce2aa-913c-11ee-8d9f-00155d1a6906/days"],
  ["GET", "shelf_life", "/shelf_life/"],
  ["PUT", "shelf_life/settings", "/shelf_life/settings"],
  ["POST", "shelf_life/schemes", "/shelf_life/schemes"],
  ["DELETE", "shelf_life/schemes/3", "/shelf_life/schemes/3"],
  ["PUT", "shelf_life/groups/921ce2aa-913c-11ee-8d9f-00155d1a6906", "/shelf_life/groups/921ce2aa-913c-11ee-8d9f-00155d1a6906"],
  ["PUT", "shelf_life/products/921ce2aa-913c-11ee-8d9f-00155d1a6906", "/shelf_life/products/921ce2aa-913c-11ee-8d9f-00155d1a6906"],
  ["PUT", "shelf_life/products", "/shelf_life/products"],
  ["GET", "shelf_life/tasks?days=7", "/shelf_life/tasks?days=7"],
  ["GET", "tasks/7/shelf_life", "/tasks/7/shelf_life"],
  ["PUT", "tasks/7/shelf_life/921ce2aa-913c-11ee-8d9f-00155d1a6906", "/tasks/7/shelf_life/921ce2aa-913c-11ee-8d9f-00155d1a6906"],
  ["GET", "sales/stores/921ce2aa-913c-11ee-8d9f-00155d1a6906/days", "/sales/stores/921ce2aa-913c-11ee-8d9f-00155d1a6906/days"],
  ["POST", "markdowns/7/photos", "/markdowns/7/photos"],
  ["GET", "markdowns/photos/018e166f-4220-11f1-95f7-00155d1a2b22", "/markdowns/photos/018e166f-4220-11f1-95f7-00155d1a2b22"],
  ["GET", "goods_requests", "/goods_requests/"],
  ["PUT", "goods_requests/7/approve", "/goods_requests/7/approve"],
  ["PUT", "goods_requests/7/reject", "/goods_requests/7/reject"],
  ["PUT", "goods_requests/7/check", "/goods_requests/7/check"],
  ["PUT", "goods_requests/7/revoke", "/goods_requests/7/revoke"],
  ["PUT", "goods_requests/7/hold", "/goods_requests/7/hold"],
  ["GET", "goods_requests/search?q=000918", "/goods_requests/search?q=000918"],
  ["PUT", "goods_requests/settings", "/goods_requests/settings"],
  ["GET", "goods_requests/7/rule", "/goods_requests/7/rule"],
  ["GET", "markdowns/reasons?kind=return", "/markdowns/reasons?kind=return"],
  ["GET", "request_rules", "/request_rules/"],
  ["PUT", "request_rules/mode", "/request_rules/mode"],
  ["PUT", "request_rules/discounts", "/request_rules/discounts"],
  ["POST", "request_rules/reasons", "/request_rules/reasons"],
  ["DELETE", "request_rules/reasons/3", "/request_rules/reasons/3"],
  ["PUT", "request_rules/rules/2", "/request_rules/rules/2"],
  ["POST", "request_rules/rules/test", "/request_rules/rules/test"],
  ["GET", "goods_requests/7/history", "/goods_requests/7/history"],
  ["GET", "goods_requests/stores", "/goods_requests/stores"],
  ["PUT", "goods_requests/stores/018e166f-4220-11f1-95f7-00155d1a2b22", "/goods_requests/stores/018e166f-4220-11f1-95f7-00155d1a2b22"],
  ["GET", "goods_requests/returns", "/goods_requests/returns"],
  ["GET", "goods_requests/returns/018e166f-4220-11f1-95f7-00155d1a2b22", "/goods_requests/returns/018e166f-4220-11f1-95f7-00155d1a2b22"],
  ["GET", "pricing/models", "/pricing/models"],
  ["PUT", "pricing/models/921ce2aa-913c-11ee-8d9f-00155d1a6906", "/pricing/models/921ce2aa-913c-11ee-8d9f-00155d1a6906"],
  ["GET", "pricing/stores", "/pricing/stores"],
  ["GET", "pricing/prices", "/pricing/prices"],
  ["GET", "pricing/prices/921ce2aa-913c-11ee-8d9f-00155d1a6906/history", "/pricing/prices/921ce2aa-913c-11ee-8d9f-00155d1a6906/history"],
  ["GET", "sales_plans?year=2026", "/sales_plans/?year=2026"],
  ["GET", "sales_plans/log?year=2026", "/sales_plans/log?year=2026"],
  ["GET", "sales_plans/days?year=2026&month=12", "/sales_plans/days?year=2026&month=12"],
  ["PUT", "sales_plans/days", "/sales_plans/days"],
  ["POST", "sales_plans/generate", "/sales_plans/generate"],
  ["GET", "sales_plans/weekdays", "/sales_plans/weekdays"],
  ["POST", "sales_plans/import", "/sales_plans/import"],
  ["PUT", "sales_plans/plan", "/sales_plans/plan"],
  ["GET", "sales/store?store_id=s", "/sales/store?store_id=s"],
  ["GET", "sales/stores", "/sales/stores"],
  ["GET", "sales/stores/7c140a67-43d7-11f1-95f7-00155d1a2b22/card", "/sales/stores/7c140a67-43d7-11f1-95f7-00155d1a2b22/card"],
  ["PUT", "sales/stores/7c140a67-43d7-11f1-95f7-00155d1a2b22/card", "/sales/stores/7c140a67-43d7-11f1-95f7-00155d1a2b22/card"],
  ["POST", "sellers/events", "/sellers/events"], ["POST", "sellers/check", "/sellers/check"], ["POST", "sellers/admin", "/sellers/admin"],
  ["GET", "favorite_stores", "/favorite_stores"],
  ["PUT", "favorite_stores", "/favorite_stores"],
  ["GET", "stores/11111111-1111-1111-1111-111111111111/testing", "/stores/11111111-1111-1111-1111-111111111111/testing"],
  ["GET", "sales/rating?period=today", "/sales/rating?period=today"],
  ["GET", "tasks/types", "/tasks/types"],
  ["POST", "tasks/manual", "/tasks/manual"],
  ["GET", "tasks/7/stoppers", "/tasks/7/stoppers"],
  ["PUT", "tasks/7/stoppers/check", "/tasks/7/stoppers/check"],
  ["GET", "tasks/7/price_tags", "/tasks/7/price_tags"],
  ["POST", "tasks/7/price_tags", "/tasks/7/price_tags"],
  ["PUT", "tasks/7/price_tags/printed", "/tasks/7/price_tags/printed"],
  ["GET", "tasks/7/price_tags/products?q=%D1%87%D0%B0%D0%B9", "/tasks/7/price_tags/products?q=%D1%87%D0%B0%D0%B9"],
  ["PUT", "tasks/7/price_tags/12", "/tasks/7/price_tags/12"],
  ["DELETE", "tasks/7/price_tags/12", "/tasks/7/price_tags/12"],
  ["GET", "tasks/price_tags/product?store_id=s&product_id=p", "/tasks/price_tags/product?store_id=s&product_id=p"],
  ["POST", "tasks/price_tags/product", "/tasks/price_tags/product"],
  ["GET", "users/7/pin", "/users/7/pin"],
  ["POST", "users/7/credentials", "/users/7/credentials"]
])("forwards %s %s", async (method, path, target) => {
  await call(method, path);
  expect(proxyRMS).toHaveBeenCalledWith(expect.any(Request), target);
});
it.each<[Method, string]>([["POST", "users/7/pin"], ["GET", "users/7/credentials"], ["GET", "users/0/pin"], ["PUT", "users/7/credentials"], ["PUT", "stoppers"], ["GET", "stoppers/3"], ["DELETE", "stoppers/positions"], ["PUT", "stoppers/0"], ["GET", "stoppers/positions/period"], ["PUT", "stoppers/products"], ["PUT", "stoppers/storage_modes"], ["PUT", "storage_groups"], ["GET", "storage_groups/2"], ["POST", "storage_groups/products"], ["DELETE", "storage_groups/0"], ["PUT", "equipment_types"], ["GET", "equipment_types/4"], ["POST", "equipment_types/4"], ["PUT", "equipment_models"], ["GET", "equipment_models/12"], ["PUT", "store_equipment"], ["PUT", "markdowns"], ["GET", "markdowns/office"], ["PUT", "markdowns/7/answer"], ["GET", "markdowns/7"], ["POST", "markdowns/7/finish"], ["GET", "markdowns/photos/x"], ["POST", "goods_requests"], ["GET", "goods_requests/7"], ["PUT", "goods_requests/7/rule"], ["POST", "request_rules"], ["GET", "request_rules/rules"], ["PUT", "request_rules/reasons/0"], ["DELETE", "request_rules/mode"], ["PUT", "goods_requests/7/cancel"], ["GET", "markdowns/7/withdraw"], ["GET", "markdowns/send"], ["PUT", "franchise/stores/921ce2aa-913c-11ee-8d9f-00155d1a6906/card"], ["GET", "franchise/stores/7/hours"], ["GET", "sales/stores/7/days"], ["GET", "shelf_life/schemes"], ["PUT", "shelf_life/groups/x"], ["PUT", "tasks/7/shelf_life/x"], ["POST", "tasks/7/shelf_life"], ["POST", "markdowns/7/document"], ["PUT", "goods_requests/returns"], ["GET", "goods_requests/returns/7"], ["PUT", "pricing/prices"], ["PUT", "pricing/models/x"], ["GET", "pricing/models/921ce2aa-913c-11ee-8d9f-00155d1a6906"], ["DELETE", "pricing/stores"], ["GET", "goods_requests/7/approve"], ["GET", "goods_requests/7/hold"], ["GET", "goods_requests/settings"], ["PUT", "goods_requests/search"], ["PUT", "goods_requests/7/history"], ["POST", "goods_requests/stores"], ["PUT", "goods_requests/stores/7"], ["GET", "goods_requests/0/history"], ["PUT", "goods_requests/0/check"], ["DELETE", "markdowns/7/photos"], ["POST", "store_equipment/stores"], ["GET", "store_equipment/5"], ["DELETE", "store_equipment/0"], ["GET", "promotions"], ["POST", "tasks/types"], ["GET", "tasks/manual"], ["PUT", "tasks/0/stoppers/check"], ["POST", "tasks/7/stoppers"], ["DELETE", "tasks/7/price_tags"], ["GET", "tasks/7/price_tags/12"], ["DELETE", "tasks/7/price_tags/printed"], ["PUT", "tasks/7/price_tags/0"], ["POST", "tasks/7/price_tags/products"], ["PUT", "tasks/price_tags/product"], ["POST", "sales_plans"], ["DELETE", "sales_plans/plan"], ["GET", "sales_plans/import"], ["PUT", "sales_plans/2026"], ["GET", "sales"], ["POST", "sales/store"]])("rejects %s %s before contacting RMS", async (method, path) => {
  const response = await call(method, path);
  expect(response.status).toBe(404);
  expect(requireSession).not.toHaveBeenCalled();
  expect(proxyRMS).not.toHaveBeenCalled();
});

it("forwards return history, saves, and status changes", async () => {
  const id = "12f04198-820d-11f1-95f7-00155d1a2b22";
  await call("GET", `return_request?store_id=${id}&history_days=-3`);
  expect(proxyRMS).toHaveBeenLastCalledWith(expect.any(Request), `/return_request/?store_id=${id}&history_days=-3`);

  await call("POST", `return_request?store_id=${id}`);
  expect(proxyRMS).toHaveBeenLastCalledWith(expect.any(Request), `/return_request/?store_id=${id}`);

  await call("PUT", `return_request/${id}?store_id=${id}`);
  expect(proxyRMS).toHaveBeenLastCalledWith(expect.any(Request), `/return_request/${id}?store_id=${id}`);

  await call("POST", `return_request/${id}/status?store_id=${id}`);
  expect(proxyRMS).toHaveBeenLastCalledWith(expect.any(Request), `/return_request/${id}/status?store_id=${id}`, false, 30_000);

  await call("GET", `return_request/${id}/status?store_id=${id}`);
  expect(proxyRMS).toHaveBeenLastCalledWith(expect.any(Request), `/return_request/${id}/status?store_id=${id}`, false, 30_000);
});
it("lets only admins load the own product hierarchy", async () => {
  vi.mocked(requireSession).mockResolvedValueOnce(new NextResponse(null, { status: 403 }));
  expect((await call("PUT", "product_categories")).status).toBe(403);
  expect(requireSession).toHaveBeenCalledWith(expect.any(Request), true);
  expect(proxyRMS).not.toHaveBeenCalled();
  expect((await call("PUT", "product_categories")).status).toBe(200);
  expect(proxyRMS).toHaveBeenCalledWith(expect.any(Request), "/product_categories", false, 60_000);
  expect((await call("DELETE", "product_categories")).status).toBe(404);
});
it.each<[Method, string]>([
  ["GET", "supplies/setup"], ["GET", "supplies/schedule?month=2026-12"], ["GET", "supplies/store?store_id=s"], ["GET", "supplies/picking"],
  ["POST", "supplies/items"], ["PUT", "supplies/items/3"], ["DELETE", "supplies/items/3"], ["PUT", "supplies/items/3/settings"], ["PUT", "supplies/categories/2/move"],
  ["PUT", "supplies/groups/2/restore"], ["DELETE", "supplies/windows/4"], ["GET", "supplies/requests?month=2026-12"], ["PUT", "supplies/requests/next"], ["POST", "supplies/requests/print"],
  ["GET", "supplies/requests/1001"], ["PUT", "supplies/requests/1001/extend"], ["PUT", "supplies/store/1001/accept"], ["GET", "supplies/picking/1001"], ["POST", "supplies/picking/badge"], ["PUT", "supplies/picking/1001/lines/3"], ["PUT", "supplies/picking/1001/ship"],
])("passes %s %s of the supplies to RMS", async (method, path) => {
  vi.mocked(requireSession).mockResolvedValueOnce(new NextResponse(null, { status: 401 }));
  expect((await call(method, path)).status).toBe(401);
  expect(proxyRMS).not.toHaveBeenCalled();
  expect((await call(method, path)).status).toBe(200);
  expect(proxyRMS).toHaveBeenCalledWith(expect.any(Request), `/${path}`);
});
it.each<[Method, string]>([["POST", "supplies/setup"], ["GET", "supplies/items"], ["DELETE", "supplies/store/1001/draft"], ["GET", "supplies/store/1001/draft"], ["PUT", "supplies/picking"], ["PUT", "supplies/picking/0/ship"], ["PUT", "supplies/requests/1001"], ["POST", "supplies/items/3/photo"], ["GET", "supplies/x"]])("rejects %s %s of the supplies", async (method, path) => {
  expect((await call(method, path)).status).toBe(404);
  expect(proxyRMS).not.toHaveBeenCalled();
});
it.each<[Method, string, string?]>([
  ["GET", "schedules?from=2026-12-14&to=2026-12-20", "schedules/?from=2026-12-14&to=2026-12-20"], ["PUT", "schedules/shifts"], ["PUT", "schedules/timesheets"], ["POST", "schedules/people"], ["PUT", "schedules/people/7"],
  ["POST", "schedules/exports"], ["DELETE", "schedules/timesheets/7/2026-12-14"],
  ["GET", "photo_reports?day=2026-12-14", "photo_reports/?day=2026-12-14"], ["GET", "photo_reports/store?store_id=s"], ["GET", "photo_reports/config"], ["GET", "photo_reports/7"], ["PUT", "photo_reports/7/check"],
  ["PUT", "photo_reports/7/skip"], ["PUT", "photo_reports/7/late"], ["POST", "photo_reports/7/send"], ["DELETE", "photo_reports/7/photos/11111111-1111-1111-1111-111111111111"], ["PUT", "photo_reports/config/stores"],
  ["POST", "photo_reports/config/areas"], ["PUT", "photo_reports/config/areas/3"], ["DELETE", "photo_reports/config/areas/3"],
])("passes %s %s of the schedules and the photo reports to RMS", async (method, path, target = path) => {
  vi.mocked(requireSession).mockResolvedValueOnce(new NextResponse(null, { status: 401 }));
  expect((await call(method, path)).status).toBe(401);
  expect(proxyRMS).not.toHaveBeenCalled();
  expect((await call(method, path)).status).toBe(200);
  expect(proxyRMS).toHaveBeenCalledWith(expect.any(Request), `/${target}`);
});
it.each<[Method, string]>([["POST", "schedules"], ["GET", "schedules/people"], ["DELETE", "schedules/timesheets/7"], ["DELETE", "photo_reports/7"], ["DELETE", "photo_reports/7/photos/3"], ["GET", "photo_reports/photos/3/content"],
  ["PUT", "photo_reports/config"]])("does not proxy %s %s", async (method, path) => {
  expect((await call(method, path)).status).toBe(404);
  expect(proxyRMS).not.toHaveBeenCalled();
});
it("gives a long upload to a photo of a report and keeps the photos with the browser", async () => {
  const photo = "photo_reports/photos/11111111-1111-1111-1111-111111111111/content";
  vi.mocked(requireSession).mockResolvedValueOnce(new NextResponse(null, { status: 401 })).mockResolvedValueOnce(new NextResponse(null, { status: 401 }));
  expect([(await call("GET", photo)).status, (await call("POST", "photo_reports/7/photos")).status]).toEqual([401, 401]);
  expect(proxyRMS).not.toHaveBeenCalled();
  await call("POST", "photo_reports/7/photos");
  expect(proxyRMS).toHaveBeenLastCalledWith(expect.any(Request), "/photo_reports/7/photos", false, 60_000);
  const response = await call("GET", `${photo}?small=1`);
  expect(proxyRMS).toHaveBeenLastCalledWith(expect.any(Request), `/${photo}?small=1`);
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(response.headers.get("Cache-Control")).toContain("private");
});
it.each<[Method, string, string?]>([
  ["GET", "temperatures?day=2026-12-14", "temperatures/?day=2026-12-14"], ["GET", "temperatures/store?store_id=s"], ["POST", "temperatures/store"],
  ["GET", "temperatures/units/7"], ["GET", "temperatures/stores/11111111-1111-1111-1111-111111111111?day=2026-12-14"],
])("passes %s %s of the temperature journals to RMS", async (method, path, target = path) => {
  vi.mocked(requireSession).mockResolvedValueOnce(new NextResponse(null, { status: 401 }));
  expect((await call(method, path)).status).toBe(401);
  expect(proxyRMS).not.toHaveBeenCalled();
  expect((await call(method, path)).status).toBe(200);
  expect(proxyRMS).toHaveBeenCalledWith(expect.any(Request), `/${target}`);
});
it.each<[Method, string, string?]>([
  ["GET", "equipment_requests", "equipment_requests/"], ["GET", "equipment_requests/7"], ["PUT", "equipment_requests/7/assign"], ["POST", "equipment_requests/contractors"], ["PUT", "equipment_requests/contractors/2"],
  ["GET", "equipment_requests/store?store_id=s"], ["GET", "equipment_requests/service"], ["GET", "equipment_requests/service/7"], ["PUT", "equipment_requests/service/7"], ["GET", "equipment_requests/service/units/42"],
  ["GET", "admin/executors?from=2026-12-01&to=2026-12-14", "admin/executors/?from=2026-12-01&to=2026-12-14"], ["GET", "admin/executors/people"], ["POST", "admin/executors/people"], ["PUT", "admin/executors/people/5"], ["DELETE", "admin/executors/people/5"], ["POST", "admin/executors/people/5/badge"], ["POST", "admin/executors/printed"],
])("passes %s %s of the equipment requests to RMS", async (method, path, target = path) => {
  vi.mocked(requireSession).mockResolvedValueOnce(new NextResponse(null, { status: 401 }));
  expect((await call(method, path)).status).toBe(401);
  expect((await call(method, path)).status).toBe(200);
  expect(proxyRMS).toHaveBeenCalledWith(expect.any(Request), `/${target}`);
});
it.each<[Method, string]>([["POST", "equipment_requests"], ["PUT", "equipment_requests/7"], ["GET", "equipment_requests/contractors"], ["DELETE", "equipment_requests/contractors/2"], ["PUT", "equipment_requests/service/units/42"], ["GET", "admin/executors/people/5"], ["POST", "admin/executors/technicians"], ["GET", "admin/executors/printed"], ["GET", "admin/executors/x"]])("rejects %s %s of the equipment requests", async (method, path) => {
  expect((await call(method, path)).status).toBe(404);
  expect(proxyRMS).not.toHaveBeenCalled();
});
it.each<[Method, string]>([["POST", "temperatures"], ["PUT", "temperatures/store"], ["GET", "temperatures/units/0"], ["GET", "temperatures/stores/x"]])("rejects %s %s of the temperature journals", async (method, path) => {
  expect((await call(method, path)).status).toBe(404);
  expect(proxyRMS).not.toHaveBeenCalled();
});
it("keeps the photo of a position with the browser and closes it to a guest", async () => {
  vi.mocked(requireSession).mockResolvedValueOnce(new NextResponse(null, { status: 401 }));
  expect((await call("GET", "supplies/items/3/photo?v=1")).status).toBe(401);
  const response = await call("GET", "supplies/items/3/photo?v=1");
  expect(proxyRMS).toHaveBeenCalledWith(expect.any(Request), "/supplies/items/3/photo");
  expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  expect(response.headers.get("Cache-Control")).toContain("private");
});
