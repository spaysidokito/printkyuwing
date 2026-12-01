# Automated Vercel Environment Variables Setup
Write-Host "Automating Vercel Environment Variables Setup..." -ForegroundColor Cyan
Write-Host ""

# Load environment variables from .env.local
$envFile = Get-Content .env.local -Raw
$envVars = @{}

$envFile -split "`n" | ForEach-Object {
    $line = $_.Trim()
    if ($line -match '^([^=]+)=(.+)$') {
        $key = $matches[1].Trim()
        $value = $matches[2].Trim().Trim('"')
        $envVars[$key] = $value
    }
}

# Variables to set in Vercel (in order)
$vercelVars = @(
    "SUPABASE_PROJECT_ID",
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "ADMIN_PASSWORD",
    "SESSION_SECRET",
    "LOVABLE_CRON_SECRET",
    "VITE_SUPABASE_PROJECT_ID",
    "VITE_SUPABASE_URL",
    "VITE_SUPABASE_PUBLISHABLE_KEY"
)

Write-Host "Environment variables to add:" -ForegroundColor Green
$vercelVars | ForEach-Object { Write-Host "  - $_" -ForegroundColor Gray }
Write-Host ""

$success = 0
$skipped = 0
$failed = 0

foreach ($varName in $vercelVars) {
    if ($envVars.ContainsKey($varName)) {
        $value = $envVars[$varName]
        
        Write-Host "Adding $varName..." -NoNewline
        
        # Use echo to pipe the value to vercel env add
        $addCommand = "echo `"$value`" | vercel env add $varName production 2>&1"
        $result = Invoke-Expression $addCommand
        
        if ($LASTEXITCODE -eq 0 -or $result -match "already exists") {
            Write-Host " OK" -ForegroundColor Green
            $success++
        } else {
            Write-Host " FAIL" -ForegroundColor Red
            Write-Host "  Error: $result" -ForegroundColor Red
            $failed++
        }
        
        Start-Sleep -Milliseconds 500
    } else {
        Write-Host "Warning: $varName not found in .env.local - skipped" -ForegroundColor Yellow
        $skipped++
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Successfully added: $success variables" -ForegroundColor Green
if ($skipped -gt 0) {
    Write-Host "Skipped: $skipped variables" -ForegroundColor Yellow
}
if ($failed -gt 0) {
    Write-Host "Failed: $failed variables" -ForegroundColor Red
}
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

if ($failed -eq 0) {
    Write-Host "Redeploying to Vercel with new environment variables..." -ForegroundColor Cyan
    Write-Host ""
    
    vercel --prod --yes
    
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "All done! Your app is fully configured!" -ForegroundColor Green
    Write-Host "Visit: https://printkyuwing.vercel.app" -ForegroundColor Cyan
    Write-Host "Admin: https://printkyuwing.vercel.app/admin" -ForegroundColor Cyan
    Write-Host "   Password: printqueue-admin" -ForegroundColor Gray
    Write-Host "========================================" -ForegroundColor Cyan
} else {
    Write-Host "Some variables failed to add." -ForegroundColor Yellow
    Write-Host "You can manually add them in Vercel dashboard." -ForegroundColor Yellow
}
