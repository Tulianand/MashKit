// src/routes/build.js
const express = require('express');
const router = express.Router();
const pool = require('../db');
const { detectSocket, estimateGpuLength, cpuTier, gpuTier } = require('../services/socket');
const { getBuild, checkCompatibility, storeBuildComponent } = require('../services/compatibility');
const { computePerformanceScores } = require('../services/performanceScore');
const { renderRadarChart } = require('../services/radarChart');

// ── build.php ─────────────────────────────────────────────────────
router.get('/build.php', async (req, res, next) => {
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
    res.render('build', { cpuOptions, mbOptions, gpuOptions, ramOptions, ssdOptions, psuOptions, caseOptions });
  } catch (err) { next(err); }
});

// ── live_check.php — JSON API used by build.php's live compatibility hints ──
router.get('/live_check.php', async (req, res, next) => {
  try {
    const { type, name } = req.query;
    let response = { ok: false };

    if (type === 'cpu') {
  const [rows] = await pool.query('SELECT MAX_TDP AS max_tdp, socket FROM cpu WHERE NAME = ?', [name]);
  if (rows.length > 0) {
    response = { ok: true, socket: rows[0].socket, tdp: parseInt(rows[0].max_tdp, 10) };
  }
} else if (type === 'mb') {
      const [rows] = await pool.query('SELECT SOCKETS AS sockets, M_PROTOCOL AS m_protocol FROM motherboard WHERE NAME = ?', [name]);
      if (rows.length > 0) {
        response = { ok: true, socket: rows[0].sockets, protocol: rows[0].m_protocol };
      }
    } else if (type === 'ram') {
      const [rows] = await pool.query('SELECT PROTOCOL AS protocol FROM ram WHERE NAME = ?', [name]);
      if (rows.length > 0) {
        response = { ok: true, protocol: rows[0].protocol };
      }
    } else if (type === 'gpu') {
      const [rows] = await pool.query('SELECT TDP AS tdp FROM gpu WHERE NAME = ?', [name]);
      if (rows.length > 0) {
        response = { ok: true, tdp: parseInt(rows[0].tdp, 10) };
      }
    } else if (type === 'psu') {
      const [rows] = await pool.query('SELECT POWER AS power FROM psu WHERE NAME = ?', [name]);
      if (rows.length > 0) {
        response = { ok: true, power: parseInt(rows[0].power, 10) };
      }
    }

    res.json(response);
  } catch (err) { next(err); }
});

// ── mainbuild.php ────────────────────────────────────────────────
// Note: mirrors the original's behaviour of adding cpu/mb/gpu/ram/ssd/psu
// (but NOT case — the original never inserted the case into MYBUILD from
// this page either) directly into the shared MYBUILD table, independent
// of the session-based build cart used for the compatibility widget below.
router.get('/mainbuild.php', async (req, res, next) => {
  try {
    await pool.query(`CREATE TABLE IF NOT EXISTS mybuild (
      SNO INT UNIQUE AUTO_INCREMENT,
      NAME VARCHAR(50) PRIMARY KEY,
      PRICE NUMERIC(10,2)
    )`);

    const inputs = {
      CPU: req.query.cpu || '',
      Motherboard: req.query.mb || '',
      GPU: req.query.gpu || '',
      RAM: req.query.ram || '',
      SSD: req.query.ssd || '',
      PSU: req.query.psu || '',
    };
    // Maps each form field to its table name AND its session build key
    // (the key checkCompatibility() reads from req.session.build).
    const tableFor = { CPU: 'cpu', Motherboard: 'motherboard', GPU: 'gpu', RAM: 'ram', SSD: 'ssd', PSU: 'psu' };
    const sessionKeyFor = { CPU: 'cpu', Motherboard: 'mb', GPU: 'gpu', RAM: 'ram', SSD: 'ssd', PSU: 'psu' };
    // Extra columns each category needs so the compatibility engine has
    // what it requires (socket, tdp, protocol, power, tier, etc.) — this
    // is the same data addcpu.php/addmb.php/etc already gather.
    const selectFor = {
      CPU: 'PRICE AS price, MAX_TDP AS max_tdp',
      Motherboard: 'PRICE AS price, SOCKETS AS sockets, M_PROTOCOL AS m_protocol',
      GPU: 'PRICE AS price, TDP AS tdp',
      RAM: 'PRICE AS price, PROTOCOL AS protocol',
      SSD: 'PRICE AS price',
      PSU: 'PRICE AS price, POWER AS power',
    };

    let total = 0;
    const added = [];
    const errors = [];

    for (const [label, name] of Object.entries(inputs)) {
      if (!name) continue;
      const [rows] = await pool.query(
        `SELECT ${selectFor[label]} FROM ${tableFor[label]} WHERE NAME = ?`,
        [name]
      );
      if (rows.length > 0) {
        const row = rows[0];
        const price = row.price;
        await pool.query(
          'INSERT INTO mybuild (NAME, PRICE) VALUES (?, ?) ON DUPLICATE KEY UPDATE PRICE = VALUES(PRICE)',
          [name, price]
        );

        // Build the session-tracked component with the exact fields
        // checkCompatibility() expects for that category.
        let sessionData = { name, price };
        if (label === 'CPU') {
          sessionData.tdp = row.max_tdp;
          sessionData.socket = detectSocket(name);
          sessionData.tier = cpuTier(price);
        } else if (label === 'Motherboard') {
          sessionData.socket = row.sockets;
          sessionData.m_protocol = row.m_protocol;
        } else if (label === 'GPU') {
          sessionData.tdp = row.tdp;
          sessionData.tier = gpuTier(price);
        } else if (label === 'RAM') {
          sessionData.protocol = row.protocol;
        } else if (label === 'PSU') {
          sessionData.power = row.power;
        }
        storeBuildComponent(req, sessionKeyFor[label], sessionData);

        total += Number(price);
        added.push({ label, name, price });
      } else {
        errors.push(`${label} '${name}' not found in database.`);
      }
    }

    if (added.length === 0) {
      const [rows] = await pool.query('SELECT NAME AS name, PRICE AS price FROM mybuild ORDER BY SNO ASC');
      for (const row of rows) {
        total += Number(row.price);
        added.push({ label: 'Component', name: row.name, price: row.price });
      }
    }

    const build = getBuild(req);
    const compat = checkCompatibility(build);

    const perfScores = computePerformanceScores(build);
    const hasAnyComponent = ['cpu', 'gpu', 'ram', 'ssd', 'psu'].some((k) => build[k]);
    const radarSvg = hasAnyComponent ? renderRadarChart(perfScores) : null;

    res.render('mainbuild', { added, errors, total, compat, perfScores: hasAnyComponent ? perfScores : null, radarSvg });
  } catch (err) { next(err); }
});

module.exports = router;
