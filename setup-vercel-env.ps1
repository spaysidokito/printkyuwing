# Setup Vercel Environment Variables
# Run this script to configure all required environment variables

Write-Host "🔧 Setting up Vercel Environment Variables..." -ForegroundColor Cyan
Write-Host ""

# Load environment variables from .env.local
$envFile = Get-Content .env.local
$envVars = @{}

foreach ($line in $envFile) {
    if ($line -match '^([^=]+)=(.+)$') {
        $key = $matches[1].Trim()
        $value = $matches[2].Trim().Trim('"')
        $envVars[$key] = $value
    }
}

Write-Host "📋 Found these environment variables:" -ForegroundColor Green
$envVars.Keys | ForEach-Object { Write-Host "  - $_" }
Write-Host ""

# Variables to set in Vercel
$vercelVars = @(
    "SUPABASE_PROJECT_ID",
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "VITE_SUPABASE_PROJECT_ID",
    "VITE_SUPABASE_URL",
    "VITE_SUPABASE_PUBLISHABLE_KEY",
    "ADMIN_PASSWORD",
    "SESSION_SECRET",
    "LOVABLE_CRON_SECRET"
)

Write-Host "🚀 Adding environment variables to Vercel..." -ForegroundColor Cyan
Write-Host ""

$success = 0
$failed = 0

foreach ($varName in $vercelVars) {
    if ($envVars.ContainsKey($varName)) {
        $value = $envVars[$varName]
        
        Write-Host "Adding $varName..." -NoNewline
        
        # Add environment variable to Vercel for all environments
        $result = vercel env add $varName production --force 2>&1
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host " ✓" -ForegroundColor Green
            $success++
        } else {
            Write-Host " ✗" -ForegroundColor Red
            $failed++
        }
    } else {
        Write-Host "⚠️  $varName not found in .env.local" -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "✅ Successfully added: $success variables" -ForegroundColor Green
if ($failed -gt 0) {
    Write-Host "❌ Failed: $failed variables" -ForegroundColor Red
}

Write-Host ""
Write-Host "🔄 Redeploying to apply environment variables..." -ForegroundColor Cyan
Write-Host ""

# Redeploy
vercel --prod --yes

Write-Host ""
Write-Host "✨ Done! Your app should now be fully configured." -ForegroundColor Green
Write-Host "🌐 Visit: https://printkyuwing.vercel.app" -ForegroundColor Cyan
