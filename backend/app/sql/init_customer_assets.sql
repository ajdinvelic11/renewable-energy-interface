CREATE SCHEMA IF NOT EXISTS customer_assets;

CREATE TABLE IF NOT EXISTS customer_assets.customers (
    customer_id UUID PRIMARY KEY,
    customer_name TEXT NOT NULL,
    contact_email TEXT,
    company_name TEXT,
    project_name TEXT NOT NULL,
    asset_table_name TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT customers_asset_table_name_format CHECK (asset_table_name ~ '^customer_[0-9a-f]{12}_assets$')
);

CREATE UNIQUE INDEX IF NOT EXISTS customers_contact_project_uq
    ON customer_assets.customers ((COALESCE(contact_email, '')), project_name);

CREATE INDEX IF NOT EXISTS customers_project_name_idx
    ON customer_assets.customers (project_name);

CREATE TABLE IF NOT EXISTS customer_assets.credential_login_audit (
    audit_id BIGSERIAL PRIMARY KEY,
    credential_hash TEXT NOT NULL,
    issuer TEXT,
    subject TEXT,
    credential_type TEXT,
    verification_status TEXT NOT NULL CHECK (verification_status IN ('success', 'failed')),
    verifier_http_status INTEGER,
    error_message TEXT,
    verified_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS credential_login_audit_hash_idx
    ON customer_assets.credential_login_audit (credential_hash);

CREATE INDEX IF NOT EXISTS credential_login_audit_status_idx
    ON customer_assets.credential_login_audit (verification_status);
