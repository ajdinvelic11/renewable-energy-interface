import { request } from "./client";
import type { SaveAssetRequest, SaveAssetResponse } from "../types/api";

export async function saveCustomerAsset(payload: SaveAssetRequest): Promise<SaveAssetResponse> {
  return request<SaveAssetResponse>("/api/customers/assets", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
