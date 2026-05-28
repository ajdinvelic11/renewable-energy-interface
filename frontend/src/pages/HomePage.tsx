import { ArrowRight, BarChart3, SunMedium, Wind } from "lucide-react";
import { Link } from "react-router-dom";

import FeatureCard from "../components/FeatureCard";

export default function HomePage() {
  return (
    <div className="mx-auto max-w-7xl px-6 py-16 lg:py-24">
      <section className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <div className="inline-flex rounded-md border border-emerald-200 bg-white px-3 py-1 text-sm font-semibold text-emerald-700 shadow-sm">
            Sustainable AI Infrastructure
          </div>
          <h1 className="mt-7 max-w-4xl text-5xl font-semibold tracking-normal text-slate-950 lg:text-6xl">
            Renewable Asset Configuration Platform
          </h1>
          <p className="mt-6 max-w-2xl text-xl leading-8 text-slate-700">
            Configure solar and wind assets for forecast-based sustainable AI training.
          </p>
          <p className="mt-6 max-w-3xl text-base leading-7 text-slate-600">
            Die Plattform ermöglicht Kunden, Solar- und Windenergie-Assets auszuwählen. Diese Auswahl wird gespeichert und später
            mit Wetterprognosen kombiniert, um die erwartete erneuerbare Energie je Standort und Zeitfenster zu berechnen.
          </p>
          <div className="mt-9">
            <Link
              to="/configure"
              className="inline-flex items-center gap-2 rounded-md bg-slate-950 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
            >
              Start Asset Configuration
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-soft">
          <div className="grid gap-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-700">Forecast-ready asset profile</span>
                <span className="rounded-md bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-800">Active</span>
              </div>
              <div className="mt-6 grid gap-3">
                <div className="h-2 rounded bg-emerald-500" style={{ width: "76%" }} />
                <div className="h-2 rounded bg-sky-500" style={{ width: "62%" }} />
                <div className="h-2 rounded bg-slate-300" style={{ width: "48%" }} />
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-5">
                <span className="block text-sm text-slate-500">Catalog Source</span>
                <strong className="mt-2 block text-2xl text-slate-950">PostgreSQL</strong>
              </div>
              <div className="rounded-lg border border-slate-200 p-5">
                <span className="block text-sm text-slate-500">Snapshot Storage</span>
                <strong className="mt-2 block text-2xl text-slate-950">Customer Schema</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mt-16 grid gap-6 lg:grid-cols-3">
        <FeatureCard
          icon={<SunMedium className="h-5 w-5" aria-hidden="true" />}
          title="Solar Asset Selection"
          description="Auswahl von PV-Modulen auf Basis von Hersteller, Modell, Nennleistung und PTC-Wert."
        />
        <FeatureCard
          icon={<Wind className="h-5 w-5" aria-hidden="true" />}
          title="Wind Turbine Selection"
          description="Auswahl von Windturbinen mit Hersteller, Modell, Nennleistung, Rotordurchmesser und Power-Curve-Verfügbarkeit."
        />
        <FeatureCard
          icon={<BarChart3 className="h-5 w-5" aria-hidden="true" />}
          title="Forecast-Driven ML Training"
          description="Spätere Kombination mit Wetterdaten zur Entscheidung, wann und wo ML-Training durchgeführt werden soll."
        />
      </section>
    </div>
  );
}
