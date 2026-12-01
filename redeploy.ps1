# Quick redeploy script
Write-Host "🚀 Redeploying to Vercel with updated environment variables..." -ForegroundColor Cyan
vercel --prod --yes
Write-Host ""
Write-Host "✅ Deployment complete!" -ForegroundColor Green
Write-Host "🌐 Visit: https://printkyuwing.vercel.app" -ForegroundColor Cyan
