import { request } from "./client";
import type { ManufacturerListResponse, SolarModuleListResponse } from "../types/api";

export async function getSolarManufacturers(): Promise<string[]> {
  const response = await request<ManufacturerListResponse>("/api/solar/manufacturers");
  return response.manufacturers;
}

export async function getSolarModules(manufacturer: string): Promise<SolarModuleListResponse["modules"]> {
  const params = new URLSearchParams({ manufacturer });
  const response = await request<SolarModuleListResponse>(`/api/solar/modules?${params.toString()}`);
  return response.modules;
}
