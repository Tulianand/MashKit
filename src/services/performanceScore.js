// src/services/performanceScore.js
// Direct port of performance_score.php.
//
// Note: in the original PHP project this file and radar_chart.php existed
// but were never actually included/called from anywhere (dead code —
// probably a work-in-progress feature). This port wires them into the
// build summary page (mainbuild.php equivalent), since that's clearly
// where they were headed. Remove the call in routes/build.js if you'd
// rather keep it unused for now.

function computePerformanceScores(build) {
  const cpu = build.cpu || null;
  const gpu = build.gpu || null;
  const ram = build.ram || null;
  const ssd = build.ssd || null;
  const psu = build.psu || null;

  let rawPower = 0;
  if (cpu && cpu.tier != null) {
    rawPower = Math.min(100, cpu.tier * 33);
  }

  let graphics = 0;
  if (gpu && gpu.tier != null) {
    graphics = Math.min(100, gpu.tier * 33);
  }

  let speed = 0;
  let speedParts = 0;
  if (ram && ram.freq != null) {
    const f = parseInt(ram.freq, 10);
    const ramScore = Math.min(100, Math.max(20, (f - 2000) / 30));
    speed += ramScore;
    speedParts++;
  }
  if (ssd && ssd.read != null) {
    const rd = parseInt(ssd.read, 10);
    const ssdScore = Math.min(100, Math.max(15, rd / 75));
    speed += ssdScore;
    speedParts++;
  }
  speed = speedParts > 0 ? Math.round(speed / speedParts) : 0;

  let headroom = 0;
  if (psu && psu.power != null) {
    const cpuTdp = cpu ? parseInt(cpu.tdp ?? 65, 10) : 65;
    const gpuTdp = gpu ? parseInt(gpu.tdp ?? 0, 10) : 0;
    const required = (cpuTdp + gpuTdp) * 1.25;
    const available = parseInt(psu.power, 10);
    if (required > 0) {
      const ratio = available / required;
      headroom = Math.min(100, Math.max(10, (ratio - 0.7) * 150));
    }
  }

  let balance = 50;
  if (cpu && gpu && cpu.tier != null && gpu.tier != null) {
    const diff = Math.abs(cpu.tier - gpu.tier);
    balance = Math.max(20, 100 - diff * 35);
  }

  return {
    'RAW POWER': Math.round(rawPower),
    GRAPHICS: Math.round(graphics),
    SPEED: Math.round(speed),
    HEADROOM: Math.round(headroom),
    BALANCE: Math.round(balance),
  };
}

module.exports = { computePerformanceScores };
