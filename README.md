# Renewable Asset Configuration Platform

Produktionsnahe Full-Stack-Web-Applikation für Sustainable-AI- und Renewable-Energy-Use-Cases. Die App erfasst kundenspezifische Solar- und Windenergie-Assets aus PostgreSQL-Katalogdaten und schützt den Zugriff auf die Oberfläche über ein dezentrales Verifiable-Credential-Login.

## Ziel

Kunden konfigurieren Solar- und Wind-Assets aus bestehenden PostgreSQL-Katalogtabellen. Die Auswahl wird als Snapshot gespeichert, damit spätere Katalogänderungen die ursprüngliche Kundenauswahl nicht verfälschen. Später können diese Daten mit Wetterprognosen kombiniert werden, um erwartete erneuerbare Erzeugung und nachhaltige ML-Trainingszeitfenster abzuleiten.

Vor dem Zugriff auf `/` und `/configure` muss ein User eine VC-JWT, z. B. eine Gaia-X `gx:LabelCredential`, über `/login` verifizieren lassen.

## Architektur

- Frontend: React, TypeScript, Vite, Tailwind CSS, React Router, Fetch API mit `credentials: include`
- Backend: Python, FastAPI, SQLAlchemy Async, asyncpg, Pydantic, httpx, PyJWT
- Datenbank: PostgreSQL/RDS, bestehende DB `sustainable_ai_weather`
- Katalogdaten: read-only aus `renewable_catalog.solar_module_catalog` und `renewable_catalog.wind_turbine_catalog`
- Kundendaten und Audit: Schema `customer_assets`
- Auth: VC-JWT wird serverseitig an externe Compliance Verification API gesendet; bei Erfolg setzt das Backend ein signiertes HttpOnly-Session-Cookie

## Login Flow

1. User öffnet `/login`.
2. User fügt eine VC-JWT ein oder lädt eine `.jwt`/`.txt` Datei.
3. Frontend validiert grob das JWT-Format.
4. Frontend sendet `POST /api/auth/verify-credential` an das Backend.
5. Backend prüft das Format, extrahiert nur Anzeige-Metadaten und sendet den Raw JWT temporär an `COMPLIANCE_VERIFIER_URL`.
6. Backend setzt `Content-Type: application/vc+jwt` beim externen Verifier-Request.
7. Nur bei erfolgreicher externer Compliance-Prüfung wird eine eigene Session erzeugt.
8. Backend setzt ein signiertes HttpOnly-Cookie.
9. Frontend leitet nach `/` weiter.
10. `/` und `/configure` sind nur mit gültiger Session erreichbar.

Der Raw VC-JWT wird nicht in `localStorage`, nicht im Repository und nicht als Klartext in PostgreSQL gespeichert. Für Audit-Zwecke wird nur ein SHA-256-Hash plus Metadaten gespeichert.

## Projektstruktur

```text
backend/
  app/
    main.py
    config.py
    database.py
    models.py
    schemas.py
    security.py
    routers/
      auth.py
      solar.py
      wind.py
      customers.py
    services/
      credential_verification.py
      customer_assets.py
    sql/
      init_customer_assets.sql
  requirements.txt
  .env.example
frontend/
  src/
    api/
      auth.ts
      client.ts
      customers.ts
      solar.ts
      wind.ts
    components/
      Layout.tsx
      ProtectedRoute.tsx
      ...
    context/
      AuthContext.tsx
    pages/
      LoginPage.tsx
      HomePage.tsx
      ConfigurePage.tsx
    types/
      auth.ts
      api.ts
  package.json
  .env.example
docker-compose.yml
```

## PostgreSQL Voraussetzungen

Die Datenbank `sustainable_ai_weather` muss erreichbar sein und die bestehenden Katalogtabellen enthalten:

- `renewable_catalog.solar_module_catalog`
- `renewable_catalog.wind_turbine_catalog`

Beim Backend-Start wird `backend/app/sql/init_customer_assets.sql` ausgeführt. Die Migration erstellt, falls noch nicht vorhanden:

- `customer_assets.customers`
- `customer_assets.credential_login_audit`

Für neue Kunden erzeugt das Backend sicher eine kundenspezifische Asset-Tabelle nach dem Muster:

```text
customer_assets.customer_<short_uuid>_assets
```

Der Tabellenname wird ausschließlich aus einer serverseitig generierten UUID abgeleitet und validiert. Freie User-Eingaben werden nicht als SQL-Identifier verwendet.

## Compliance Verifier Voraussetzung

Das Backend benötigt einen externen Verifier-Endpunkt:

```text
POST /api/jwt/compliance-verification
Content-Type: application/vc+jwt
Body: raw VC-JWT string
```

Die URL wird ausschließlich über ENV gesetzt:

```env
COMPLIANCE_VERIFIER_URL=http://localhost:8080/api/jwt/compliance-verification
```

## Backend starten

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
```

`backend/.env` konfigurieren:

```env
DB_HOST=your-rds-endpoint.amazonaws.com
DB_PORT=5432
DB_NAME=sustainable_ai_weather
DB_USER=your_db_user
DB_PASSWORD=your_db_password
DB_SSLMODE=require
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
LOG_LEVEL=INFO

COMPLIANCE_VERIFIER_URL=http://localhost:8080/api/jwt/compliance-verification
AUTH_SESSION_SECRET=replace-with-a-long-random-secret
AUTH_SESSION_TTL_MINUTES=120
AUTH_COOKIE_SECURE=false
AUTH_COOKIE_SAMESITE=lax
VC_REQUIRED_CREDENTIAL_TYPE=gx:LabelCredential
VC_EXPECTED_ISSUER=
VC_EXPECTED_AUDIENCE=
```

Backend ausführen:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Health Check:

```bash
curl http://localhost:8000/api/health
```

## Frontend starten

```bash
cd frontend
npm install
copy .env.example .env
npm run dev
```

`frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:8000
```

Frontend ist unter `http://localhost:5173` erreichbar.

## Lokaler Testablauf

1. `backend/.env` erstellen.
2. `COMPLIANCE_VERIFIER_URL` auf den lokalen oder externen Verifier setzen.
3. Backend starten.
4. `frontend/.env` erstellen.
5. Frontend starten.
6. Browser öffnen: `http://localhost:5173/login`.
7. VC-JWT einfügen oder `.jwt`/`.txt` Datei laden.
8. `Verify Credential` klicken.
9. Bei Erfolg wird man auf `/` weitergeleitet.
10. Asset-Konfiguration unter `/configure` testen.

## API-Endpunkte

Auth:

- `GET /api/auth/status`
- `POST /api/auth/verify-credential`
- `POST /api/auth/logout`

Bestehende Asset-API:

- `GET /api/health`
- `GET /api/solar/manufacturers`
- `GET /api/solar/modules?manufacturer=<manufacturer>`
- `GET /api/wind/manufacturers`
- `GET /api/wind/turbines?manufacturer=<manufacturer>`
- `POST /api/customers/assets`

## Docker

Lokales Docker-Setup mit externer PostgreSQL/RDS-Datenbank:

```bash
copy backend/.env.example backend/.env
docker compose up --build
```

Das Compose-Setup startet:

- Backend auf `http://localhost:8000`
- Frontend auf `http://localhost:5173`

Die Datenbank wird bewusst nicht als lokaler Container erstellt, da die Anwendung für die bestehende AWS-RDS-PostgreSQL-Datenbank vorbereitet ist.

## Security Notes

- Keine echten Secrets oder JWTs committen.
- `AUTH_SESSION_SECRET` in Produktion durch ein langes zufälliges Secret ersetzen.
- `AUTH_COOKIE_SECURE=true` hinter HTTPS setzen.
- `AUTH_COOKIE_SAMESITE=none` nur mit HTTPS/Secure verwenden, falls Frontend und Backend cross-site laufen.
- `CORS_ORIGINS` auf echte Frontend-Domains einschränken.
- Raw VC-JWT wird nicht geloggt und nicht gespeichert.
- Audit speichert nur SHA-256-Hash, Issuer, Subject, Credential Type, Status und Verifier-HTTP-Status.
- Lokales Payload-Decoding dient nur der Anzeige und Policy-Prüfung nach erfolgreicher externer Verifikation.

## AWS Deployment Hinweise

- Frontend statisch über S3/CloudFront oder Container/Nginx ausliefern.
- Backend als Container auf ECS/Fargate, App Runner oder EKS betreiben.
- RDS-Security-Group nur für Backend-Laufzeitumgebung öffnen.
- Secrets über AWS Secrets Manager oder SSM Parameter Store bereitstellen.
- Compliance-Verifier-URL und Cookie-Flags environment-spezifisch setzen.

## Spätere Erweiterungen

Die aktuelle Implementierung speichert saubere Asset-Snapshots und Standortdaten. Darauf können später Views, Wetterdaten-Joins, Forecast-Berechnungen und ML-Trainingszeitfenster aufgebaut werden. Wetterberechnung und ML-Orchestrierung sind bewusst noch nicht implementiert.
