import { rmsRequest } from "@/entities/task/api";
import type { AssignInput, ContractorInput, EquipmentRequest, RequestAction, RequestCard, RequestOffice, StoreRequests, TechnicianView } from "./model";

// The office: the open requests and the ones closed lately with who may do them; a request with its history; who does it.
export const loadRequests = () => rmsRequest<RequestOffice>("equipment_requests");
export const loadRequest = (id: number) => rmsRequest<EquipmentRequest>(`equipment_requests/${id}`);
export const assignRequest = (id: number, input: AssignInput) => rmsRequest<EquipmentRequest>(`equipment_requests/${id}/assign`, "PUT", input);
export const saveContractor = (id: number, input: ContractorInput) => rmsRequest<{ id: number }>(`equipment_requests/contractors${id ? `/${id}` : ""}`, id ? "PUT" : "POST", input);
// The store: its open requests and the ones closed today.
export const loadStoreRequests = (store: string) => rmsRequest<StoreRequests>(`equipment_requests/store?store_id=${encodeURIComponent(store)}`);
// The technician: the page, a request with its unit, a unit by the code of its label, a step.
export const loadTechnicianView = () => rmsRequest<TechnicianView>("equipment_requests/service");
export const loadRequestCard = (id: number) => rmsRequest<RequestCard>(`equipment_requests/service/${id}`);
export const loadUnitCard = (unit: number) => rmsRequest<RequestCard>(`equipment_requests/service/units/${unit}`);
export const actRequest = (id: number, action: RequestAction) => rmsRequest<RequestCard>(`equipment_requests/service/${id}`, "PUT", action);
