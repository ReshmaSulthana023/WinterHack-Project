-- NEXUS v2.0 Unified Geospatial Schema for Amazon RDS PostgreSQL + PostGIS
-- Implements PRD Section 5.2 and 8.3

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS infrastructure_nodes (
    node_id                 TEXT PRIMARY KEY,
    name                    TEXT NOT NULL,
    category                TEXT NOT NULL CHECK (category IN ('electricity', 'healthcare', 'telecom', 'water', 'transport')),
    geom                    GEOMETRY(Point, 4326),
    latitude                DOUBLE PRECISION CHECK (latitude BETWEEN -90 AND 90),
    longitude               DOUBLE PRECISION CHECK (longitude BETWEEN -180 AND 180),
    source_id               TEXT NOT NULL,
    source_name             TEXT NOT NULL,
    collected_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    source_updated_at       TIMESTAMPTZ,
    data_classification     TEXT NOT NULL CHECK (data_classification IN ('real_source_fact', 'verified_relationship', 'modeled_assumption', 'synthetic_value')),
    confidence              DOUBLE PRECISION NOT NULL CHECK (confidence BETWEEN 0 AND 1),
    criticality             DOUBLE PRECISION CHECK (criticality BETWEEN 0 AND 100),
    baseline_status         TEXT NOT NULL DEFAULT 'operational',
    backup_availability     TEXT NOT NULL DEFAULT 'unknown',
    backup_duration_hours   DOUBLE PRECISION,
    capacity                TEXT,
    service_reach           INTEGER,
    recovery_time_assumption TEXT,
    licence                 TEXT,
    notes                   TEXT,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (source_name, source_id)
);

CREATE INDEX IF NOT EXISTS idx_infra_nodes_geom ON infrastructure_nodes USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_infra_nodes_cat ON infrastructure_nodes (category);

CREATE TABLE IF NOT EXISTS dependency_edges (
    edge_id                 TEXT PRIMARY KEY,
    source_node_id          TEXT NOT NULL REFERENCES infrastructure_nodes(node_id) ON DELETE CASCADE,
    target_node_id          TEXT NOT NULL REFERENCES infrastructure_nodes(node_id) ON DELETE CASCADE,
    dependency_type         TEXT NOT NULL,
    relationship_status     TEXT NOT NULL CHECK (relationship_status IN ('verified', 'modeled', 'synthetic')),
    evidence_source         TEXT NOT NULL,
    confidence              DOUBLE PRECISION NOT NULL CHECK (confidence BETWEEN 0 AND 1),
    weight                  DOUBLE PRECISION NOT NULL DEFAULT 0.85 CHECK (weight BETWEEN 0.1 AND 1.0),
    rule_description        TEXT,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (source_node_id <> target_node_id)
);

CREATE INDEX IF NOT EXISTS idx_edges_src ON dependency_edges (source_node_id);
CREATE INDEX IF NOT EXISTS idx_edges_tgt ON dependency_edges (target_node_id);

CREATE TABLE IF NOT EXISTS population_areas (
    area_id                 TEXT PRIMARY KEY,
    name                    TEXT NOT NULL,
    geom                    GEOMETRY(Polygon, 4326),
    population_value        INTEGER NOT NULL CHECK (population_value >= 0),
    reference_year          INTEGER NOT NULL,
    geographic_level        TEXT NOT NULL,
    source_name             TEXT NOT NULL,
    data_classification     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ingestion_runs (
    run_id                  TEXT PRIMARY KEY,
    connector_id            TEXT NOT NULL,
    started_at              TIMESTAMPTZ NOT NULL,
    completed_at            TIMESTAMPTZ,
    status                  TEXT NOT NULL CHECK (status IN ('running', 'success', 'partial', 'failed')),
    records_received        INTEGER NOT NULL DEFAULT 0,
    records_accepted        INTEGER NOT NULL DEFAULT 0,
    records_rejected        INTEGER NOT NULL DEFAULT 0,
    error_summary           TEXT,
    raw_artifact_path       TEXT,
    notes                   TEXT
);

CREATE TABLE IF NOT EXISTS quarantined_records (
    quarantine_id           TEXT PRIMARY KEY,
    run_id                  TEXT NOT NULL REFERENCES ingestion_runs(run_id) ON DELETE CASCADE,
    connector_id            TEXT NOT NULL,
    raw_identifier          TEXT,
    rejection_reasons       JSONB NOT NULL,
    raw_payload             JSONB NOT NULL,
    quarantined_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
