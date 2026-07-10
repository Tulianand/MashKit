// src/routes/catalog.js
// Replaces CPU.php/GPU.php/Motherboard.php/RAM.php/ssd.php/psu.php/cases.php
// and addcpu.php/addgpu.php/addmb.php/addram.php/addssd.php/addpsu.php/addcase.php.

const express = require('express');
const router = express.Router();
const pool = require('../db');
const categories = require('../config/categories');
const { detectSocket, cpuTier, gpuTier, estimateGpuLength } = require('../services/socket');
const { storeBuildComponent, getBuild, clearBuild } = require('../services/compatibility');

// ── Listing pages ────────────────────────────────────────────────
async function renderListing(req, res, category) {
  const [dropdownItems] = await pool.query(category.dropdownSql);
  const [rows] = await pool.query(category.listSql);
  res.render('listing', { category, dropdownItems, rows });
}

router.get('/CPU.php', (req, res, next) => renderListing(req, res, categories.cpu).catch(next));
router.get('/GPU.php', (req, res, next) => renderListing(req, res, categories.gpu).catch(next));
router.get('/Motherboard.php', (req, res, next) => renderListing(req, res, categories.mb).catch(next));
router.get('/RAM.php', (req, res, next) => renderListing(req, res, categories.ram).catch(next));
router.get('/ssd.php', (req, res, next) => renderListing(req, res, categories.ssd).catch(next));
router.get('/psu.php', (req, res, next) => renderListing(req, res, categories.psu).catch(next));
router.get('/cases.php', (req, res, next) => renderListing(req, res, categories.case).catch(next));

// ── Add-to-build pages ───────────────────────────────────────────
// Each mirrors the exact blocking logic from the original addcpu/addgpu/
// addmb/addram/addssd/addpsu/addcase.php files, including storing the
// component in both the session build cart AND the shared MYBUILD table
// (kept for parity — see README for a note on why MYBUILD being a single
// global table is a pre-existing limitation worth revisiting).

async function upsertMyBuild(name, price) {
  await pool.query(
    `INSERT INTO mybuild (NAME, PRICE) VALUES (?, ?) ON DUPLICATE KEY UPDATE PRICE = VALUES(PRICE)`,
    [name, price]
  );
}

router.get('/addcpu.php', async (req, res, next) => {
  try {
    const cpu = req.query.cpu || '';
    // Original addcpu.php drops & recreates MYBUILD, i.e. starts a fresh build.
    await pool.query('DROP TABLE IF EXISTS mybuild');
    await pool.query(`CREATE TABLE mybuild (
      SNO INT UNIQUE AUTO_INCREMENT,
      NAME VARCHAR(50) PRIMARY KEY,
      PRICE NUMERIC(10,2)
    )`);

    const [rows] = await pool.query('SELECT PRICE AS price, MAX_TDP AS max_tdp FROM cpu WHERE NAME = ?', [cpu]);
    if (rows.length === 0) {
      return res.render('addResult', { category: categories.cpu, state: 'notfound', itemName: cpu });
    }
    const row = rows[0];
    const socket = detectSocket(cpu);
    clearBuild(req);
    const tier = cpuTier(row.price);
    storeBuildComponent(req, 'cpu', { name: cpu, price: row.price, tdp: row.max_tdp, socket, tier });
    await upsertMyBuild(cpu, row.price);

    res.render('addResult', {
      category: categories.cpu, state: 'success', itemName: cpu, price: row.price,
      extraInfo: `Detected Socket: <strong>${socket}</strong> · TDP: ${row.max_tdp}W`,
    });
  } catch (err) { next(err); }
});

router.get('/addgpu.php', async (req, res, next) => {
  try {
    const gpu = req.query.gpu || '';
    const [rows] = await pool.query('SELECT PRICE AS price, TDP AS tdp FROM gpu WHERE NAME = ?', [gpu]);
    if (rows.length === 0) {
      return res.render('addResult', { category: categories.gpu, state: 'notfound', itemName: gpu });
    }
    const row = rows[0];
    const tier = gpuTier(row.price);
    storeBuildComponent(req, 'gpu', { name: gpu, price: row.price, tdp: row.tdp, tier });
    await upsertMyBuild(gpu, row.price);

    res.render('addResult', {
      category: categories.gpu, state: 'success', itemName: gpu, price: row.price,
      extraInfo: `TDP: ${row.tdp}W`,
    });
  } catch (err) { next(err); }
});

router.get('/addmb.php', async (req, res, next) => {
  try {
    const mb = req.query.mb || '';
    const [rows] = await pool.query('SELECT PRICE AS price, SOCKETS AS sockets, M_PROTOCOL AS m_protocol FROM motherboard WHERE NAME = ?', [mb]);
    if (rows.length === 0) {
      return res.render('addResult', { category: categories.mb, state: 'notfound', itemName: mb });
    }
    const row = rows[0];
    const build = getBuild(req);
    const cpuSocket = build.cpu ? build.cpu.socket : null;

    if (cpuSocket && cpuSocket !== row.sockets) {
      return res.render('addResult', {
        category: categories.mb, state: 'blocked',
        blocked: {
          heading: 'Socket Mismatch — Blocked!',
          lines: [
            `<strong>${mb}</strong> uses socket <strong>${row.sockets}</strong>`,
            `Your CPU requires socket <strong>${cpuSocket}</strong>`,
          ],
          warning: `❌ This motherboard is physically incompatible with your CPU. Choose a motherboard with a <strong>${cpuSocket}</strong> socket.`,
          backLabel: '← Choose Compatible Motherboard',
        },
      });
    }

    storeBuildComponent(req, 'mb', { name: mb, price: row.price, socket: row.sockets, m_protocol: row.m_protocol });
    await upsertMyBuild(mb, row.price);

    res.render('addResult', {
      category: categories.mb, state: 'success', itemName: mb, price: row.price,
      extraInfo: `Socket: <strong>${row.sockets}</strong> ✓ Compatible`,
    });
  } catch (err) { next(err); }
});

router.get('/addram.php', async (req, res, next) => {
  try {
    const ram = req.query.ram || '';
    const [rows] = await pool.query('SELECT PRICE AS price, PROTOCOL AS protocol FROM ram WHERE NAME = ?', [ram]);
    if (rows.length === 0) {
      return res.render('addResult', { category: categories.ram, state: 'notfound', itemName: ram });
    }
    const row = rows[0];
    const build = getBuild(req);
    let mbProtocol = build.mb ? build.mb.m_protocol : null;

    if (mbProtocol == null && build.mb && build.mb.name) {
      const [mbRows] = await pool.query('SELECT M_PROTOCOL AS m_protocol FROM motherboard WHERE NAME = ?', [build.mb.name]);
      if (mbRows.length > 0) mbProtocol = mbRows[0].m_protocol;
    }

    if (mbProtocol && mbProtocol !== row.protocol) {
      return res.render('addResult', {
        category: categories.ram, state: 'blocked',
        blocked: {
          heading: 'RAM Type Mismatch — Blocked!',
          lines: [
            `<strong>${ram}</strong> is <strong>${row.protocol}</strong>`,
            `Your Motherboard only supports <strong>${mbProtocol}</strong>`,
          ],
          warning: `❌ ${row.protocol} RAM is physically incompatible with a ${mbProtocol} motherboard.`,
          backLabel: '← Choose Compatible RAM',
        },
      });
    }

    storeBuildComponent(req, 'ram', { name: ram, price: row.price, protocol: row.protocol });
    await upsertMyBuild(ram, row.price);

    res.render('addResult', { category: categories.ram, state: 'success', itemName: ram, price: row.price });
  } catch (err) { next(err); }
});

router.get('/addssd.php', async (req, res, next) => {
  try {
    const ssd = req.query.ssd || '';
    const [rows] = await pool.query('SELECT PRICE AS price FROM ssd WHERE NAME = ?', [ssd]);
    if (rows.length === 0) {
      return res.render('addResult', { category: categories.ssd, state: 'notfound', itemName: ssd });
    }
    const row = rows[0];
    storeBuildComponent(req, 'ssd', { name: ssd, price: row.price });
    await upsertMyBuild(ssd, row.price);

    res.render('addResult', { category: categories.ssd, state: 'success', itemName: ssd, price: row.price });
  } catch (err) { next(err); }
});

router.get('/addpsu.php', async (req, res, next) => {
  try {
    const psu = req.query.psu || '';
    const [rows] = await pool.query('SELECT PRICE AS price, POWER AS power, RATING AS rating FROM psu WHERE NAME = ?', [psu]);
    if (rows.length === 0) {
      return res.render('addResult', { category: categories.psu, state: 'notfound', itemName: psu });
    }
    const row = rows[0];
    const build = getBuild(req);
    const cpuTdp = build.cpu ? build.cpu.tdp : 65;
    const gpuTdp = build.gpu ? build.gpu.tdp : 0;
    const required = (cpuTdp + gpuTdp) * 1.25;

    if (parseInt(row.power, 10) < required) {
      return res.render('addResult', {
        category: categories.psu, state: 'blocked',
        blocked: {
          heading: 'PSU Too Weak — Blocked!',
          lines: [
            `<strong>${psu}</strong> is only <strong>${row.power}W</strong>`,
            `Your build needs at least <strong>${Math.round(required)}W</strong> (CPU ${cpuTdp}W + GPU ${gpuTdp}W × 1.25)`,
          ],
          warning: '⚡ An underpowered PSU causes system crashes and can damage components.',
          backLabel: '← Choose Adequate PSU',
        },
      });
    }

    storeBuildComponent(req, 'psu', { name: psu, price: row.price, power: row.power });
    await upsertMyBuild(psu, row.price);

    res.render('addResult', {
      category: categories.psu, state: 'success', itemName: psu, price: row.price,
      extraInfo: `${row.power}W · ${row.rating}`,
    });
  } catch (err) { next(err); }
});

router.get('/addcase.php', async (req, res, next) => {
  try {
    const pcCase = req.query.case || '';
    const [rows] = await pool.query('SELECT MAX_VC_LENGTH AS max_vc_length FROM pc_cabinet WHERE NAME = ?', [pcCase]);
    if (rows.length === 0) {
      return res.render('addResult', { category: categories.case, state: 'notfound', itemName: pcCase });
    }
    const maxVc = parseInt(rows[0].max_vc_length, 10);
    const build = getBuild(req);
    const gpuTdp = build.gpu ? build.gpu.tdp : null;
    const gpuLength = gpuTdp ? estimateGpuLength(gpuTdp) : null;

    if (gpuLength && gpuLength > maxVc) {
      return res.render('addResult', {
        category: categories.case, state: 'blocked',
        blocked: {
          heading: "GPU Won't Fit — Blocked!",
          lines: [
            `<strong>${pcCase}</strong> supports max <strong>${maxVc}mm</strong> GPU length`,
            `Your GPU is estimated at <strong>~${gpuLength}mm</strong>`,
          ],
          warning: '📦 The GPU physically cannot fit inside this case.',
          backLabel: '← Choose Larger Case',
        },
      });
    }

    storeBuildComponent(req, 'case', { name: pcCase, price: 0 });
    await upsertMyBuild(pcCase, 0);

    res.render('addResult', { category: categories.case, state: 'success', itemName: pcCase, price: null });
  } catch (err) { next(err); }
});

module.exports = router;
