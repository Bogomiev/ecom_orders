import { expect, it } from "vitest";
import { assignDraft, assignInput, assignReady, contractorError, dueOptions, dueText, needsOffice, pickRequests, requestText, splitContractors, splitTechnicians, storeText, technicianList, visitOptions, visitText, workOf, type Contractor, type EquipmentRequest, type RequestPick } from "./model";

const now = "2026-12-14T13:10";
const request = (id: number, patch: Partial<EquipmentRequest> = {}): EquipmentRequest => ({
 id, number: `1412-${id}`, store: { id: "s1", code: "0001", name: "01_Тверская", address: "Москва, Тверская, 1", region_id: 1, region: "Москва", tu: "Анна", opens: "10:00", closes: "22:00" },
 unit: { id: id * 10, type_id: 1, no: 1, name: "Шкаф", model: "Шкаф", inv_no: "", place: "", mode: null, value: 7, state: "crit", at: "" }, status: "new", off: false, opened_at: `2026-12-14T0${id}:00:00`,
 technician_id: null, technician: "", technician_phone: "", contractor_id: null, contractor: "", contractor_phone: "", visit: "", due: "", part: "", repaired_at: "", closed_at: "", late: false, events: [], ...patch,
});
const contractor = (id: number, patch: Partial<Contractor> = {}): Contractor => ({ id, name: `Подрядчик ${id}`, contact: "", phone: "", email: "", days: 4, note: "", active: true, store_ids: [], ...patch });
const mine = { technician_id: 7, technician: "Сергей Н." };

it("tells what is with a request", () => {
 expect(visitText("2026-12-14T18:00:00", now)).toBe("сегодня до 18:00");
 expect(visitText("2026-12-15T14:00:00", now)).toBe("завтра до 14:00");
 expect(requestText(request(1), now)).toEqual(["c", "Заявка не взята"]);
 expect(requestText(request(1, { status: "work", ...mine }), now)).toEqual(["w", "Сергей Н., время не указано"]);
 expect(requestText(request(1, { status: "ext", contractor: "Холод", due: "2026-12-10", late: true }), now)).toEqual(["c", "Холод: срок прошёл 10.12"]);
 expect(dueText(request(1, { status: "part", due: "2026-12-20" }), now)).toBe("запчасть до 20.12");
 expect(dueText(request(1, { status: "done", closed_at: "2026-12-13T19:00:00" }), now)).toBe("вчера, 19:00");
 expect(storeText(request(1, { status: "work", visit: "2026-12-14T18:00:00" }), now)).toEqual(["g", "В работе", "Мастер приедет сегодня до 18:00"]);
});
it("puts first what the office must look at", () => {
 const list = [request(1, { status: "check", ...mine }), request(2, { status: "ext", contractor_id: 3, late: true }), request(3), request(4, { off: true }), request(5, { status: "work", ...mine }), request(6, { status: "done", closed_at: "2026-12-14T10:00:00" }), request(7, { status: "back", ...mine })];
 const pick = (p: Partial<RequestPick> = {}) => pickRequests(list, { filter: "open", late: false, executor: "", query: "", ...p }, () => "Холодильный шкаф").map(q => q.id);
 expect(pick()).toEqual([4, 3, 7, 2, 5, 1]);
 expect(pick({ late: true })).toEqual([2]);
 expect(pick({ filter: "work" })).toEqual([7, 5]);
 expect(pick({ filter: "done" })).toEqual([6]);
 expect(pick({ executor: "c3" })).toEqual([2]);
 expect(pick({ query: "1412-5 твер шкаф" })).toEqual([5]);
 expect(list.filter(needsOffice).map(q => q.id)).toEqual([2, 3, 4]);
 expect(workOf(list, 7)).toBe(3);
});
it("offers the technicians and the contractor of the store first", () => {
 const people = [{ id: 1, name: "А", phone: "", region_ids: [1], regions: [] }, { id: 2, name: "Б", phone: "", region_ids: [2], regions: [] }, { id: 3, name: "В", phone: "", region_ids: [], regions: [] }];
 expect(splitTechnicians(people, { region_id: 1 }).near.map(t => t.id)).toEqual([1, 3]);
 expect(splitTechnicians(people, { region_id: null }).far.map(t => t.id)).toEqual([1, 2]);
 const list = [contractor(1, { active: false, store_ids: ["s1"] }), contractor(2), contractor(3, { store_ids: ["s1"] })];
 expect(splitContractors(list, "s1", 0)).toMatchObject({ own: { id: 3 }, near: [{ id: 3 }], far: [{ id: 2 }] });
 expect(splitContractors(list, "s2", 1)).toMatchObject({ own: null, near: [{ id: 1 }] });
});
it("fills the assignment with the usual term", () => {
 const list = [contractor(3, { store_ids: ["s1"] })];
 const d = assignDraft(request(1), list, now);
 expect(d).toMatchObject({ to: "technician", technician: 0, contractor: 3, due: "2026-12-18" });
 expect(assignReady(d, now)).toBe(false);
 expect(assignReady({ ...d, to: "contractor" }, now)).toBe(true);
 expect(assignInput({ ...d, to: "contractor", visit: "x", comment: " № 7 " })).toEqual({ technician_id: 0, contractor_id: 3, visit: "", due: "2026-12-18", comment: "№ 7" });
 // The term has passed: a new one is offered.
 expect(assignDraft(request(1, { status: "ext", contractor_id: 3, due: "2026-12-10", late: true }), list, now)).toMatchObject({ to: "contractor", due: "2026-12-18" });
 expect(visitOptions(now)).toEqual(["2026-12-14T18:00", "2026-12-14T21:00", "2026-12-15T14:00", "2026-12-15T18:00"]);
 expect(dueOptions(now, 4)).toEqual(["2026-12-15", "2026-12-18", "2026-12-21"]);
});
it("checks a contractor", () => {
 const input = { ...contractor(0), name: " подрядчик 1 " };
 expect(contractorError(input, 0, [contractor(1)])).toBe("Такой подрядчик уже есть");
 expect(contractorError(input, 1, [contractor(1)])).toBe("");
 expect(contractorError({ ...input, name: " " }, 1, [])).toBe("Укажите название");
 expect(contractorError({ ...input, days: NaN }, 1, [])).toBe("Срок — от 1 до 60 дней");
});
it("sorts the requests of a technician by the tabs", () => {
 const list = [request(1, { status: "work", ...mine, visit: "2026-12-15T14:00:00" }), request(2, { status: "back", ...mine }), request(3, { status: "work", ...mine, visit: "2026-12-14T18:00:00" }), request(4), request(5, { status: "ext" })];
 expect(technicianList(list, "my").map(q => q.id)).toEqual([2, 3, 1]);
 expect(technicianList(list, "free").map(q => q.id)).toEqual([4]);
});
