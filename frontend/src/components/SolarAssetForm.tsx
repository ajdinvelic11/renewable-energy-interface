import { useEffect, useMemo, useState } from "react";
import { SunMedium } from "lucide-react";

import { getSolarManufacturers, getSolarModules } from "../api/solar";
import type { SolarModule } from "../types/api";

export interface SolarFormState {
  solar_manufacturer: string;
  solar_module_id: string;
  solar_quantity: string;
  solar_tilt_degree: string;
  solar_azimuth_degree: string;
  solar_system_loss_percent: string;
}

interface SolarAssetFormProps {
  values: SolarFormState;
  errors: Record<string, string>;
  onChange: (values: SolarFormState) => void;
  onSelectedModuleChange: (module: SolarModule | null) => void;
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function formatValue(value: unknown, unit: string) {
  const numeric = toNumber(value);
  if (numeric === null) {
    return "Not available";
  }
  return `${numeric.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${unit}`;
}

function moduleLabel(module: SolarModule) {
  const pmax = formatValue(module.nameplate_pmax_w, "W");
  const ptc = formatValue(module.ptc_w, "W PTC");
  return `${module.model_number || "Unnamed module"} - ${pmax} - ${ptc}`;
}

export default function SolarAssetForm({ values, errors, onChange, onSelectedModuleChange }: SolarAssetFormProps) {
  const [manufacturers, setManufacturers] = useState<string[]>([]);
  const [modules, setModules] = useState<SolarModule[]>([]);
  const [loadingManufacturers, setLoadingManufacturers] = useState(false);
  const [loadingModules, setLoadingModules] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const selectedModule = useMemo(
    () => modules.find((module) => String(module.solar_module_id) === values.solar_module_id) || null,
    [modules, values.solar_module_id],
  );

  useEffect(() => {
    let ignore = false;
    setLoadingManufacturers(true);
    getSolarManufacturers()
      .then((data) => {
        if (!ignore) {
          setManufacturers(data);
        }
      })
      .catch((error: Error) => {
        if (!ignore) {
          setLoadError(error.message);
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoadingManufacturers(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;
    if (!values.solar_manufacturer) {
      setModules([]);
      onSelectedModuleChange(null);
      return () => {
        ignore = true;
      };
    }

    setLoadingModules(true);
    setLoadError(null);
    getSolarModules(values.solar_manufacturer)
      .then((data) => {
        if (!ignore) {
          setModules(data);
        }
      })
      .catch((error: Error) => {
        if (!ignore) {
          setLoadError(error.message);
          setModules([]);
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoadingModules(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [values.solar_manufacturer, onSelectedModuleChange]);

  useEffect(() => {
    onSelectedModuleChange(selectedModule);
  }, [selectedModule, onSelectedModuleChange]);

  const update = (field: keyof SolarFormState, value: string) => {
    onChange({ ...values, [field]: value });
  };

  const quantity = Number(values.solar_quantity);
  const nameplate = toNumber(selectedModule?.nameplate_pmax_w);
  const ptc = toNumber(selectedModule?.ptc_w);
  const installedCapacity = Number.isFinite(quantity) && quantity > 0 && nameplate !== null ? (quantity * nameplate) / 1000 : 0;
  const practicalCapacity = Number.isFinite(quantity) && quantity > 0 && ptc !== null ? (quantity * ptc) / 1000 : 0;

  return (
    <div className="space-y-6">
      {loadError ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {loadError}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <label>
          <span className="field-label">Solar Manufacturer *</span>
          <select
            className="field-input"
            value={values.solar_manufacturer}
            disabled={loadingManufacturers}
            onChange={(event) => onChange({ ...values, solar_manufacturer: event.target.value, solar_module_id: "" })}
          >
            <option value="">{loadingManufacturers ? "Loading manufacturers..." : "Select manufacturer"}</option>
            {manufacturers.map((manufacturer) => (
              <option key={manufacturer} value={manufacturer}>
                {manufacturer}
              </option>
            ))}
          </select>
          {errors.solar_manufacturer ? <p className="field-error">{errors.solar_manufacturer}</p> : null}
        </label>

        <label>
          <span className="field-label">Solar Module Model *</span>
          <select
            className="field-input"
            value={values.solar_module_id}
            disabled={!values.solar_manufacturer || loadingModules}
            onChange={(event) => update("solar_module_id", event.target.value)}
          >
            <option value="">
              {loadingModules ? "Loading modules..." : values.solar_manufacturer ? "Select module" : "Select manufacturer first"}
            </option>
            {modules.map((module) => (
              <option key={module.solar_module_id} value={module.solar_module_id}>
                {moduleLabel(module)}
              </option>
            ))}
          </select>
          {errors.solar_module_id ? <p className="field-error">{errors.solar_module_id}</p> : null}
        </label>
      </div>

      {selectedModule ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
            <SunMedium className="h-4 w-4" aria-hidden="true" />
            Selected module details
          </div>
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-slate-500">Model Number</dt>
              <dd className="mt-1 font-semibold text-slate-950">{selectedModule.model_number || "Not available"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Nameplate Pmax</dt>
              <dd className="mt-1 font-semibold text-slate-950">{formatValue(selectedModule.nameplate_pmax_w, "W")}</dd>
            </div>
            <div>
              <dt className="text-slate-500">PTC</dt>
              <dd className="mt-1 font-semibold text-slate-950">{formatValue(selectedModule.ptc_w, "W")}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Safety Certification</dt>
              <dd className="mt-1 font-semibold text-slate-950">{selectedModule.safety_certification || "Not available"}</dd>
            </div>
          </dl>
          {selectedModule.description ? <p className="mt-4 text-sm leading-6 text-slate-700">{selectedModule.description}</p> : null}
        </div>
      ) : null}

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        <label>
          <span className="field-label">Number of Modules *</span>
          <input
            className="field-input"
            type="number"
            min="1"
            step="1"
            value={values.solar_quantity}
            onChange={(event) => update("solar_quantity", event.target.value)}
          />
          {errors.solar_quantity ? <p className="field-error">{errors.solar_quantity}</p> : null}
        </label>

        <label>
          <span className="field-label">Tilt Degree *</span>
          <input
            className="field-input"
            type="number"
            min="0"
            max="90"
            step="0.01"
            value={values.solar_tilt_degree}
            onChange={(event) => update("solar_tilt_degree", event.target.value)}
          />
          {errors.solar_tilt_degree ? <p className="field-error">{errors.solar_tilt_degree}</p> : null}
        </label>

        <label>
          <span className="field-label">Azimuth Degree *</span>
          <input
            className="field-input"
            type="number"
            min="0"
            max="360"
            step="0.01"
            value={values.solar_azimuth_degree}
            onChange={(event) => update("solar_azimuth_degree", event.target.value)}
          />
          {errors.solar_azimuth_degree ? <p className="field-error">{errors.solar_azimuth_degree}</p> : null}
        </label>

        <label>
          <span className="field-label">System Loss Percent *</span>
          <input
            className="field-input"
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={values.solar_system_loss_percent}
            onChange={(event) => update("solar_system_loss_percent", event.target.value)}
          />
          {errors.solar_system_loss_percent ? <p className="field-error">{errors.solar_system_loss_percent}</p> : null}
        </label>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <span className="block text-sm font-medium text-slate-500">Installed Capacity</span>
          <strong className="mt-2 block text-2xl font-semibold text-slate-950">{installedCapacity.toFixed(2)} kWp</strong>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <span className="block text-sm font-medium text-slate-500">Estimated Practical Capacity</span>
          <strong className="mt-2 block text-2xl font-semibold text-slate-950">{practicalCapacity.toFixed(2)} kW</strong>
        </div>
      </div>
    </div>
  );
}
