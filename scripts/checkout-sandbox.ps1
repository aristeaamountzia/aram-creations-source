# First run prompts privately; later runs use the Windows CurrentUser DPAPI blob.
[CmdletBinding()]
param([switch]$SelfTest)
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
$base = Join-Path $env:TEMP 'aram-firestore-qa'
$jar = Join-Path $base 'firestore.jar'
$java = Join-Path $base 'jdk-21.0.13.1+2-jre\bin\java.exe'
$store = Join-Path $env:LOCALAPPDATA 'ARAM\SandboxQA\acct_1UVBu2HhvB5Qrswi.dpapi'

function New-ChildInfo($exe, $arguments) {
    $info = New-Object System.Diagnostics.ProcessStartInfo
    $info.FileName = $exe
    $info.Arguments = $arguments
    $info.WorkingDirectory = $repo
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    $info.EnvironmentVariables.Clear()
    foreach ($name in @('SystemRoot','TEMP','TMP','LOCALAPPDATA','USERPROFILE','APPDATA')) {
        $info.EnvironmentVariables[$name] = [Environment]::GetEnvironmentVariable($name)
    }
    $info.EnvironmentVariables['GCLOUD_PROJECT'] = 'demo-aram-qa'
    $info.EnvironmentVariables['FIRESTORE_EMULATOR_HOST'] = '127.0.0.1:18381'
    return $info
}

function Assert-Emulator {
    if ($emu.HasExited) { throw 'Owned emulator stopped' }
    $listeners = @(Get-NetTCPConnection -State Listen -OwningProcess $emu.Id -ErrorAction SilentlyContinue)
    if ($listeners | Where-Object { $_.LocalAddress -notin @('127.0.0.1','::1','::ffff:127.0.0.1') }) { throw 'Non-loopback emulator listener' }
    return [bool]($listeners | Where-Object LocalPort -eq 18381)
}

function Invoke-Preflight($secret) {
    $arguments = '--import tsx scripts/checkout-sandbox-preflight.ts'
    if ($SelfTest) { $arguments += ' --self-test' }
    $info = New-ChildInfo $node $arguments
    $info.RedirectStandardInput = $true
    $child = [Diagnostics.Process]::Start($info)
    try {
        $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
        try {
            for ($i = 0; $i -lt $secret.Length; $i++) {
                $child.StandardInput.Write([char][Runtime.InteropServices.Marshal]::ReadInt16($ptr, 2*$i))
            }
        } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
        $child.StandardInput.Close()
        if (!$child.WaitForExit(90000) -or $child.ExitCode -ne 0) { throw 'Credential or isolation check failed' }
    } finally {
        if (!$child.HasExited) { $child.Kill(); $child.WaitForExit() }
        $child.Dispose()
    }
}

if (!(Test-Path -LiteralPath $java) -or (Get-FileHash -LiteralPath $jar).Hash -ne '9D43599ED6151199E8D604DC87FAC51218E49E5F3A48519B1AE560BBE5E3382D') { throw 'Missing or unexpected local emulator runtime' }
$runDir = New-Item -ItemType Directory -Path (Join-Path $env:TEMP ('aram-smoke-' + [guid]::NewGuid()))
$info = New-ChildInfo $java ('-jar "' + $jar + '" --host 127.0.0.1 --port 18381 --project_id demo-aram-qa --single_project_mode true --single_project_mode_error true')
$info.WorkingDirectory = $runDir.FullName
$emu = [Diagnostics.Process]::Start($info)
try {
    for ($i=0; $i -lt 30 -and !(Assert-Emulator); $i++) { Start-Sleep -Milliseconds 500 }
    if (!(Assert-Emulator)) { throw 'No owned Firestore listener' }
    if ($SelfTest) { $store = Join-Path $runDir.FullName 'fixture.dpapi' }
    $isNew = !(Test-Path -LiteralPath $store)
    if ($isNew) {
        if ($SelfTest) { $secret = ConvertTo-SecureString 'rk_test_SyntheticOnly' -AsPlainText -Force }
        else { $secret = Read-Host 'Restricted test key for aram.creations sandbox (input hidden)' -AsSecureString }
        try {
            Invoke-Preflight $secret
            $cipher = ConvertFrom-SecureString $secret
            [void][IO.Directory]::CreateDirectory((Split-Path $store))
            $file = [IO.File]::Open($store, 'CreateNew', 'Write', 'None')
            try {
                $bytes = [Text.Encoding]::ASCII.GetBytes($cipher)
                $file.Write($bytes, 0, $bytes.Length)
            } finally { $file.Dispose() }
        } finally { $secret.Dispose() }
    }
    $secret = ConvertTo-SecureString ([IO.File]::ReadAllText($store))
    try { Invoke-Preflight $secret } finally { $secret.Dispose() }

    if (!(Assert-Emulator)) { throw 'Emulator changed before smoke test' }
    # This separate process has no sandbox credential or mail provider key.
    # Its real orders handler uses the existing Stripe fixture and notification counter.
    $info = New-ChildInfo $node '--import tsx server/stripe-checkout-integration.test.ts'
    $info.RedirectStandardOutput = $true
    $smoke = [Diagnostics.Process]::Start($info)
    $summary = $smoke.StandardOutput.ReadToEndAsync()
    try {
        if (!$smoke.WaitForExit(180000) -or $smoke.ExitCode -ne 0) { throw 'Checkout smoke failed' }
        $result = $summary.GetAwaiter().GetResult().Trim().Split([char]10)[-1] | ConvertFrom-Json
        if ($result.result -ne 'PASS' -or !$result.paidId -or !$result.cancelledId) { throw 'Missing checkout smoke evidence' }
        Write-Host 'PASS emulator checkout: cancelled and paid orders, idempotent retries, one local notification'
    } finally {
        if (!$smoke.HasExited) { $smoke.Kill(); $smoke.WaitForExit() }
        $smoke.Dispose()
    }
} finally {
    if (!$emu.HasExited) { $emu.Kill(); $emu.WaitForExit() }
    $emu.Dispose()
    if ($SelfTest -and $store -eq (Join-Path $runDir.FullName 'fixture.dpapi') -and (Test-Path -LiteralPath $store)) { Remove-Item -LiteralPath $store }
}
