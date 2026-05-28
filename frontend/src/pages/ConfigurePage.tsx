import { FormEvent, useMemo, useState } from "react";
import { ArrowLeft, Check, Loader2, ServerCrash, SunMedium, Wind } from "lucide-react";
import { Link } from "react-router-dom";

import { ApiError } from "../api/client";
import { saveCustomerAsset } from "../api/customers";
import FormSection from "../components/FormSection";
import SolarAssetForm, { type SolarFormState } from "../components/SolarAssetForm";
import SummaryCard from "../components/SummaryCard";
import WindAssetForm, { type WindFormState } from "../components/WindAssetForm";
import type { SaveAssetRequest, SaveAssetResponse, SolarModule, TechnologyType, WindTurbine } from "../types/api";

type FormErrors = Record<string, string>;

interface CustomerState {
  customer_name: string;
  company_name: string;
  contact_email: string;
  project_name: string;
}

interface SiteState {
  site_name: string;
  country: string;
  city: string;
  latitude: string;
  longitude: string;
}

interface AssetMetaState {
  asset_name: string;
  expected_usage: string;
  notes: string;
}

const initialCustomer: CustomerState = {
  customer_name: "",
  company_name: "",
  contact_email: "",
  project_name: "",
};

const initialSite: SiteState = {
  site_name: "",
  country: "",
  city: "",
  latitude: "",
  longitude: "",
};

const initialSolar: SolarFormState = {
  solar_manufacturer: "",
  solar_module_id: "",
  solar_quantity: "1",
  solar_tilt_degree: "25",
  solar_azimuth_degree: "180",
  solar_system_loss_percent: "14",
};

const initialWind: WindFormState = {
  wind_manufacturer: "",
  wind_turbine_id: "",
  wind_quantity: "1",
};

const initialMeta: AssetMetaState = {
  asset_name: "",
  expected_usage: "",
  notes: "",
};

function toNumber(value: string): number | null {
  if (value.trim() === "") {
    return null;
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function numberOrZero(value: unknown): number {
  if (value === null || value === undefined || value === "") {
    return 0;
  }
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function optionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function validateRequired(errors: FormErrors, key: string, value: string, label: string) {
  if (!value.trim()) {
    errors[key] = `${label} is required.`;
  }
}

function validateNumberRange(
  errors: FormErrors,
  key: string,
  value: string,
  label: string,
  min: number,
  max: number,
  required: boolean,
) {
  if (!value.trim()) {
    if (required) {
      errors[key] = `${label} is required.`;
    }
    return;
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    errors[key] = `${label} must be a valid number.`;
    return;
  }
  if (numeric < min || numeric > max) {
    errors[key] = `${label} must be between ${min} and ${max}.`;
  }
}

export default function ConfigurePage() {
  const [customer, setCustomer] = useState<CustomerState>(initialCustomer);
  const [site, setSite] = useState<SiteState>(initialSite);
  const [technology, setTechnology] = useState<TechnologyType>("solar");
  const [solar, setSolar] = useState<SolarFormState>(initialSolar);
  const [wind, setWind] = useState<WindFormState>(initialWind);
  const [meta, setMeta] = useState<AssetMetaState>(initialMeta);
  const [selectedSolarModule, setSelectedSolarModule] = useState<SolarModule | null>(null);
  const [selectedWindTurbine, setSelectedWindTurbine] = useState<WindTurbine | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedResult, setSavedResult] = useState<SaveAssetResponse | null>(null);

  const liveEstimate = useMemo(() => {
    if (technology === "solar") {
      const quantity = Number(solar.solar_quantity);
      const nameplate = numberOrZero(selectedSolarModule?.nameplate_pmax_w);
      const ptc = numberOrZero(selectedSolarModule?.ptc_w);
      return {
        primary: Number.isFinite(quantity) ? `${((quantity * nameplate) / 1000).toFixed(2)} kWp` : "0.00 kWp",
        secondary: Number.isFinite(quantity) ? `${((quantity * ptc) / 1000).toFixed(2)} kW practical` : "0.00 kW practical",
      };
    }

    const quantity = Number(wind.wind_quantity);
    const nominal = numberOrZero(selectedWindTurbine?.nominal_power_kw);
    return {
      primary: Number.isFinite(quantity) ? `${(quantity * nominal).toFixed(2)} kW` : "0.00 kW",
      secondary: selectedWindTurbine?.has_power_curve ? "Power curve available" : "Power curve not available",
    };
  }, [selectedSolarModule, selectedWindTurbine, solar.solar_quantity, technology, wind.wind_quantity]);

  const validateForm = () => {
    const nextErrors: FormErrors = {};
    validateRequired(nextErrors, "customer_name", customer.customer_name, "Customer Name");
    validateRequired(nextErrors, "project_name", customer.project_name, "Project Name");
    validateRequired(nextErrors, "site_name", site.site_name, "Site Name");

    if (customer.contact_email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.contact_email.trim())) {
      nextErrors.contact_email = "Contact Email must be a valid email address.";
    }

    validateNumberRange(nextErrors, "latitude", site.latitude, "Latitude", -90, 90, false);
    validateNumberRange(nextErrors, "longitude", site.longitude, "Longitude", -180, 180, false);

    if (technology === "solar") {
      validateRequired(nextErrors, "solar_manufacturer", solar.solar_manufacturer, "Solar Manufacturer");
      validateRequired(nextErrors, "solar_module_id", solar.solar_module_id, "Solar Module Model");
      validateNumberRange(nextErrors, "solar_quantity", solar.solar_quantity, "Number of Modules", 1, Number.MAX_SAFE_INTEGER, true);
      validateNumberRange(nextErrors, "solar_tilt_degree", solar.solar_tilt_degree, "Tilt Degree", 0, 90, true);
      validateNumberRange(nextErrors, "solar_azimuth_degree", solar.solar_azimuth_degree, "Azimuth Degree", 0, 360, true);
      validateNumberRange(nextErrors, "solar_system_loss_percent", solar.solar_system_loss_percent, "System Loss Percent", 0, 100, true);
    } else {
      validateRequired(nextErrors, "wind_manufacturer", wind.wind_manufacturer, "Wind Manufacturer");
      validateRequired(nextErrors, "wind_turbine_id", wind.wind_turbine_id, "Wind Turbine Model");
      validateNumberRange(nextErrors, "wind_quantity", wind.wind_quantity, "Number of Turbines", 1, Number.MAX_SAFE_INTEGER, true);
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const buildPayload = (): SaveAssetRequest => ({
    customer_name: customer.customer_name.trim(),
    company_name: optionalText(customer.company_name),
    contact_email: optionalText(customer.contact_email),
    project_name: customer.project_name.trim(),
    asset_name: optionalText(meta.asset_name),
    expected_usage: optionalText(meta.expected_usage),
    notes: optionalText(meta.notes),
    technology_type: technology,
    site_name: site.site_name.trim(),
    country: optionalText(site.country),
    city: optionalText(site.city),
    latitude: toNumber(site.latitude),
    longitude: toNumber(site.longitude),
    ...(technology === "solar"
      ? {
          solar_manufacturer: solar.solar_manufacturer,
          solar_module_id: Number(solar.solar_module_id),
          solar_quantity: Number(solar.solar_quantity),
          solar_tilt_degree: Number(solar.solar_tilt_degree),
          solar_azimuth_degree: Number(solar.solar_azimuth_degree),
          solar_system_loss_percent: Number(solar.solar_system_loss_percent),
        }
      : {
          wind_manufacturer: wind.wind_manufacturer,
          wind_turbine_id: Number(wind.wind_turbine_id),
          wind_quantity: Number(wind.wind_quantity),
        }),
  });

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    setSavedResult(null);

    if (!validateForm()) {
      return;
    }

    setSaving(true);
    try {
      const result = await saveCustomerAsset(buildPayload());
      setSavedResult(result);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      if (error instanceof ApiError) {
        setSubmitError(error.message);
      } else if (error instanceof Error) {
        setSubmitError(error.message);
      } else {
        setSubmitError("Saving failed. Please try again.");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAnotherAsset = () => {
    setSavedResult(null);
    setSubmitError(null);
    setErrors({});
    setMeta(initialMeta);
    setSolar(initialSolar);
    setWind(initialWind);
    setSelectedSolarModule(null);
    setSelectedWindTurbine(null);
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-10 lg:py-14">
      <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-950">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Home
          </Link>
          <h1 className="mt-5 text-4xl font-semibold text-slate-950">Asset Configuration</h1>
          <p className="mt-3 max-w-3xl text-base leading-7 text-slate-600">
            Select catalog-backed solar or wind assets and store customer-specific snapshots for later forecast and ML scheduling workflows.
          </p>
        </div>
      </div>

      {savedResult ? (
        <div className="mb-8 space-y-4">
          <SummaryCard result={savedResult} />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleAnotherAsset}
              className="inline-flex items-center gap-2 rounded-md bg-slate-950 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              Add another asset
            </button>
            <Link
              to="/"
              className="inline-flex items-center rounded-md border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              Back to Home
            </Link>
          </div>
        </div>
      ) : null}

      {submitError ? (
        <div className="mb-8 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-5 text-sm text-red-800">
          <ServerCrash className="mt-0.5 h-5 w-5 flex-none" aria-hidden="true" />
          <div>
            <strong className="block font-semibold">Could not save asset configuration</strong>
            <span className="mt-1 block">{submitError}</span>
          </div>
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <form onSubmit={handleSubmit} noValidate className="rounded-lg border border-slate-200 bg-white p-6 shadow-soft lg:p-8">
          <FormSection
            title="Customer Information"
            description="Customer and project details are used to find or create the customer-specific asset table."
          >
            <div className="grid gap-5 md:grid-cols-2">
              <label>
                <span className="field-label">Customer Name *</span>
                <input
                  className="field-input"
                  value={customer.customer_name}
                  onChange={(event) => setCustomer({ ...customer, customer_name: event.target.value })}
                />
                {errors.customer_name ? <p className="field-error">{errors.customer_name}</p> : null}
              </label>
              <label>
                <span className="field-label">Company Name</span>
                <input
                  className="field-input"
                  value={customer.company_name}
                  onChange={(event) => setCustomer({ ...customer, company_name: event.target.value })}
                />
              </label>
              <label>
                <span className="field-label">Contact Email</span>
                <input
                  className="field-input"
                  type="email"
                  value={customer.contact_email}
                  onChange={(event) => setCustomer({ ...customer, contact_email: event.target.value })}
                />
                {errors.contact_email ? <p className="field-error">{errors.contact_email}</p> : null}
              </label>
              <label>
                <span className="field-label">Project Name *</span>
                <input
                  className="field-input"
                  value={customer.project_name}
                  onChange={(event) => setCustomer({ ...customer, project_name: event.target.value })}
                />
                {errors.project_name ? <p className="field-error">{errors.project_name}</p> : null}
              </label>
            </div>
          </FormSection>

          <FormSection title="Site Information" description="The site coordinates are optional now and ready for later weather joins.">
            <div className="grid gap-5 md:grid-cols-2">
              <label>
                <span className="field-label">Site Name *</span>
                <input
                  className="field-input"
                  value={site.site_name}
                  onChange={(event) => setSite({ ...site, site_name: event.target.value })}
                />
                {errors.site_name ? <p className="field-error">{errors.site_name}</p> : null}
              </label>
              <label>
                <span className="field-label">Country</span>
                <input
                  className="field-input"
                  value={site.country}
                  onChange={(event) => setSite({ ...site, country: event.target.value })}
                />
              </label>
              <label>
                <span className="field-label">City</span>
                <input className="field-input" value={site.city} onChange={(event) => setSite({ ...site, city: event.target.value })} />
              </label>
              <div className="grid gap-5 sm:grid-cols-2">
                <label>
                  <span className="field-label">Latitude</span>
                  <input
                    className="field-input"
                    type="number"
                    min="-90"
                    max="90"
                    step="0.000001"
                    value={site.latitude}
                    onChange={(event) => setSite({ ...site, latitude: event.target.value })}
                  />
                  {errors.latitude ? <p className="field-error">{errors.latitude}</p> : null}
                </label>
                <label>
                  <span className="field-label">Longitude</span>
                  <input
                    className="field-input"
                    type="number"
                    min="-180"
                    max="180"
                    step="0.000001"
                    value={site.longitude}
                    onChange={(event) => setSite({ ...site, longitude: event.target.value })}
                  />
                  {errors.longitude ? <p className="field-error">{errors.longitude}</p> : null}
                </label>
              </div>
            </div>
          </FormSection>

          <FormSection title="Asset Type" description="Choose the renewable technology and then select a catalog-backed asset.">
            <div className="grid gap-4 md:grid-cols-2">
              <button
                type="button"
                onClick={() => setTechnology("solar")}
                className={`rounded-lg border p-5 text-left transition ${
                  technology === "solar" ? "border-emerald-500 bg-emerald-50 ring-2 ring-emerald-100" : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-md bg-emerald-100 text-emerald-700">
                    <SunMedium className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-semibold text-slate-950">Solar PV</span>
                    <span className="mt-1 block text-sm text-slate-600">PV modules with Pmax and PTC snapshots.</span>
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setTechnology("wind")}
                className={`rounded-lg border p-5 text-left transition ${
                  technology === "wind" ? "border-sky-500 bg-sky-50 ring-2 ring-sky-100" : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-md bg-sky-100 text-sky-700">
                    <Wind className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-semibold text-slate-950">Wind Turbine</span>
                    <span className="mt-1 block text-sm text-slate-600">Turbines with power and rotor metadata.</span>
                  </span>
                </span>
              </button>
            </div>
          </FormSection>

          <FormSection title={technology === "solar" ? "Solar Asset Selection" : "Wind Asset Selection"}>
            {technology === "solar" ? (
              <SolarAssetForm
                values={solar}
                errors={errors}
                onChange={setSolar}
                onSelectedModuleChange={setSelectedSolarModule}
              />
            ) : (
              <WindAssetForm
                values={wind}
                errors={errors}
                onChange={setWind}
                onSelectedTurbineChange={setSelectedWindTurbine}
              />
            )}
          </FormSection>

          <FormSection title="Asset Metadata" description="Optional labels and notes are stored with the customer asset snapshot.">
            <div className="grid gap-5 md:grid-cols-2">
              <label>
                <span className="field-label">Asset Name</span>
                <input
                  className="field-input"
                  value={meta.asset_name}
                  onChange={(event) => setMeta({ ...meta, asset_name: event.target.value })}
                />
              </label>
              <label>
                <span className="field-label">Expected Usage</span>
                <input
                  className="field-input"
                  value={meta.expected_usage}
                  onChange={(event) => setMeta({ ...meta, expected_usage: event.target.value })}
                />
              </label>
              <label className="md:col-span-2">
                <span className="field-label">Notes</span>
                <textarea
                  className="field-input min-h-28 resize-y"
                  value={meta.notes}
                  onChange={(event) => setMeta({ ...meta, notes: event.target.value })}
                />
              </label>
            </div>
          </FormSection>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-md bg-slate-950 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Check className="h-4 w-4" aria-hidden="true" />}
              Save Asset Configuration
            </button>
          </div>
        </form>

        <aside className="h-fit rounded-lg border border-slate-200 bg-white p-6 shadow-soft lg:sticky lg:top-24">
          <span className="text-sm font-semibold uppercase text-slate-500">Current Estimate</span>
          <strong className="mt-3 block text-3xl font-semibold text-slate-950">{liveEstimate.primary}</strong>
          <p className="mt-2 text-sm text-slate-600">{liveEstimate.secondary}</p>
          <div className="mt-6 border-t border-slate-200 pt-5">
            <dl className="space-y-4 text-sm">
              <div>
                <dt className="text-slate-500">Technology</dt>
                <dd className="mt-1 font-semibold text-slate-950">{technology === "solar" ? "Solar PV" : "Wind Turbine"}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Catalog Selection</dt>
                <dd className="mt-1 font-semibold text-slate-950">
                  {technology === "solar"
                    ? selectedSolarModule?.model_number || "Pending"
                    : selectedWindTurbine?.name || selectedWindTurbine?.turbine_type || "Pending"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Project</dt>
                <dd className="mt-1 font-semibold text-slate-950">{customer.project_name || "Pending"}</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>
    </div>
  );
}
