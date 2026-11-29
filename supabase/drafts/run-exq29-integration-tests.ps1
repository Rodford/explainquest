# EXQ-29: Gamification integration test runner
param(
    [string]$ContainerName = "supabase_db_ExplainQuest"
)

$ErrorActionPreference = "Stop"

$files = @(
    "$PSScriptRoot\exq94_01_quest_contract.sql",
    "$PSScriptRoot\exq29_gamification_extension.sql",
    "$PSScriptRoot\exq94_02_topic_deletion.sql",
    "$PSScriptRoot\exq29_integration_tests.sql"
)

foreach ($file in $files) {
    if (!(Test-Path $file)) {
        throw "Missing file: $file"
    }

    if ([string]::IsNullOrWhiteSpace((Get-Content $file -Raw))) {
        throw "Empty file: $file"
    }
}

$sql = ($files | ForEach-Object {
    (Get-Content $_ -Raw) -replace '(?im)^[ \t]*(BEGIN|COMMIT);[ \t]*\r?$', ''
}) -join "`n"

Write-Host "Running gamification integration tests..." -ForegroundColor Cyan

"BEGIN;`n$sql`nROLLBACK;" | docker exec -i $ContainerName psql -X -U postgres -d postgres -v ON_ERROR_STOP=1

if ($LASTEXITCODE -ne 0) {
    throw "Gamification integration tests failed."
}

Write-Host "Gamification integration tests passed." -ForegroundColor Green
