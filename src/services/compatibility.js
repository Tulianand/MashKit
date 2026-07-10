// src/services/compatibility.js
// Direct port of compatibility.php.

const { estimateGpuLength } = require('./socket');

const EMPTY_BUILD = { cpu: null, gpu: null, ram: null, mb: null, ssd: null, psu: null, case: null };

// ── Session build helpers (replace $_SESSION['build']) ──────────
function initBuild(req) {
  if (!req.session.build) {
    req.session.build = { ...EMPTY_BUILD };
  }
}

function storeBuildComponent(req, type, data) {
  initBuild(req);
  req.session.build[type] = data;
}

function getBuild(req) {
  initBuild(req);
  return req.session.build;
}

function clearBuild(req) {
  req.session.build = { ...EMPTY_BUILD };
}

// ── Compatibility score + explainability engine ─────────────────
function checkCompatibility(build) {
  const checks = [];
  let score = 100;

  const { cpu, mb, ram, gpu, psu, case: pcCase } = build;

  // 1. CPU <-> Motherboard socket (30 pts)
  if (cpu && mb) {
    if (cpu.socket === mb.socket) {
      checks.push({
        label: 'CPU ↔ Motherboard', status: 'pass', points: 30, max: 30,
        detail: `Both use ${cpu.socket} — perfect match.`,
      });
    } else {
      score -= 30;
      checks.push({
        label: 'CPU ↔ Motherboard', status: 'fail', points: 0, max: 30,
        detail: `CPU socket (${cpu.socket}) ≠ Motherboard socket (${mb.socket}). This build will NOT POST.`,
      });
    }
  } else {
    checks.push({ label: 'CPU ↔ Motherboard', status: 'pending', points: 30, max: 30, detail: 'Add both CPU and Motherboard to check socket compatibility.' });
  }

  // 2. RAM <-> Motherboard DDR (20 pts)
  if (ram && mb) {
    if (ram.protocol === mb.m_protocol) {
      checks.push({
        label: 'RAM ↔ Motherboard', status: 'pass', points: 20, max: 20,
        detail: `Both support ${ram.protocol} — compatible.`,
      });
    } else {
      score -= 20;
      checks.push({
        label: 'RAM ↔ Motherboard', status: 'fail', points: 0, max: 20,
        detail: `RAM is ${ram.protocol} but Motherboard supports ${mb.m_protocol} only.`,
      });
    }
  } else {
    checks.push({ label: 'RAM ↔ Motherboard', status: 'pending', points: 20, max: 20, detail: 'Add both RAM and Motherboard to check DDR compatibility.' });
  }

  // 3. PSU wattage check (25 pts)
  if (psu && (cpu || gpu)) {
    const cpuTdp = cpu ? parseInt(cpu.tdp, 10) : 65;
    const gpuTdp = gpu ? parseInt(gpu.tdp, 10) : 0;
    const required = (cpuTdp + gpuTdp) * 1.25;
    const available = parseInt(psu.power, 10);
    const headroom = available - required;

    if (headroom >= 0) {
      const pts = headroom >= 100 ? 25 : (headroom >= 50 ? 20 : 15);
      score -= (25 - pts);
      const status = pts === 25 ? 'pass' : 'warn';
      checks.push({
        label: 'PSU Adequacy', status, points: pts, max: 25,
        detail: `CPU (${cpuTdp}W) + GPU (${gpuTdp}W) × 1.25 = ${Math.round(required)}W required. Your PSU is ${available}W — ${Math.round(headroom)}W headroom.`,
      });
    } else {
      score -= 25;
      checks.push({
        label: 'PSU Adequacy', status: 'fail', points: 0, max: 25,
        detail: `CPU (${cpuTdp}W) + GPU (${gpuTdp}W) × 1.25 = ${Math.round(required)}W required. Your ${available}W PSU is UNDERPOWERED by ${Math.round(Math.abs(headroom))}W.`,
      });
    }
  } else {
    checks.push({ label: 'PSU Adequacy', status: 'pending', points: 25, max: 25, detail: 'Add PSU and at least one of CPU/GPU to check power adequacy.' });
  }

  // 4. GPU fits in case (15 pts)
  if (gpu && pcCase) {
    const gpuLength = estimateGpuLength(gpu.tdp);
    const caseLength = parseInt(pcCase.max_vc_length ?? 9999, 10);
    if (gpuLength <= caseLength) {
      checks.push({
        label: 'GPU ↔ Case Clearance', status: 'pass', points: 15, max: 15,
        detail: `Estimated GPU length (~${gpuLength}mm) fits in case.`,
      });
    } else {
      score -= 15;
      checks.push({
        label: 'GPU ↔ Case Clearance', status: 'fail', points: 0, max: 15,
        detail: `Estimated GPU length (~${gpuLength}mm) exceeds case max (${caseLength}mm).`,
      });
    }
  } else {
    checks.push({ label: 'GPU ↔ Case Clearance', status: 'pending', points: 15, max: 15, detail: 'Add both GPU and Case to check physical clearance.' });
  }

  // 5. CPU / GPU bottleneck check (10 pts)
  if (cpu && gpu && cpu.tier != null && gpu.tier != null) {
    const diff = Math.abs(parseInt(cpu.tier, 10) - parseInt(gpu.tier, 10));
    if (diff === 0) {
      checks.push({ label: 'Bottleneck Balance', status: 'pass', points: 10, max: 10, detail: 'CPU and GPU are the same performance tier — balanced build.' });
    } else if (diff === 1) {
      score -= 5;
      const weaker = parseInt(cpu.tier, 10) < parseInt(gpu.tier, 10) ? 'CPU' : 'GPU';
      checks.push({ label: 'Bottleneck Balance', status: 'warn', points: 5, max: 10, detail: `Minor imbalance — your ${weaker} is one tier behind. Slight bottleneck possible.` });
    } else {
      score -= 10;
      const weaker = parseInt(cpu.tier, 10) < parseInt(gpu.tier, 10) ? 'CPU' : 'GPU';
      checks.push({ label: 'Bottleneck Balance', status: 'fail', points: 0, max: 10, detail: `Significant bottleneck — your ${weaker} is far behind the other component.` });
    }
  } else {
    checks.push({ label: 'Bottleneck Balance', status: 'pending', points: 10, max: 10, detail: 'Add both CPU and GPU to check for bottlenecks.' });
  }

  score = Math.max(0, Math.min(100, score));
  return { score, checks };
}

module.exports = {
  initBuild, storeBuildComponent, getBuild, clearBuild,
  checkCompatibility, estimateGpuLength,
};
