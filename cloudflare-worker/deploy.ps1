# Run from PowerShell. The OpenRouter key is entered only into Wrangler's secure secret prompt.
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "Installing the Cloudflare Worker tools..."
npm install

Write-Host "Opening Cloudflare sign-in. Complete the browser authorization..."
npx wrangler login
if ($LASTEXITCODE -ne 0) { throw "Cloudflare login failed." }

Write-Host "Enter your OpenRouter API key at Wrangler's prompt. It will be stored as a Worker secret."
npx wrangler secret put OPENROUTER_API_KEY
if ($LASTEXITCODE -ne 0) { throw "Worker secret setup failed." }

Write-Host "Deploying the shared AI backend..."
npx wrangler deploy
if ($LASTEXITCODE -ne 0) { throw "Worker deployment failed." }

Write-Host ""
Write-Host "Deployment command completed. Copy the https://...workers.dev URL shown above and send only that URL back here."
