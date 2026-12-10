#!/usr/bin/env node
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skillsDir = path.join(rootDir, 'skills');
const marketplacePath = path.join(rootDir, '.claude-plugin', 'marketplace.json');

const errors = [];

function fail(message) {
  errors.push(message);
}

function parseFrontmatter(raw, filePath) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!match) {
    fail(`${filePath}: missing YAML frontmatter block`);
    return null;
  }

  const block = match[1];
  const fields = {};
  for (const line of block.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith('  ') || line.startsWith('\t')) continue;
    const kv = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (kv) {
      let value = kv[2].trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      fields[kv[1]] = value;
    }
  }
  return fields;
}

async function pathExists(p) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

async function checkMarkdownLinks(filePath, raw) {
  const stripped = raw.replace(/```[\s\S]*?```/g, '');
  const linkRegex = /(?<!!)\[[^\]]+\]\(([^)]+)\)/g;
  for (const match of stripped.matchAll(linkRegex)) {
    const target = match[1].trim().split('#')[0];
    if (!target || /^(https?:|mailto:|#)/i.test(target)) continue;
    const resolved = path.resolve(path.dirname(filePath), target);
    if (!(await pathExists(resolved))) {
      fail(`${path.relative(rootDir, filePath)}: broken relative link "${match[1]}"`);
    }
  }
}

async function checkNoPrivateLeaks(filePath, raw) {
  const rel = path.relative(rootDir, filePath);
  const privateRepoMatch = raw.match(/github\.com\/(webrenew\/|mogplex\/(?!skills\b)[a-z0-9_.-]+)/i);
  if (privateRepoMatch) {
    fail(`${rel}: contains private repository link "${privateRepoMatch[0]}"`);
  }
  if (/mog_[A-Za-z0-9]{20,}/.test(raw)) {
    fail(`${rel}: contains what looks like a real Mogplex PAT`);
  }
  if (/whsec_[A-Za-z0-9]{20,}/.test(raw)) {
    fail(`${rel}: contains what looks like a real webhook secret`);
  }
}

async function collectMarkdownFiles(dir) {
  const results = [];
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await collectMarkdownFiles(full)));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(full);
    }
  }
  return results;
}

// 1. Validate skills/
const skillEntries = (await readdir(skillsDir, { withFileTypes: true })).filter((d) =>
  d.isDirectory(),
);

if (skillEntries.length === 0) {
  fail('skills/: expected at least one skill directory');
}

const discoveredSkills = new Set();

for (const entry of skillEntries) {
  const skillName = entry.name;
  discoveredSkills.add(skillName);

  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(skillName)) {
    fail(`skills/${skillName}: invalid skill directory name (use lowercase letters, numbers, hyphens)`);
  }

  const skillMdPath = path.join(skillsDir, skillName, 'SKILL.md');
  if (!(await pathExists(skillMdPath))) {
    fail(`skills/${skillName}: missing required SKILL.md`);
    continue;
  }

  const raw = await readFile(skillMdPath, 'utf8');
  const fm = parseFrontmatter(raw, `skills/${skillName}/SKILL.md`);
  if (fm) {
    if (fm.name !== skillName) {
      fail(`skills/${skillName}/SKILL.md: frontmatter name "${fm.name}" does not match folder name "${skillName}"`);
    }
    if (!fm.description || fm.description.length < 20) {
      fail(`skills/${skillName}/SKILL.md: frontmatter description is missing or too short`);
    }
    if (fm.description && fm.description.length > 1024) {
      fail(`skills/${skillName}/SKILL.md: frontmatter description exceeds 1024 characters (${fm.description.length})`);
    }
  }

  const mdFiles = await collectMarkdownFiles(path.join(skillsDir, skillName));
  for (const mdFile of mdFiles) {
    const mdRaw = await readFile(mdFile, 'utf8');
    await checkMarkdownLinks(mdFile, mdRaw);
    await checkNoPrivateLeaks(mdFile, mdRaw);
  }
}

// 2. Validate README.md
const readmePath = path.join(rootDir, 'README.md');
if (!(await pathExists(readmePath))) {
  fail('README.md: missing root README.md');
} else {
  const readmeRaw = await readFile(readmePath, 'utf8');
  await checkMarkdownLinks(readmePath, readmeRaw);
  await checkNoPrivateLeaks(readmePath, readmeRaw);
}

// 3. Validate .claude-plugin/marketplace.json
if (!(await pathExists(marketplacePath))) {
  fail('.claude-plugin/marketplace.json: missing marketplace manifest');
} else {
  try {
    const manifest = JSON.parse(await readFile(marketplacePath, 'utf8'));
    if (!manifest.name || !Array.isArray(manifest.plugins) || manifest.plugins.length === 0) {
      fail('.claude-plugin/marketplace.json: missing name or non-empty plugins array');
    } else {
      const referenced = new Set();
      for (const plugin of manifest.plugins) {
        if (!plugin.name || !Array.isArray(plugin.skills) || plugin.skills.length === 0) {
          fail(`.claude-plugin/marketplace.json: plugin "${plugin.name ?? '(unnamed)'}" missing name or skills`);
          continue;
        }
        for (const skillRel of plugin.skills) {
          const resolved = path.resolve(rootDir, skillRel, 'SKILL.md');
          if (!(await pathExists(resolved))) {
            fail(`.claude-plugin/marketplace.json: plugin "${plugin.name}" references missing skill "${skillRel}"`);
          } else {
            referenced.add(path.basename(skillRel));
          }
        }
      }
      for (const name of discoveredSkills) {
        if (!referenced.has(name)) {
          fail(`.claude-plugin/marketplace.json: skill "${name}" is not listed in any plugin`);
        }
      }
    }
  } catch (err) {
    fail(`.claude-plugin/marketplace.json: invalid JSON (${err.message})`);
  }
}

if (errors.length > 0) {
  console.error('Skill validation failed:\n');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(`Validated ${discoveredSkills.size} skills (${[...discoveredSkills].sort().join(', ')}) and marketplace manifest.`);
