export type NumericValue = number | string | null;
export type TechnologyType = "solar" | "wind";

export interface ManufacturerListResponse {
  manufacturers: string[];
}

export interface SolarModule {
  solar_module_id: number;
  manufacturer: string;
  model_number: string | null;
  description: string | null;
  safety_certification: string | null;
  nameplate_pmax_w: NumericValue;
  ptc_w: NumericValue;
}

export interface SolarModuleListResponse {
  modules: SolarModule[];
}

export interface WindTurbine {
  wind_turbine_id: number;
  manufacturer: string;
  name: string | null;
  turbine_type: string | null;
  nominal_power_kw: NumericValue;
  rotor_diameter_m: NumericValue;
  hub_height_m: string | null;
  has_power_curve: boolean | null;
}

export interface WindTurbineListResponse {
  turbines: WindTurbine[];
}

export interface SaveAssetRequest {
  customer_name: string;
  contact_email?: string | null;
  company_name?: string | null;
  project_name: string;
  asset_name?: string | null;
  technology_type: TechnologyType;
  site_name: string;
  country?: string | null;
  city?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  solar_manufacturer?: string | null;
  solar_module_id?: number | null;
  solar_quantity?: number | null;
  solar_tilt_degree?: number | null;
  solar_azimuth_degree?: number | null;
  solar_system_loss_percent?: number | null;
  wind_manufacturer?: string | null;
  wind_turbine_id?: number | null;
  wind_quantity?: number | null;
  expected_usage?: string | null;
  notes?: string | null;
}

export interface AssetSummary {
  technology_type: TechnologyType;
  customer_name: string;
  project_name: string;
  site_name: string;
  asset_name: string | null;
  manufacturer: string | null;
  model: string | null;
  quantity: number | null;
  installed_capacity_kwp: NumericValue;
  practical_capacity_kw: NumericValue;
  total_nominal_power_kw: NumericValue;
  has_power_curve: boolean | null;
}

export interface SaveAssetResponse {
  customer_id: string;
  asset_id: number;
  asset_table_name: string;
  summary: AssetSummary;
}
