// src/services/socket.js
//
// Ports the CPU-name-based socket detection that was duplicated in
// addcpu.php and live_check.php. Note: this infers the socket from the CPU
// name string rather than a database column — that's how the original app
// did it too (there's no "socket" column on the cpu table). recommend.php
// in the original PHP assumed a socket column existed on cpu, which was
// inconsistent with the rest of the app; this port uses this same helper
// everywhere, including in the recommender, so it actually works.

function detectSocket(cpuName) {
  const n = String(cpuName || '').toLowerCase();
  if (n.includes('ryzen 7 7') || n.includes('ryzen 9 7')) return 'AM5';
  if (n.includes('ryzen')) return 'AM4';
  if (n.includes('i3-10')) return 'LGA1200';
  return 'LGA1700';
}

function tierFromPrice(price, lowMax, midMax) {
  const p = Number(price);
  if (p <= lowMax) return 1;
  if (p <= midMax) return 2;
  return 3;
}

function cpuTier(price) {
  return tierFromPrice(price, 10000, 20000);
}

function gpuTier(price) {
  return tierFromPrice(price, 15000, 40000);
}

function estimateGpuLength(tdp) {
  const t = parseInt(tdp, 10) || 0;
  if (t >= 300) return 340;
  if (t >= 200) return 300;
  if (t >= 150) return 270;
  if (t >= 100) return 240;
  return 200;
}

module.exports = { detectSocket, cpuTier, gpuTier, estimateGpuLength };
