// ============================================================
// THE TINDALE TRAP - SIMULATION ENGINE
// Central Banking Structural Contradiction Model
// Dynamic system: K_f, K_r, S, R over 30 years
// Two regimes: Current Mandate vs Revised Mandate
// ============================================================

const TRAP = (() => {

// ============================================================
// DEFAULT PARAMETERS
// ============================================================
const DEFAULTS = {
  // Current mandate weights
  w_pi: 1.0,       // Weight on inflation gap
  w_u: 0.5,        // Weight on employment gap
  w_kr: 0.0,       // Weight on industrial depth (zero under current mandate)
  w_s: 0.0,        // Weight on substrate health (zero under current mandate)

  // Revised mandate weights
  rev_w_pi: 1.0,
  rev_w_u: 0.5,
  rev_w_kr: 0.4,   // Industrial depth matters
  rev_w_s: 0.3,    // Substrate health matters

  // Structural parameters
  alpha: 0.65,      // Share of investment flowing to financial assets at low rates
  beta: 0.35,       // Share flowing to real/industrial capital at low rates
  gamma: 0.02,      // Real capital depreciation rate per year
  delta: 0.015,     // Substrate natural degradation rate
  epsilon: 0.3,     // Substrate sensitivity to K_r decline
  zeta: 0.05,       // Reserve credibility sensitivity to K_r/K_f ratio
  eta: 0.12,        // How much rate cuts shift alpha (more to financial)

  // Initial conditions (indexed to 100)
  K_f_0: 100,
  K_r_0: 100,
  S_0: 100,
  R_0: 100,

  // Macro
  pi_star: 2.0,     // Inflation target
  u_star: 4.5,      // Natural unemployment rate
  r_neutral: 2.5,   // Neutral real rate
  growth_base: 2.0,  // Base GDP growth

  // Shock parameters
  shock_year: 15,    // When external shock hits
  shock_mag: 0.15,   // Shock magnitude (fraction of K_r)
  shock_on: true,

  // Simulation
  years: 30,
};

// ============================================================
// PRESETS
// ============================================================
const PRESETS = {
  baseline: {
    label: 'Post-GFC Normal',
    desc: 'Current mandate, moderate financialisation, gradual industrial thinning. The world as it has operated since 2009.',
    alpha: 0.65, beta: 0.35, gamma: 0.02, delta: 0.015, epsilon: 0.3, eta: 0.12,
    shock_on: true, shock_year: 15, shock_mag: 0.15,
  },
  aggressive: {
    label: 'Aggressive Accommodation',
    desc: 'Sustained low rates, high financialisation. QE as default policy. The trajectory if current trends intensify.',
    alpha: 0.78, beta: 0.22, gamma: 0.025, delta: 0.02, epsilon: 0.35, eta: 0.18,
    shock_on: true, shock_year: 12, shock_mag: 0.20,
  },
  industrial: {
    label: 'Industrial Policy Revival',
    desc: 'Deliberate rebalancing toward real capital via fiscal policy, but within the existing monetary mandate. Partial correction.',
    alpha: 0.50, beta: 0.50, gamma: 0.015, delta: 0.012, epsilon: 0.25, eta: 0.08,
    shock_on: true, shock_year: 18, shock_mag: 0.12,
  },
  crisis: {
    label: 'Reserve Currency Stress',
    desc: 'Advanced financialisation meets geopolitical supply shock. The scenario where the trap springs.',
    alpha: 0.75, beta: 0.25, gamma: 0.03, delta: 0.025, epsilon: 0.4, eta: 0.15,
    shock_on: true, shock_year: 10, shock_mag: 0.25,
  },
};

// ============================================================
// SIMULATION
// ============================================================
function simulate(params) {
  const p = { ...DEFAULTS, ...params };
  const Y = p.years;

  // Two runs: current mandate and revised mandate
  const current = runMandate(p, false);
  const revised = runMandate(p, true);

  return { current, revised, params: p };
}

function runMandate(p, isRevised) {
  const Y = p.years;
  const w_kr = isRevised ? p.rev_w_kr : p.w_kr;
  const w_s = isRevised ? p.rev_w_s : p.w_s;

  // State arrays
  const K_f = [p.K_f_0];
  const K_r = [p.K_r_0];
  const S = [p.S_0];
  const R = [p.R_0];
  const rates = [p.r_neutral];
  const pi = [p.pi_star];
  const u = [p.u_star];
  const ratio = [p.K_r_0 / p.K_f_0];
  const gdp = [100];
  const investment_f = [0];
  const investment_r = [0];

  for (let t = 1; t <= Y; t++) {
    const prevKf = K_f[t-1];
    const prevKr = K_r[t-1];
    const prevS = S[t-1];
    const prevR = R[t-1];
    const prevRate = rates[t-1];
    const prevGdp = gdp[t-1];

    // Endogenous macro dynamics
    // Inflation: base + demand pressure from financial growth - supply constraint from K_r decline
    const kfGrowth = t > 1 ? (K_f[t-1] - K_f[t-2]) / K_f[t-2] : 0;
    const krRatio = prevKr / p.K_r_0; // How much real capital has declined from start
    const supplyConstraint = Math.max(0, (1 - krRatio) * 3); // Thinning supply pushes inflation
    const newPi = p.pi_star + kfGrowth * 2 + supplyConstraint + (Math.random() - 0.5) * 0.4;

    // Unemployment: base + adjustment for real capital health
    const krHealth = prevKr / p.K_r_0;
    const newU = p.u_star + (1 - krHealth) * 4 + (Math.random() - 0.5) * 0.3;

    // ---- POLICY REACTION FUNCTION ----
    // Central bank sets rate to minimise its loss function
    // Current: L = (pi - pi*)^2 + w_u*(u - u*)^2
    // Revised: L = (pi - pi*)^2 + w_u*(u - u*)^2 + w_kr*(ratio - ratio*)^2 + w_s*(dS - s*)^2

    // Taylor-type rule: rate responds to inflation gap and output gap
    let optRate = p.r_neutral + 1.5 * (newPi - p.pi_star) - 0.5 * (newU - p.u_star);

    // Revised mandate adjustment: if K_r/K_f ratio is declining, resist rate cuts
    if (isRevised) {
      const currentRatio = prevKr / Math.max(prevKf, 1);
      const targetRatio = 0.8; // Target K_r/K_f ratio
      const ratioGap = targetRatio - currentRatio;
      optRate += w_kr * ratioGap * 5; // Push rates up when ratio is low

      // Substrate term: if substrate declining, resist accommodation
      const sDelta = t > 1 ? (prevS - S[t-2]) / Math.max(S[t-2], 1) : 0;
      if (sDelta < 0) {
        optRate += w_s * Math.abs(sDelta) * 10;
      }
    }

    // Rate floor and ceiling
    const newRate = Math.max(-0.5, Math.min(8, optRate));

    // ---- CAPITAL ALLOCATION ----
    // Low rates push more capital to financial assets
    const rateEffect = Math.max(0, (p.r_neutral - newRate) / p.r_neutral);
    const effAlpha = Math.min(0.95, p.alpha + p.eta * rateEffect); // Financial share increases with low rates
    const effBeta = 1 - effAlpha;

    // Total investment is a function of GDP and rates
    const totalInvestment = prevGdp * 0.22 * (1 + rateEffect * 0.3);
    const invF = totalInvestment * effAlpha;
    const invR = totalInvestment * effBeta;

    // ---- STATE EVOLUTION ----
    // Financial capital: grows with investment, compounds
    let newKf = prevKf * (1 + 0.03) + invF * 0.15; // Base appreciation + new investment effect

    // Real capital: investment minus depreciation
    let newKr = prevKr + invR * 0.12 - prevKr * p.gamma;

    // External shock
    if (p.shock_on && t === p.shock_year) {
      const absorption = isRevised ? 0.6 : 1.0; // Revised mandate absorbs shock better due to deeper K_r
      const krShock = p.shock_mag * absorption;
      newKr *= (1 - krShock);
      // Financial contagion depends on K_r health
      const contagion = (1 - prevKr / p.K_r_0) * 0.5; // Weaker K_r = more financial contagion
      newKf *= (1 - krShock * 0.3 - contagion * 0.2);
    }

    // Substrate health
    // Degrades naturally, degrades faster when K_r declines, recovers slightly when K_r grows
    const krChange = (newKr - prevKr) / Math.max(prevKr, 1);
    let newS = prevS * (1 - p.delta);
    if (krChange < 0) {
      newS += krChange * p.epsilon * prevS; // K_r decline hurts substrate
    } else {
      newS += krChange * p.epsilon * 0.3 * prevS; // K_r growth helps substrate (less)
    }
    // Substrate also feeds back: low substrate makes everything harder
    if (prevS < 60) {
      newS -= (60 - prevS) * 0.003; // Accelerating degradation below threshold
    }
    newS = Math.max(0, Math.min(120, newS));

    // Reserve credibility
    // Function of K_r/K_f ratio and substrate health
    const newRatio = newKr / Math.max(newKf, 1);
    const ratioScore = Math.min(1, newRatio / 0.8); // 0.8 is "healthy" ratio
    const subScore = Math.min(1, newS / 80);
    let newR = (ratioScore * 0.6 + subScore * 0.4) * 100;

    // Credibility is sticky upward but can drop fast
    if (newR < prevR) {
      newR = prevR * 0.97 + newR * 0.03; // Slow erosion normally
      if (newR < 60 && prevR > 60) {
        newR = prevR - 8; // Threshold crossing = abrupt adjustment
      }
    } else {
      newR = prevR * 0.95 + newR * 0.05; // Slow recovery
    }
    newR = Math.max(0, Math.min(100, newR));

    // GDP: function of real capital, substrate, and financial conditions
    const newGdp = prevGdp * (1 + p.growth_base/100 + krChange * 0.3 - Math.max(0, (80 - newS)/80) * 0.01);

    // Store
    K_f.push(newKf);
    K_r.push(newKr);
    S.push(newS);
    R.push(newR);
    rates.push(newRate);
    pi.push(newPi);
    u.push(Math.max(2, newU));
    ratio.push(newRatio);
    gdp.push(newGdp);
    investment_f.push(invF);
    investment_r.push(invR);
  }

  return { K_f, K_r, S, R, rates, pi, u, ratio, gdp, investment_f, investment_r };
}

// ============================================================
// HOLONIC CASCADE
// Compute how national-level K_r decline transmits through levels
// ============================================================
function computeHolonic(run, params) {
  const p = { ...DEFAULTS, ...params };
  const Y = p.years;
  const levels = ['Global Reserve\nSystem', 'Bloc Trade\nArchitecture', 'National\nIndustrial Base', 'State/Regional\nFiscal Capacity', 'Community\nEconomic Health', 'Family\nFinancial Security', 'Individual\nAdaptive Capacity'];

  // National is the driver (level 2, zero-indexed)
  // Cascade downward with lag and attenuation
  // Propagate upward with lag and amplification

  const health = [];
  for (let l = 0; l < 7; l++) health.push([100]);

  for (let t = 1; t <= Y; t++) {
    const krHealth = (run.K_r[t] / p.K_r_0) * 100;
    const sHealth = run.S[t];
    const rHealth = run.R[t];

    // National industrial base tracks K_r directly
    const national = krHealth;

    // Downward cascade (with lag)
    const lagD = (l) => Math.max(0, t - l * 2); // 2-year lag per level
    const stateReg = national * 0.85 + sHealth * 0.15;
    const community = t > 2 ? health[3][lagD(1)] * 0.8 + sHealth * 0.2 : stateReg * 0.9;
    const family = t > 4 ? health[4][lagD(2)] * 0.75 + 25 : community * 0.85 + 15;
    const individual = t > 6 ? health[5][lagD(3)] * 0.7 + 30 : family * 0.8 + 20;

    // Upward cascade
    const bloc = national * 0.7 + rHealth * 0.3;
    const global = bloc * 0.6 + rHealth * 0.4;

    health[0].push(Math.max(0, Math.min(100, global)));
    health[1].push(Math.max(0, Math.min(100, bloc)));
    health[2].push(Math.max(0, Math.min(100, national)));
    health[3].push(Math.max(0, Math.min(100, stateReg)));
    health[4].push(Math.max(0, Math.min(100, community)));
    health[5].push(Math.max(0, Math.min(100, family)));
    health[6].push(Math.max(0, Math.min(100, individual)));
  }

  return { levels, health };
}

// ============================================================
// SHOCK SENSITIVITY
// Run the same scenario with shock at different years
// ============================================================
function shockSensitivity(params) {
  const results = [];
  const years = [5, 10, 15, 20, 25];
  for (const sy of years) {
    const p = { ...params, shock_year: sy, shock_on: true };
    const run = runMandate(p, false);
    // Measure: how much does K_r drop, how much does R drop, recovery time
    const preKr = run.K_r[sy - 1];
    const postKr = run.K_r[Math.min(sy + 1, p.years || 30)];
    const krDrop = ((preKr - postKr) / preKr) * 100;

    const preR = run.R[sy - 1];
    let minR = preR;
    for (let t = sy; t <= Math.min(sy + 5, p.years || 30); t++) {
      if (run.R[t] < minR) minR = run.R[t];
    }
    const rDrop = preR - minR;

    const krAtShock = run.K_r[sy - 1] / (params.K_r_0 || 100);

    results.push({ year: sy, krDrop, rDrop, krAtShock, preR, minR });
  }
  return results;
}

return { DEFAULTS, PRESETS, simulate, computeHolonic, shockSensitivity };

})();
