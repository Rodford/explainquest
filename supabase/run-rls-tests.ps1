# EXQ-28: Automated RLS security test runner
# Requires a running local Supabase database
# with the core migrations applied.

param(
    [string]$ContainerName = "supabase_db_ExplainQuest"
)

$ErrorActionPreference = "Stop"

$tests = Get-Content "$PSScriptRoot\test-rls-exq28.sql" -Raw

Write-Host "Running ExplainQuest RLS security tests..." -ForegroundColor Cyan

$tests | docker exec -i $ContainerName psql -X -U postgres -d postgres -v ON_ERROR_STOP=1

if ($LASTEXITCODE -ne 0) {
    throw "RLS security tests failed."
}

Write-Host "All RLS security tests completed successfully." -ForegroundColor Green