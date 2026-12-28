import type { GoodsKind } from "../markdown/model";
import { rmsRequest } from "../task/api";
import type { DiscountVariants, ReasonInput, RequestRules, RuleInput, RuleVerdict, StoreReasons } from "./model";

// «АРМ товароведа» → «Правила и сроки» (RMS checks the application of the roles). Every change answers the whole
// section as it is now.
export const loadRequestRules = () => rmsRequest<RequestRules>("request_rules");
export const setRulesOn = (on: boolean) => rmsRequest<RequestRules>("request_rules/mode", "PUT", { on });
export const saveDiscounts = (v: DiscountVariants) => rmsRequest<RequestRules>("request_rules/discounts", "PUT", v);
export const saveReason = (id: number, v: ReasonInput) => id ? rmsRequest<RequestRules>(`request_rules/reasons/${id}`, "PUT", v) : rmsRequest<RequestRules>("request_rules/reasons", "POST", v);
export const deleteReason = (id: number) => rmsRequest<RequestRules>(`request_rules/reasons/${id}`, "DELETE");
export const saveRule = (id: number, v: RuleInput) => id ? rmsRequest<RequestRules>(`request_rules/rules/${id}`, "PUT", v) : rmsRequest<RequestRules>("request_rules/rules", "POST", v);
export const deleteRule = (id: number) => rmsRequest<RequestRules>(`request_rules/rules/${id}`, "DELETE");
// How many requests waiting for approval meet the rule being edited.
export const testRule = (v: RuleInput) => rmsRequest<{ all: number; fits: number }>("request_rules/rules/test", "POST", v);
// How the rules look at a pending request.
export const loadVerdict = (request: number) => rmsRequest<RuleVerdict>(`goods_requests/${request}/rule`);
// The reasons a store chooses from (any signed-in user of the store).
export const loadStoreReasons = (kind: GoodsKind) => rmsRequest<StoreReasons>(`markdowns/reasons?kind=${kind}`);
