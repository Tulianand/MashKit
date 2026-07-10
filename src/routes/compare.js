// src/routes/compare.js
const express = require('express');
const router = express.Router();
const pool = require('../db');
const { checkCompatibility } = require('../services/compatibility');
const { computePerformanceScores } = require('../services/performanceScore');

router.get('/cpucmp.php', async (req, res, next) => {
  try {
    const [cpus] = await pool.query('SELECT NAME AS name, PRICE AS price FROM cpu ORDER BY PRICE ASC');
    res.render('cpucmp', { cpus });
  } catch (err) { next(err); }
});

router.get('/cpu_compare.php', async (req, res, next) => {
  try {
    const names = [req.query.cpu1 || '', req.query.cpu2 || ''];
    const results = [];
    for (const name of names) {
      const [rows] = await pool.query(
        `SELECT NAME AS name, \`date\` AS date, NO_OF_CORES AS no_of_cores,
                NO_OF_THREADS AS no_of_threads, FABRICATION AS fabrication,
                INSTRUCTION_SET AS instruction_set, CACHE AS cache_mb,
                MAX_TDP AS max_tdp, BASE_FREQUENCY AS base_frequency,
                MAX_FREQUENCY AS max_frequency, PRICE AS price
         FROM cpu WHERE NAME = ?`,
        [name]
      );
      if (rows.length > 0) {
        results.push({ found: true, row: rows[0] });
      } else {
        results.push({ found: false, name });
      }
    }
    res.render('cpuCompare', { results });
  } catch (err) { next(err); }
});

// ── /comparebuilds.php — form to pick two full builds side by side ──
router.get('/comparebuilds.php', async (req, res, next) => {
  try {
    const [[cpuOptions], [mbOptions], [gpuOptions], [ramOptions], [ssdOptions], [psuOptions], [caseOptions]] = await Promise.all([
      pool.query('SELECT NAME AS name, PRICE AS price FROM cpu ORDER BY PRICE ASC'),
      pool.query('SELECT NAME AS name, PRICE AS price, SOCKETS AS sockets FROM motherboard ORDER BY PRICE ASC'),
      pool.query('SELECT NAME AS name, PRICE AS price FROM gpu ORDER BY PRICE ASC'),
      pool.query('SELECT NAME AS name, PRICE AS price, PROTOCOL AS protocol FROM ram ORDER BY PRICE ASC'),
      pool.query('SELECT NAME AS name, PRICE AS price, STORAGE AS storage FROM ssd ORDER BY PRICE ASC'),
      pool.query('SELECT NAME AS name, PRICE AS price, POWER AS power FROM psu ORDER BY PRICE ASC'),
      pool.query('SELECT NAME AS name, MAX_VC_LENGTH AS max_vc_length FROM pc_cabinet ORDER BY NAME ASC'),
    ]);
    res.render('comparebuilds', { cpuOptions, mbOptions, gpuOptions, ramOptions, ssdOptions, psuOptions, caseOptions });
  } catch (err) { next(err); }
});

// ── Helper: fetch full component data needed for scoring, by name ──
async function fetchComponent(table, columns, name) {
  if (!name) return null;
  const [rows] = await pool.query(`SELECT ${columns} FROM ${table} WHERE NAME = ?`, [name]);
  return rows.length > 0 ? rows[0] : null;
}

async function buildFromQuery(req, suffix) {
  const cpuName = req.query[`cpu${suffix}`] || '';
  const mbName = req.query[`mb${suffix}`] || '';
  const gpuName = req.query[`gpu${suffix}`] || '';
  const ramName = req.query[`ram${suffix}`] || '';
  const ssdName = req.query[`ssd${suffix}`] || '';
  const psuName = req.query[`psu${suffix}`] || '';
  const caseName = req.query[`case${suffix}`] || '';

  const cpuRow = await fetchComponent('cpu', 'NAME AS name, PRICE AS price, MAX_TDP AS tdp, socket, tier', cpuName);
  const mbRow = await fetchComponent('motherboard', 'NAME AS name, PRICE AS price, SOCKETS AS socket, M_PROTOCOL AS m_protocol', mbName);
  const gpuRow = await fetchComponent('gpu', 'NAME AS name, PRICE AS price, TDP AS tdp, tier', gpuName);
  const ramRow = await fetchComponent('ram', 'NAME AS name, PRICE AS price, PROTOCOL AS protocol, FREQUENCY AS freq', ramName);
  const ssdRow = await fetchComponent('ssd', 'NAME AS name, PRICE AS price, READ_SPEED AS `read`', ssdName);
  const psuRow = await fetchComponent('psu', 'NAME AS name, PRICE AS price, POWER AS power', psuName);
  const caseRow = await fetchComponent('pc_cabinet', 'NAME AS name, MAX_VC_LENGTH AS max_vc_length', caseName);

  const build = {
    cpu: cpuRow, mb: mbRow, gpu: gpuRow, ram: ramRow,
    ssd: ssdRow, psu: psuRow, case: caseRow,
  };

  let total = 0;
  for (const key of ['cpu', 'mb', 'gpu', 'ram', 'ssd', 'psu']) {
    if (build[key] && build[key].price) total += Number(build[key].price);
  }

  return { build, total };
}

// ── /build_compare.php — actual side-by-side comparison result ──
router.get('/build_compare.php', async (req, res, next) => {
  try {
    const build1 = await buildFromQuery(req, '1');
    const build2 = await buildFromQuery(req, '2');

    const compat1 = checkCompatibility(build1.build);
    const compat2 = checkCompatibility(build2.build);

    const perf1 = computePerformanceScores(build1.build);
    const perf2 = computePerformanceScores(build2.build);

    res.render('buildCompare', {
      build1: { ...build1, compat: compat1, perf: perf1 },
      build2: { ...build2, compat: compat2, perf: perf2 },
    });
  } catch (err) { next(err); }
});

module.exports = router;
