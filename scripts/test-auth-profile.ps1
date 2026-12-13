param([string]$NodePath = 'node', [ValidateSet('tests/auth-profile.local.test.ts','tests/materials.local.test.ts')][string]$TestFile = 'tests/auth-profile.local.test.ts')
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$names = @('EXQ_LOCAL_AUTH','EXQ_LOCAL_URL','EXQ_LOCAL_ANON_KEY','EXQ_LOCAL_SERVICE_KEY')
$previous = @{}
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
Push-Location $repoRoot
try {
    $savedPreference = $ErrorActionPreference
try {
    $ErrorActionPreference = 'Continue'
    $statusText = & '.\node_modules\.bin\supabase.cmd' status -o json 2>$null
    $statusExitCode = $LASTEXITCODE
} finally {
    $ErrorActionPreference = $savedPreference
}

if ($statusExitCode -ne 0) {
    throw 'Start the local Supabase stack before running this check.'
}
    $localStatus = ($statusText -join "`n") | ConvertFrom-Json
    if ($localStatus.API_URL -notin @('http://127.0.0.1:54321','http://localhost:54321')) {
        throw 'This runner only accepts the local ExplainQuest Supabase API.'
    }
    if (-not $localStatus.ANON_KEY -or -not $localStatus.SERVICE_ROLE_KEY) { throw 'Local Supabase credentials unavailable.' }
    $env:EXQ_LOCAL_AUTH = '1'
    $env:EXQ_LOCAL_URL = $localStatus.API_URL
    $env:EXQ_LOCAL_ANON_KEY = $localStatus.ANON_KEY
    $env:EXQ_LOCAL_SERVICE_KEY = $localStatus.SERVICE_ROLE_KEY
    Write-Host 'Testing local account or material operations. Only disposable test accounts are created.'
    & $NodePath node_modules/vitest/vitest.mjs run $TestFile --reporter=verbose
    if ($LASTEXITCODE -ne 0) { throw 'Local account/profile verification failed. Review the test output.' }
} finally {
    foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process') }
    Pop-Location
}
