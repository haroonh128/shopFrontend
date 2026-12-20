import { http } from "../../core/http";

export const createCost = (data: any) =>
    http.post<any, any>("/Cost", data);

export const getCosts = () =>
    http.get<any>("/Cost");

export const updateCost = (id: string, data: any) =>
    http.put<any, any>(`/Cost/${id}`, data);

export const deleteCost = (id: string) =>
    http.delete<any>(`/Cost/${id}`);
