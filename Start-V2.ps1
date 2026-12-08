# Serves Bolide Energy Pro v2 on http://localhost:5180 and opens it.
# ES modules do not load from file://, so a small local web server is needed.
# Press Ctrl+C in this window to stop.
$port = 5180
Set-Location -LiteralPath $PSScriptRoot
$python = Get-Command python -ErrorAction SilentlyContinue
if ($null -eq $python) { $python = Get-Command py -ErrorAction SilentlyContinue }
Start-Process "http://localhost:$port/"
if ($null -ne $python) { & $python.Source -m http.server $port --bind 127.0.0.1 }
else { Write-Host 'Install Python 3 to serve this folder (python.org or the Microsoft Store).' -ForegroundColor Red }
