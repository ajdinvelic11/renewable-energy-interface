import { useEffect, useMemo, useState } from "react";
import { Wind } from "lucide-react";

import { getWindManufacturers, getWindTurbines } from "../api/wind";
import type { WindTurbine } from "../types/api";

export interface WindFormState {
  wind_manufacturer: string;
  wind_turbine_id: string;
  wind_quantity: string;
}

interface WindAssetFormProps {
  values: WindFormState;
  errors: Record<string, string>;
  onChange: (values: WindFormState) => void;
  onSelectedTurbineChange: (turbine: WindTurbine | null) => void;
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

function turbineLabel(turbine: WindTurbine) {
  const nominal = formatValue(turbine.nominal_power_kw, "kW");
  const rotor = formatValue(turbine.rotor_diameter_m, "m rotor");
  return `${turbine.name || turbine.turbine_type || "Unnamed turbine"} - ${nominal} - ${rotor}`;
}

export default function WindAssetForm({ values, errors, onChange, onSelectedTurbineChange }: WindAssetFormProps) {
  const [manufacturers, setManufacturers] = useState<string[]>([]);
  const [turbines, setTurbines] = useState<WindTurbine[]>([]);
  const [loadingManufacturers, setLoadingManufacturers] = useState(false);
  const [loadingTurbines, setLoadingTurbines] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const selectedTurbine = useMemo(
    () => turbines.find((turbine) => String(turbine.wind_turbine_id) === values.wind_turbine_id) || null,
    [turbines, values.wind_turbine_id],
  );

  useEffect(() => {
    let ignore = false;
    setLoadingManufacturers(true);
    getWindManufacturers()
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
    if (!values.wind_manufacturer) {
      setTurbines([]);
      onSelectedTurbineChange(null);
      return () => {
        ignore = true;
      };
    }

    setLoadingTurbines(true);
    setLoadError(null);
    getWindTurbines(values.wind_manufacturer)
      .then((data) => {
        if (!ignore) {
          setTurbines(data);
        }
      })
      .catch((error: Error) => {
        if (!ignore) {
          setLoadError(error.message);
          setTurbines([]);
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoadingTurbines(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [values.wind_manufacturer, onSelectedTurbineChange]);

  useEffect(() => {
    onSelectedTurbineChange(selectedTurbine);
  }, [selectedTurbine, onSelectedTurbineChange]);

  const update = (field: keyof WindFormState, value: string) => {
    onChange({ ...values, [field]: value });
  };

  const quantity = Number(values.wind_quantity);
  const nominalPower = toNumber(selectedTurbine?.nominal_power_kw);
  const totalNominalPower = Number.isFinite(quantity) && quantity > 0 && nominalPower !== null ? quantity * nominalPower : 0;

  return (
    <div className="space-y-6">
      {loadError ? (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {loadError}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <label>
          <span className="field-label">Wind Manufacturer *</span>
          <select
            className="field-input"
            value={values.wind_manufacturer}
            disabled={loadingManufacturers}
            onChange={(event) => onChange({ ...values, wind_manufacturer: event.target.value, wind_turbine_id: "" })}
          >
            <option value="">{loadingManufacturers ? "Loading manufacturers..." : "Select manufacturer"}</option>
            {manufacturers.map((manufacturer) => (
              <option key={manufacturer} value={manufacturer}>
                {manufacturer}
              </option>
            ))}
          </select>
          {errors.wind_manufacturer ? <p className="field-error">{errors.wind_manufacturer}</p> : null}
        </label>

        <label>
          <span className="field-label">Wind Turbine Model *</span>
          <select
            className="field-input"
            value={values.wind_turbine_id}
            disabled={!values.wind_manufacturer || loadingTurbines}
            onChange={(event) => update("wind_turbine_id", event.target.value)}
          >
            <option value="">
              {loadingTurbines ? "Loading turbines..." : values.wind_manufacturer ? "Select turbine" : "Select manufacturer first"}
            </option>
            {turbines.map((turbine) => (
              <option key={turbine.wind_turbine_id} value={turbine.wind_turbine_id}>
                {turbineLabel(turbine)}
              </option>
            ))}
          </select>
          {errors.wind_turbine_id ? <p className="field-error">{errors.wind_turbine_id}</p> : null}
        </label>
      </div>

      {selectedTurbine ? (
        <div className="rounded-lg border border-sky-200 bg-sky-50 p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-sky-800">
            <Wind className="h-4 w-4" aria-hidden="true" />
            Selected turbine details
          </div>
          <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <dt className="text-slate-500">Name</dt>
              <dd className="mt-1 font-semibold text-slate-950">{selectedTurbine.name || "Not available"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Turbine Type</dt>
              <dd className="mt-1 font-semibold text-slate-950">{selectedTurbine.turbine_type || "Not available"}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Nominal Power</dt>
              <dd className="mt-1 font-semibold text-slate-950">{formatValue(selectedTurbine.nominal_power_kw, "kW")}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Rotor Diameter</dt>
              <dd className="mt-1 font-semibold text-slate-950">{formatValue(selectedTurbine.rotor_diameter_m, "m")}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Power Curve</dt>
              <dd className="mt-1 font-semibold text-slate-950">{selectedTurbine.has_power_curve ? "Yes" : "No"}</dd>
            </div>
          </dl>
          <p className="mt-4 text-sm text-slate-700">Hub Height: {selectedTurbine.hub_height_m || "Not available"}</p>
        </div>
      ) : null}

      <div className="grid gap-5 md:grid-cols-2">
        <label>
          <span className="field-label">Number of Turbines *</span>
          <input
            className="field-input"
            type="number"
            min="1"
            step="1"
            value={values.wind_quantity}
            onChange={(event) => update("wind_quantity", event.target.value)}
          />
          {errors.wind_quantity ? <p className="field-error">{errors.wind_quantity}</p> : null}
        </label>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <span className="block text-sm font-medium text-slate-500">Total Nominal Power</span>
          <strong className="mt-2 block text-2xl font-semibold text-slate-950">{totalNominalPower.toFixed(2)} kW</strong>
        </div>
      </div>
    </div>
  );
}
