import re


CATALOG_SCHEMA = "renewable_catalog"
CUSTOMER_SCHEMA = "customer_assets"
CUSTOMERS_TABLE = "customers"

SOLAR_CATALOG_TABLE = "solar_module_catalog"
WIND_CATALOG_TABLE = "wind_turbine_catalog"

TECHNOLOGY_SOLAR = "solar"
TECHNOLOGY_WIND = "wind"
TECHNOLOGY_TYPES = {TECHNOLOGY_SOLAR, TECHNOLOGY_WIND}

ASSET_TABLE_NAME_RE = re.compile(r"^customer_[0-9a-f]{12}_assets$")
SQL_IDENTIFIER_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
