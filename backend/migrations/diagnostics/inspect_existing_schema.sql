-- ==============================================================================
-- inspect_existing_schema.sql
-- COMPREHENSIVE READ-ONLY DIAGNOSTIC SCRIPT FOR SUPABASE POSTGRESQL
--
-- PURPOSE:
-- Safely inspects tables, columns, data types, primary keys, foreign keys,
-- constraints, indexes, sequences, and RLS policies in the public schema.
--
-- GUARANTEES:
-- 100% READ-ONLY. Contains only SELECT statements from PostgreSQL system catalogs.
-- Never alters, creates, updates, drops, or deletes any schema or row data.
--
-- INSTRUCTIONS FOR USER:
-- 1. Open Supabase Dashboard -> SQL Editor -> New query.
-- 2. Paste and run this script to inspect your live database state.
-- 3. Review the outputs to verify primary key types (UUID vs INT4) before
--    running the 006 migration.
-- ==============================================================================

-- ── 1. List all public tables and their row estimates ─────────────────────────
SELECT 
    schemaname,
    relname AS table_name,
    n_live_tup AS estimated_row_count
FROM pg_stat_user_tables
WHERE schemaname = 'public'
ORDER BY relname;


-- ── 2. Column definitions with data types, nullability, and defaults ─────────
SELECT 
    table_name,
    ordinal_position,
    column_name,
    data_type,
    udt_name,
    is_nullable,
    column_default
FROM information_schema.columns
WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;


-- ── 3. Primary Key constraints and underlying columns ─────────────────────────
SELECT
    tc.table_name,
    tc.constraint_name,
    kcu.column_name,
    c.data_type,
    c.udt_name
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu
  ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.columns c
  ON kcu.table_name = c.table_name AND kcu.column_name = c.column_name
WHERE tc.table_schema = 'public'
  AND tc.constraint_type = 'PRIMARY KEY'
ORDER BY tc.table_name, kcu.ordinal_position;


-- ── 4. Foreign Key relationships and delete/update action rules ───────────────
SELECT
    kcu.table_name AS foreign_table,
    kcu.column_name AS foreign_column,
    c_fk.data_type AS foreign_column_type,
    ccu.table_name AS primary_table,
    ccu.column_name AS primary_column,
    c_pk.data_type AS primary_column_type,
    rc.delete_rule,
    rc.update_rule,
    tc.constraint_name
FROM information_schema.table_constraints tc
JOIN information_schema.key_column_usage kcu
  ON tc.constraint_name = kcu.constraint_name
JOIN information_schema.referential_constraints rc
  ON tc.constraint_name = rc.constraint_name
JOIN information_schema.constraint_column_usage ccu
  ON ccu.constraint_name = tc.constraint_name
JOIN information_schema.columns c_fk
  ON kcu.table_name = c_fk.table_name AND kcu.column_name = c_fk.column_name
JOIN information_schema.columns c_pk
  ON ccu.table_name = c_pk.table_name AND ccu.column_name = c_pk.column_name
WHERE tc.table_schema = 'public'
ORDER BY kcu.table_name, kcu.column_name;


-- ── 5. Check constraints across all tables ────────────────────────────────────
SELECT
    tc.table_name,
    tc.constraint_name,
    cc.check_clause
FROM information_schema.table_constraints tc
JOIN information_schema.check_constraints cc
  ON tc.constraint_name = cc.constraint_name
WHERE tc.table_schema = 'public'
  AND tc.constraint_type = 'CHECK'
  AND cc.check_clause NOT LIKE '%IS NOT NULL%'
ORDER BY tc.table_name, tc.constraint_name;


-- ── 6. Indexes and index definitions ──────────────────────────────────────────
SELECT
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;


-- ── 7. Row Level Security (RLS) and Active Policies ───────────────────────────
SELECT 
    schemaname,
    tablename,
    rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;

SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd,
    qual,
    with_check
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;


-- ── 8. Specific verification for Milestone 2 & 3 target tables ─────────────────
-- Checks whether personas, audience_feedback, experiment_responses, or experiments exist
SELECT 
    table_name,
    column_name,
    data_type,
    udt_name
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('personas', 'audience_feedback', 'experiment_responses', 'experiments', 'experiment_scenes')
ORDER BY table_name, ordinal_position;

