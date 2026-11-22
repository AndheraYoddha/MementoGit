import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUTPUT_FILE = path.join(ROOT_DIR, 'MEMENTO_CODEBASE_SNAPSHOT.md');

// Strict exclusions as mandated: NEVER include .env, firebase-service-account.json, node_modules/, dist/, .git/, .firebase/, package-lock.json
const EXCLUDED_DIRS = new Set(['node_modules', 'dist', '.git', '.firebase']);
const EXCLUDED_FILES = new Set([
  '.env',
  'firebase-service-account.json',
  'package-lock.json',
  'MEMENTO_CODEBASE_SNAPSHOT.md'
]);

function isStrictlyExcluded(relPath) {
  const normalized = relPath.replace(/\\/g, '/');
  const segments = normalized.split('/');
  for (const seg of segments) {
    if (EXCLUDED_DIRS.has(seg)) return true;
  }
  const basename = path.basename(normalized);
  if (EXCLUDED_FILES.has(basename) || EXCLUDED_FILES.has(normalized)) return true;
  if (basename.startsWith('.env')) return true;
  if (basename.toLowerCase().includes('service-account')) return true;
  return false;
}

function getFence(content) {
  const matches = content.match(/`{3,}/g);
  if (!matches) return '```';
  const maxLen = Math.max(...matches.map(m => m.length));
  return '`'.repeat(Math.max(3, maxLen + 1));
}

function getLanguage(filePath) {
  const base = path.basename(filePath).toLowerCase();
  const ext = path.extname(filePath).toLowerCase();
  if (base === 'dockerfile') return 'dockerfile';
  if (base === 'firestore.rules') return 'javascript';
  switch (ext) {
    case '.ts': return 'typescript';
    case '.tsx': return 'tsx';
    case '.js':
    case '.mjs': return 'javascript';
    case '.json': return 'json';
    case '.css': return 'css';
    case '.html': return 'html';
    case '.md': return 'markdown';
    case '.yml':
    case '.yaml': return 'yaml';
    default: return 'text';
  }
}

function walkDir(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  let results = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(ROOT_DIR, full);
    if (isStrictlyExcluded(rel)) continue;
    if (entry.isDirectory()) {
      results = results.concat(walkDir(full));
    } else if (entry.isFile()) {
      results.push(rel.replace(/\\/g, '/'));
    }
  }
  return results;
}

function getGitBranch() {
  try {
    const branch = execSync('git branch --show-current', { cwd: ROOT_DIR, encoding: 'utf-8' }).trim();
    if (branch) return branch;
    return execSync('git rev-parse --abbrev-ref HEAD', { cwd: ROOT_DIR, encoding: 'utf-8' }).trim();
  } catch (err) {
    return 'unknown';
  }
}

function getRecentCommits() {
  try {
    return execSync('git log -n 5 --oneline', { cwd: ROOT_DIR, encoding: 'utf-8' }).trim();
  } catch (err) {
    return 'No commit history available';
  }
}

function getEnvVariableNames() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return [];
  const raw = fs.readFileSync(envPath, 'utf-8');
  const lines = raw.split(/\r?\n/);
  const names = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=/);
    if (match) {
      names.push(match[1]);
    }
  }
  return names;
}

function generateSnapshot() {
  const startTime = Date.now();
  console.log('Generating Memento codebase snapshot...');

  const gitBranch = getGitBranch();
  const recentCommits = getRecentCommits();
  const envVars = getEnvVariableNames();

  // Root configuration files requested:
  // package.json, tsconfig.json, vite.config.ts, firebase.json, firestore.rules, Dockerfile, server.ts
  const explicitRootFiles = [
    'package.json',
    'tsconfig.json',
    'vite.config.ts',
    'firebase.json',
    'firestore.rules',
    'Dockerfile',
    'server.ts'
  ].filter(file => {
    const full = path.join(ROOT_DIR, file);
    return fs.existsSync(full) && !isStrictlyExcluded(file);
  });

  // Every file in server/ and src/
  const serverFiles = walkDir(path.join(ROOT_DIR, 'server')).sort();
  const srcFiles = walkDir(path.join(ROOT_DIR, 'src')).sort();

  const allFiles = [...explicitRootFiles, ...serverFiles, ...srcFiles];

  const sections = [];

  // Header & Git Info
  sections.push(`# Memento AI — Complete Codebase Snapshot\n`);
  sections.push(`> Generated on ${new Date().toISOString()} | Branch: \`${gitBranch}\`\n`);
  sections.push(`## 1. Git & Environment Overview\n`);
  sections.push(`### Active Branch\n\`${gitBranch}\`\n`);
  sections.push(`### Recent Git Commits\n\`\`\`text\n${recentCommits}\n\`\`\`\n`);

  // Environment Variable Names (Strictly names only, no values)
  sections.push(`### Environment Variables Present (\`.env\` Variable Names Only)\n*Strict secret defense: values are withheld.*\n`);
  if (envVars.length === 0) {
    sections.push(`*No environment variables found.*\n`);
  } else {
    envVars.forEach((varName, idx) => {
      sections.push(`${idx + 1}. \`${varName}\``);
    });
    sections.push('');
  }

  sections.push(`---\n`);
  sections.push(`## 2. Codebase Files\n`);
  sections.push(`Total files included: **${allFiles.length}**\n`);

  // Append each file with untruncated content
  for (const relPath of allFiles) {
    const fullPath = path.join(ROOT_DIR, relPath);
    if (isStrictlyExcluded(relPath)) {
      console.warn(`Skipping excluded file: ${relPath}`);
      continue;
    }

    try {
      const content = fs.readFileSync(fullPath, 'utf-8');
      const fence = getFence(content);
      const lang = getLanguage(relPath);

      sections.push(`### File: \`${relPath}\`\n`);
      sections.push(`${fence}${lang}\n${content}\n${fence}\n`);
    } catch (err) {
      console.error(`Failed to read ${relPath}:`, err.message);
    }
  }

  const finalOutput = sections.join('\n');
  fs.writeFileSync(OUTPUT_FILE, finalOutput, 'utf-8');

  const stats = fs.statSync(OUTPUT_FILE);
  const sizeKb = (stats.size / 1024).toFixed(2);
  const sizeMb = (stats.size / (1024 * 1024)).toFixed(2);
  const durationMs = Date.now() - startTime;

  console.log(`Snapshot generated successfully!`);
  console.log(`Output: ${OUTPUT_FILE}`);
  console.log(`Total files: ${allFiles.length}`);
  console.log(`File size: ${stats.size} bytes (${sizeKb} KB / ${sizeMb} MB)`);
  console.log(`Completed in ${durationMs}ms`);
}

generateSnapshot();
