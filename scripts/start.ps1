[CmdletBinding()]
param(
    [ValidateRange(1, 65535)]
    [int] $Port = 8765,
    [switch] $SkipBuild
)

$ErrorActionPreference = 'Stop'

function Invoke-LinoCommand([string] $Program, [string[]] $Arguments) {
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program exited with code $LASTEXITCODE."
    }
}

function Test-LinoStamp([string] $Path, [string] $Expected) {
    return (Test-Path -LiteralPath $Path -PathType Leaf) -and
        ((Get-Content -LiteralPath $Path -Raw).Trim() -eq $Expected)
}

Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try {
    if ($SkipBuild -and -not (Test-Path -LiteralPath 'dist/index.html' -PathType Leaf)) {
        throw 'No built frontend found. Run scripts/start.ps1 without -SkipBuild first.'
    }
    $python = Join-Path $PWD.Path '.venv/Scripts/python.exe'
    $uv = Get-Command -Name 'uv.exe' -CommandType Application -ErrorAction SilentlyContinue
    if (-not (Test-Path -LiteralPath '.venv')) {
        if ($uv) {
            Invoke-LinoCommand $uv.Source @('venv', '--python', '3.12', '.venv')
        } elseif (Get-Command -Name 'py.exe' -CommandType Application -ErrorAction SilentlyContinue) {
            Invoke-LinoCommand 'py.exe' @('-3.12', '-m', 'venv', '.venv')
        } else {
            throw 'Install uv or Python 3.12 with the Windows Python launcher.'
        }
    }
    if (-not (Test-Path -LiteralPath $python -PathType Leaf)) {
        throw 'The existing .venv is missing Scripts/python.exe. Check the virtual environment.'
    }

    $requirements = (Get-FileHash -LiteralPath 'requirements.txt' -Algorithm SHA256).Hash
    $pythonStamp = '.venv/.lino-requirements'
    if (-not (Test-LinoStamp $pythonStamp $requirements) -or
        -not (Test-Path -LiteralPath '.venv/Scripts/uvicorn.exe' -PathType Leaf)) {
        if ($uv) {
            Invoke-LinoCommand $uv.Source @('pip', 'install', '--python', $python, '-r', 'requirements.txt')
        } else {
            if (-not (Test-Path -LiteralPath '.venv/Lib/site-packages/pip')) {
                Invoke-LinoCommand $python @('-m', 'ensurepip')
            }
            Invoke-LinoCommand $python @('-m', 'pip', 'install', '-r', 'requirements.txt')
        }
        Set-Content -LiteralPath $pythonStamp -Value $requirements -Encoding ascii
    }

    if (-not $SkipBuild) {
        if (-not (Get-Command -Name 'npm.cmd' -CommandType Application -ErrorAction SilentlyContinue)) {
            throw 'Install Node.js 22.12+ with npm, or use -SkipBuild with an existing dist folder.'
        }
        $npmStamp = 'node_modules/.lino-packages'
        $packages = (Get-FileHash -LiteralPath 'package.json', 'package-lock.json' -Algorithm SHA256).Hash -join '-'
        if (-not (Test-LinoStamp $npmStamp $packages) -or
            -not (Test-Path -LiteralPath 'node_modules/.bin/vite.cmd' -PathType Leaf) -or
            -not (Test-Path -LiteralPath 'node_modules/.bin/tsc.cmd' -PathType Leaf)) {
            Invoke-LinoCommand 'npm.cmd' @('ci')
            Set-Content -LiteralPath $npmStamp -Value $packages -Encoding ascii
        }
        Invoke-LinoCommand $python @('scripts/package_source.py', '--source')
        Invoke-LinoCommand 'npm.cmd' @('run', 'build')
    }

    Write-Host "Lino CAD: http://127.0.0.1:$Port/  (Ctrl+C to stop)"
    Invoke-LinoCommand $python @('-m', 'uvicorn', 'backend.main:app', '--host', '127.0.0.1', '--port', "$Port")
} finally {
    Pop-Location
}
