-- ==============================================================================
-- inspect_rls_policies.sql
-- COMPREHENSIVE READ-ONLY RLS & POLICY SECURITY DIAGNOSTIC SCRIPT
--
-- PURPOSE:
-- Safely audits Row Level Security (RLS) activation, policy definitions,
-- permitted roles, operations, USING clauses, and WITH CHECK clauses
-- across all public tables in Supabase PostgreSQL.
--
-- GUARANTEES:
-- 100% READ-ONLY. Contains only SELECT queries from PostgreSQL catalogs
-- (pg_tables, pg_policies). Never alters, creates, drops, or modifies anything.
--
-- INSTRUCTIONS FOR USER:
-- 1. Open Supabase Dashboard -> SQL Editor -> New query.
-- 2. Paste and run this script.
-- 3. Review the outputs to verify that all tables have RLS enabled and that
--    policies match your security expectations.
-- ==============================================================================

-- ── 1. RLS Enabled Status Across All Public Tables ─────────────────────────────
SELECT 
    schemaname,
    tablename,
    rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;


-- ── 2. Full Active Policy Definitions ──────────────────────────────────────────
-- Shows policy name, target table, operation (SELECT/INSERT/UPDATE/DELETE/ALL),
-- target roles (authenticated, anon), USING filter, and WITH CHECK expression.
SELECT 
    schemaname,
    tablename,
    policyname,
    permissive,
    roles,
    cmd AS operation,
    qual AS using_expression,
    with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, cmd, policyname;


-- ── 3. Security Audit: Check for Unsafe "OR user_id IS NULL" Clauses ──────────
-- Any policy returned here may inadvertently expose unassigned or legacy data.
-- Expected result: 0 rows (empty).
SELECT 
    tablename,
    policyname,
    cmd AS operation,
    roles,
    qual AS using_expression,
    with_check AS with_check_expression
FROM pg_policies
WHERE schemaname = 'public'
  AND (
      qual ILIKE '%user_id IS NULL%'
      OR with_check ILIKE '%user_id IS NULL%'
  )
ORDER BY tablename, policyname;


-- ── 4. Security Audit: Check for Unintended Public (anon) Write/Delete Privileges
-- Verifies that 'anon' or public role CANNOT update or delete any table.
-- Expected result: 0 rows (empty).
SELECT 
    tablename,
    policyname,
    cmd AS operation,
    roles
FROM pg_policies
WHERE schemaname = 'public'
  AND (roles::text[] && ARRAY['anon', 'public']::text[] OR 'public' = ANY(roles::text[]))
  AND cmd IN ('UPDATE', 'DELETE')
ORDER BY tablename, policyname;


-- ── 5. Privacy Audit: Check Anonymous Read Permissions on Sensitive Tables ────
-- Verifies that anon cannot read experiment_responses or audience_feedback.
-- Expected result: 0 rows (empty).
SELECT 
    tablename,
    policyname,
    cmd AS operation,
    roles
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('experiment_responses', 'audience_feedback')
  AND (roles::text[] && ARRAY['anon', 'public']::text[] OR 'public' = ANY(roles::text[]))
  AND cmd IN ('SELECT', 'ALL')
ORDER BY tablename, policyname;
