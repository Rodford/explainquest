# EXQ-29: Gamification test runner

$ErrorActionPreference = "Stop"

$schema = Get-Content "$PSScriptRoot\gamification_schema.sql" -Raw

$schema = $schema -replace '(?im)^\s*(BEGIN|COMMIT);\s*$', ''

$tests = Get-Content "$PSScriptRoot\gamification_tests.sql" -Raw

$setup = @'
BEGIN;

CREATE TABLE public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid()
);

CREATE TABLE public.topics (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid()
);
'@

Write-Host "Running ExplainQuest gamification tests..." -ForegroundColor Cyan

"$setup`n$schema`n$tests`nROLLBACK;" | docker exec -i supabase_db_ExplainQuest psql -X -U postgres -d postgres -v ON_ERROR_STOP=1

if ($LASTEXITCODE -ne 0) {
    throw "Gamification tests failed."
}

Write-Host "Gamification tests completed successfully." -ForegroundColor Green