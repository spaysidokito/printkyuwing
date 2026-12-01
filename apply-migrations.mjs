#!/usr/bin/env node
import { readFile } from 'fs/promises';
import postgres from 'postgres';

// Parse Supabase URL to get connection details
// Get these from your .env.local file
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://your-project.supabase.co';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'your-service-role-key';
const PROJECT_ID = process.env.SUPABASE_PROJECT_ID || 'your-project-id';

// Construct Postgres connection string
// Supabase format: postgres://postgres:[YOUR-PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres
const connectionString = `postgres://postgres.${PROJECT_ID}:${SERVICE_ROLE_KEY}@aws-0-us-west-1.pooler.supabase.com:6543/postgres`;

async function applyMigrations() {
  console.log('🔄 Connecting to Supabase database...\n');
  
  let sql;
  
  try {
    // Connect to database
    sql = postgres(connectionString, {
      max: 1,
      ssl: 'require'
    });

    console.log('✅ Connected to database\n');

    // Read migration files
    console.log('📖 Reading migration files...');
    const migration0 = await readFile('drizzle/migrations/0000_printqueue_core_tables.sql', 'utf-8');
    const migration1 = await readFile('drizzle/migrations/0001_printqueue_upload_access.sql', 'utf-8');

    // Apply first migration
    console.log('\n📝 Applying migration 0000_printqueue_core_tables.sql...');
    await sql.unsafe(migration0);
    console.log('✅ Migration 0000 applied successfully');

    // Apply second migration
    console.log('\n📝 Applying migration 0001_printqueue_upload_access.sql...');
    await sql.unsafe(migration1);
    console.log('✅ Migration 0001 applied successfully');

    console.log('\n🎉 All migrations applied successfully!');
    console.log('\n📊 Checking created tables...');
    
    const tables = await sql`
      SELECT tablename 
      FROM pg_tables 
      WHERE schemaname = 'public' 
      AND tablename LIKE 'print_%'
      ORDER BY tablename
    `;
    
    console.log('Created tables:', tables.map(t => t.tablename).join(', '));

    console.log('\n✨ Your database is ready! You can now:');
    console.log('  1. Refresh http://localhost:8080/');
    console.log('  2. Try uploading a file');
    console.log('  3. Access admin at http://localhost:8080/admin');
    console.log('     (password: printqueue-admin)');

  } catch (error) {
    console.error('\n❌ Migration failed:', error.message);
    
    if (error.message.includes('already exists')) {
      console.log('\n💡 Tables might already exist. Checking existing tables...');
      try {
        const tables = await sql`
          SELECT tablename 
          FROM pg_tables 
          WHERE schemaname = 'public' 
          AND tablename LIKE 'print_%'
        `;
        console.log('Existing print tables:', tables.map(t => t.tablename).join(', '));
        console.log('\n✅ Database appears to be already set up!');
      } catch (e) {
        console.error('Could not check tables:', e.message);
      }
    } else {
      console.error('\nFull error:', error);
    }
    
    process.exit(1);
  } finally {
    if (sql) {
      await sql.end();
    }
  }
}

applyMigrations();
