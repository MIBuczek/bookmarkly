#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { createCoverageMap } = require('istanbul-lib-coverage');

const ROOT = path.resolve(__dirname, '../..');
const COVERAGE_DIR = path.join(ROOT, 'coverage');
const CONFIG_PATH = path.join(ROOT, 'coverage.config.json');
const METRICS = ['statements', 'branches', 'functions', 'lines'];

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`Unable to read ${path.relative(ROOT, file)}: ${error.message}`);
  }
};

const findCoverageFiles = (dir) => {
  const files = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...findCoverageFiles(fullPath));
    } else if (entry.name === 'coverage-final.json') {
      files.push(fullPath);
    }
  }

  return files.sort();
};

const loadConfig = () => {
  const config = readJson(CONFIG_PATH);

  for (const section of ['target', 'minimum', 'perProjectTarget']) {
    for (const metric of METRICS) {
      if (typeof config?.[section]?.[metric] !== 'number') {
        throw new Error(`coverage.config.json is missing ${section}.${metric}`);
      }
    }
  }

  return config;
};

// A metric with no coverable lines has nothing to fail, so treat it as fully covered.
const percent = (metric) => (metric.total === 0 ? 100 : (metric.covered / metric.total) * 100);

const formatPercent = (value) => `${value.toFixed(2)}%`;

const formatMetric = (metric) => `${metric.covered}/${metric.total}`;

const displayPercent = (metric) => (metric.total === 0 ? 'n/a' : formatPercent(percent(metric)));

const compare = (summary, thresholds) => {
  const below = [];

  for (const metric of METRICS) {
    if (percent(summary[metric]) < thresholds[metric]) {
      below.push(metric);
    }
  }

  return below;
};

const printMergedTable = (summary, config) => {
  console.log(`\nMerged mobile/library coverage\n`);
  console.log('Metric       Coverage   Covered/Total    Minimum   Result');

  for (const metric of METRICS) {
    const value = summary[metric];
    const actual = percent(value);
    const result = actual < config.minimum[metric] ? 'FAIL' : 'PASS';

    console.log(
      `${metric.padEnd(12)} ${formatPercent(actual).padEnd(10)} ${formatMetric(value).padEnd(16)} ${`${config.minimum[metric]}%`.padEnd(9)} ${result}`,
    );
  }
};

const printPerProject = (projects, config) => {
  console.log('\nPer-project coverage (informational):');
  const target = METRICS.map((metric) => `${config.perProjectTarget[metric]}%`).join(' / ');

  console.log(`  per-project target: ${target}`);

  for (const { project, summary } of projects) {
    const values = METRICS.map((metric) => displayPercent(summary[metric]));
    const below = compare(summary, config.perProjectTarget);
    const note = below.length === 0 ? 'ok' : `below target: ${below.join(', ')}`;

    console.log(`  ${project.padEnd(24)} ${values.join(' / ').padEnd(38)} ${note}`);
  }
};

const main = () => {
  const config = loadConfig();

  if (!fs.existsSync(COVERAGE_DIR)) {
    console.error(
      `No coverage directory at ${path.relative(ROOT, COVERAGE_DIR)}. Run the tests with --coverage first.`,
    );
    process.exit(1);
  }

  const coverageFiles = findCoverageFiles(COVERAGE_DIR);

  if (coverageFiles.length === 0) {
    console.error(
      `No coverage-final.json files found under ${path.relative(ROOT, COVERAGE_DIR)}. Run the tests with --coverage first.`,
    );
    process.exit(1);
  }

  const merged = createCoverageMap({});
  const projects = [];

  for (const file of coverageFiles) {
    const project = path.relative(COVERAGE_DIR, path.dirname(file)).split(path.sep).join('/');
    const coverage = createCoverageMap(readJson(file));

    merged.merge(coverage);
    projects.push({ project, summary: coverage.getCoverageSummary() });
  }

  const summary = merged.getCoverageSummary();

  printMergedTable(summary, config);
  printPerProject(projects, config);

  const failed = compare(summary, config.minimum);

  if (failed.length > 0) {
    const details = failed
      .map((metric) => `${metric} ${formatPercent(percent(summary[metric]))} < ${config.minimum[metric]}%`)
      .join(', ');

    console.error(`\nCoverage gate failed: ${details}`);
    process.exit(1);
  }

  console.log('\nCoverage gate passed.');
};

try {
  main();
} catch (error) {
  console.error(`Coverage gate error: ${error.message}`);
  process.exit(1);
}
