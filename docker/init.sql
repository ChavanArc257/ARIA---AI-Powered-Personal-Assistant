-- Initial database setup
-- This runs once when the postgres container first starts

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";  -- for fuzzy text search

-- Ensure the database is configured with good defaults
ALTER DATABASE pai_db SET timezone TO 'UTC';
