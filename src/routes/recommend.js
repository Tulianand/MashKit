// src/routes/recommend.js
//
// Port of recommend.php. The original queried column names (socket,
// wattage, ddr_type, supported_ddr, max_gpu_length) and assumed a `socket`
// column existed on the cpu table and a `price` column existed on
// pc_cabinet — neither matches the schema every other page in the app
// uses, and cases are treated as free (price 0) everywhere else (see
// addcase.php). This port fixes those to use the same schema/socket
// detection as the rest of the app, so the recommender actually returns
// results instead of silently querying nonexistent columns.

const express = require('express');
const router = express.Router();
const pool = require('../db');
const { detectSocket } = require('../services/socket');

const TIER_MULTIPLIERS = { 'Budget Build': 0.55, 'Mid-Range Build': 0.97, 'High-End Build': 1.30 };
const ALLOC = { cpu: 0.20, gpu: 0.35, ram: 0.08, ssd: 0.07, mb: 0.15, psu: 0.08, case: 0.07 };

function estimateGpuLengthFromTdp(tdp) {
  if (tdp >= 300) return 340;
  if (tdp >= 200) return 300;
  if (tdp >= 150) return 270;
  if (tdp >= 100) return 240;
  return 200;
}

async function bestUnderCap(table, priceCol, extraCols, cap, whereSql = '', whereParams = []) {
  const cols = `NAME AS name, ${priceCol} AS price${extraCols ? ', ' + extraCols : ''}`;
  const where = whereSql ? `${whereSql} AND ${priceCol} <= ?` : `${priceCol} <= ?`;
  const [rows] = await pool.query(
    `SELECT ${cols} FROM ${table} WHERE ${where} ORDER BY ${priceCol} DESC LIMIT 1`,
    [...whereParams, cap]
  );
  if (rows.length > 0) return rows[0];
  const [fallbackRows] = await pool.query(
    `SELECT ${cols} FROM ${table}${whereSql ? ' WHERE ' + whereSql : ''} ORDER BY ${priceCol} ASC LIMIT 1`,
    whereParams
  );
  return fallbackRows[0] || null;
}

async function buildTier(tierName, tierBudget) {
  const build = { name: tierName, budget: tierBudget, components: {}, total: 0, warnings: [] };

  // CPU
  const cpuCap = tierBudget * ALLOC.cpu;
  const cpu = await bestUnderCap('cpu', 'PRICE', 'MAX_TDP AS max_tdp', cpuCap);
  build.components.CPU = cpu ? { NAME: cpu.name, PRICE: cpu.price } : null;

  // Motherboard — must match CPU's (derived) socket
  let mb = null;
  if (cpu) {
    const socket = detectSocket(cpu.name);
    const mbCap = tierBudget * ALLOC.mb;
    mb = await bestUnderCap('motherboard', 'PRICE', 'SOCKETS AS sockets, M_PROTOCOL AS m_protocol', mbCap, 'SOCKETS = ?', [socket]);
    if (mb) {
      // Detect whether the cap forced a widen by re-checking if it was within cap
      if (Number(mb.price) > mbCap) {
        build.warnings.push(`⚠️ Motherboard needed a bigger slice of budget to stay ${socket}-compatible.`);
      }
    }
  }
  build.components.Motherboard = mb ? { NAME: mb.name, PRICE: mb.price } : null;

  // GPU
  const gpuCap = tierBudget * ALLOC.gpu;
  const gpu = await bestUnderCap('gpu', 'PRICE', 'TDP AS tdp', gpuCap);
  build.components.GPU = gpu ? { NAME: gpu.name, PRICE: gpu.price } : null;

  // RAM — must match motherboard's memory protocol
  let ram = null;
  if (mb) {
    const ramCap = tierBudget * ALLOC.ram;
    ram = await bestUnderCap('ram', 'PRICE', null, ramCap, 'PROTOCOL = ?', [mb.m_protocol]);
  }
  build.components.RAM = ram ? { NAME: ram.name, PRICE: ram.price } : null;

  // SSD
  const ssdCap = tierBudget * ALLOC.ssd;
  const ssd = await bestUnderCap('ssd', 'PRICE', null, ssdCap);
  build.components.SSD = ssd ? { NAME: ssd.name, PRICE: ssd.price } : null;

  // PSU — must meet wattage need, cheapest that qualifies
  const cpuTdp = cpu ? parseInt(cpu.max_tdp, 10) : 65;
  const gpuTdp = gpu ? parseInt(gpu.tdp, 10) : 0;
  const requiredWatts = Math.ceil((cpuTdp + gpuTdp) * 1.25);
  const psuCap = tierBudget * ALLOC.psu;
  const [psuRows] = await pool.query(
    'SELECT NAME AS name, PRICE AS price, POWER AS power FROM psu WHERE POWER >= ? AND PRICE <= ? ORDER BY PRICE ASC LIMIT 1',
    [requiredWatts, psuCap]
  );
  let psu = psuRows[0] || null;
  if (!psu) {
    const [fallback] = await pool.query(
      'SELECT NAME AS name, PRICE AS price, POWER AS power FROM psu WHERE POWER >= ? ORDER BY PRICE ASC LIMIT 1',
      [requiredWatts]
    );
    psu = fallback[0] || null;
    if (psu) build.warnings.push(`⚠️ PSU needed a bigger slice of budget to safely power this build (${requiredWatts}W+ required).`);
  }
  build.components.PSU = psu ? { NAME: psu.name, PRICE: psu.price } : null;

  // Case — must physically fit the GPU; cases are free (price 0), matching the rest of the app
  const gpuEstLength = estimateGpuLengthFromTdp(gpuTdp);
  const [caseRows] = await pool.query(
    'SELECT NAME AS name, MAX_VC_LENGTH AS max_vc_length FROM pc_cabinet WHERE MAX_VC_LENGTH >= ? ORDER BY NAME ASC LIMIT 1',
    [gpuEstLength]
  );
  const caseItem = caseRows[0] || null;
  build.components['PC Case'] = caseItem ? { NAME: caseItem.name, PRICE: 0 } : null;

  // Total
  for (const comp of Object.values(build.components)) {
    if (comp) build.total += Number(comp.PRICE || 0);
  }

  return build;
}

router.get('/recommend.php', async (req, res, next) => {
  try {
    const budgetInput = req.query.budget || '';
    let recommended = false;
    let budgetWasSet = false;
    let builds = [];

    if (req.query.budget && Number(req.query.budget) > 0) {
      budgetWasSet = true;
      const budget = Number(req.query.budget);
      recommended = true;

      for (const [tierName, mult] of Object.entries(TIER_MULTIPLIERS)) {
        const tierBudget = budget * mult;
        const build = await buildTier(tierName, tierBudget);
        if (build.total > budget) {
          const over = build.total - budget;
          build.warnings.push(`💰 This build is ₹${Math.round(over).toLocaleString('en-IN')} over your entered budget of ₹${Math.round(budget).toLocaleString('en-IN')}.`);
        }
        builds.push(build);
      }
    } else if (req.query.budget !== undefined) {
      budgetWasSet = true;
    }

    res.render('recommend', { budgetInput, recommended, budgetWasSet, builds });
  } catch (err) { next(err); }
});

module.exports = router;
