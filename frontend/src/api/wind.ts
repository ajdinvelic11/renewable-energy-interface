import { request } from "./client";
import type { ManufacturerListResponse, WindTurbineListResponse } from "../types/api";

export async function getWindManufacturers(): Promise<string[]> {
  const response = await request<ManufacturerListResponse>("/api/wind/manufacturers");
  return response.manufacturers;
}

export async function getWindTurbines(manufacturer: string): Promise<WindTurbineListResponse["turbines"]> {
  const params = new URLSearchParams({ manufacturer });
  const response = await request<WindTurbineListResponse>(`/api/wind/turbines?${params.toString()}`);
  return response.turbines;
}
