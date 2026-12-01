# Vercel Deployment Guide

## Prerequisites
Your PrintQueue app is now configured for Vercel deployment with the Nitro Vercel preset.

## Environment Variables Required

Before deploying, you need to set these environment variables in Vercel:

### Required Supabase Variables
```
SUPABASE_PROJECT_ID=your-project-id
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=your-publishable-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

### Required App Secrets
```
ADMIN_PASSWORD=your-secure-admin-password
SESSION_SECRET=your-32-char-random-string
LOVABLE_CRON_SECRET=your-32-char-random-string
```

### Optional Vite Variables (for client-side)
```
VITE_SUPABASE_PROJECT_ID=your-project-id
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-publishable-key
```

## Deployment Steps

### Method 1: Via Vercel CLI (Recommended)

1. **Login to Vercel**
   ```bash
   vercel login
   ```

2. **Deploy to Production**
   ```bash
   vercel --prod
   ```

   The CLI will guide you through:
   - Linking to existing project or creating new one
   - Confirming build settings
   - Deploying

3. **Set Environment Variables**
   After deployment, go to:
   - Vercel Dashboard → Your Project → Settings → Environment Variables
   - Add all required variables listed above
   - Redeploy: `vercel --prod`

### Method 2: Via Vercel Dashboard

1. **Connect Repository**
   - Go to https://vercel.com/new
   - Import your GitHub repository: `spaysidokito/printkyuwing`

2. **Configure Build Settings**
   - Framework Preset: Other
   - Build Command: `npm run build`
   - Output Directory: (leave default)
   - Install Command: `npm install`

3. **Add Environment Variables**
   - In the deployment configuration, add all variables listed above

4. **Deploy**
   - Click "Deploy"
   - Wait for build to complete

## Post-Deployment

### 1. Verify Database Connection
Make sure your Supabase database has:
- All migrations applied (see QUICK_SETUP.sql)
- Storage bucket `printqueue-files` created
- Proper RLS policies configured

### 2. Test the Deployment
- Visit your Vercel URL
- Try uploading a file
- Access admin panel: `/admin`
- Verify status page works: `/status/[token]`

### 3. Configure Custom Domain (Optional)
- Vercel Dashboard → Your Project → Settings → Domains
- Add your custom domain
- Update DNS records as instructed

## Troubleshooting

### Build Fails
- Check that all dependencies are in package.json
- Verify Node.js version compatibility
- Check Vercel build logs for specific errors

### Runtime Errors
- Verify all environment variables are set correctly
- Check that Supabase credentials are valid
- Ensure database migrations are applied

### "Module not found" Errors
- Clear Vercel build cache and redeploy
- Check import paths are correct
- Verify all dependencies are installed

### Storage/Upload Issues
- Verify SUPABASE_SERVICE_ROLE_KEY is set
- Check storage bucket exists and has correct policies
- Verify bucket name is `printqueue-files`

## Files Changed for Vercel

- `nitro.config.ts` - Configures Nitro to use Vercel preset
- `vercel.json` - Vercel deployment configuration
- This guide - Deployment instructions

## Important Notes

- **Secrets**: Never commit `.env` or `.env.local` files
- **Database**: Must be accessible from Vercel's servers
- **Cold Starts**: First request may be slow (Vercel serverless)
- **Regions**: Deploy to region closest to your Supabase instance for best performance

## Monitoring

After deployment, monitor:
- Vercel Analytics (free tier available)
- Supabase Dashboard for database usage
- Error logs in Vercel Dashboard

## Need Help?

- Vercel Docs: https://vercel.com/docs
- Nitro Docs: https://nitro.unjs.io/
- TanStack Start Docs: https://tanstack.com/start
