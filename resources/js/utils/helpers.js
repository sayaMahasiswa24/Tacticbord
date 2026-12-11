import { ROLE_MASTER, ROLE_PHASE_MOVEMENT, WT } from '../data/tacticData';

const ROLE_MAP = new Map(ROLE_MASTER.map(r => [r.id, r]));
const PHASE_MOVEMENT_MAP = new Map(
  (ROLE_PHASE_MOVEMENT || []).map(x => [`${x.role_id}:${x.phase}`, x])
);

export const DUTY_MODIFIERS = {
  defend:  { depthOffset: -0.06, widthMult: 0.94, label: 'Defend',  short: 'D', color: '#38bdf8' },
  support: { depthOffset: 0,     widthMult: 1,    label: 'Support', short: 'S', color: '#4ade80' },
  attack:  { depthOffset: 0.06,  widthMult: 1.04, label: 'Attack',  short: 'A', color: '#f59e0b' },
};

export const PLAYER_INSTRUCTIONS = {
  hold:   { id: 'hold',   label: 'Tahan Posisi', short: 'HLD' },
  invert: { id: 'invert', label: 'Masuk Tengah', short: 'INV' },
  wider:  { id: 'wider',  label: 'Melebar',      short: 'WID' },
  roam:   { id: 'roam',   label: 'Bebas Ruang',  short: 'ROM' },
};

const clampPitch = (v) => Math.max(0.04, Math.min(0.96, v));

export function normalizeStyleModifier(styleModifier) {
  if (!styleModifier) return null;
  return {
    widthMult: styleModifier.widthMult ?? styleModifier.width_mult ?? 1,
    depthMult: styleModifier.depthMult ?? styleModifier.depth_mult ?? 1,
    tempoMult: styleModifier.tempoMult ?? styleModifier.tempo_mult ?? 1,
    pressBoost: styleModifier.pressBoost ?? styleModifier.press_boost ?? 0,
  };
}

export function getRole(roleId, playerRoles = null) {
  if (!roleId) return null;
  if (playerRoles && playerRoles[roleId]) return playerRoles[roleId];
  return ROLE_MAP.get(roleId) || null;
}

export function rolesForPlayer(player, playerRoles = null) {
  const posType = player.posType;
  const list = playerRoles && Object.keys(playerRoles).length > 0
    ? Object.values(playerRoles)
    : ROLE_MASTER;
  return list.filter(r => {
    if (posType === 'FB') {
      return r.posType === 'FB' || r.posType === 'WB';
    }
    if (posType === 'W') {
      if (r.posType !== 'W') return false;
      if (player.y > 0.5) {
        if (['raumdeuter', 'wide_target_forward', 'inside_forward'].includes(r.id)) {
          return false;
        }
      }
      return true;
    }
    return r.posType === posType;
  });
}

export function lighten(h) {
  const r = parseInt(h.slice(1,3),16), g = parseInt(h.slice(3,5),16), b = parseInt(h.slice(5,7),16);
  return `rgb(${Math.min(255,r+40)},${Math.min(255,g+40)},${Math.min(255,b+40)})`;
}

export function ease(t, fn) {
  t = Math.max(0, Math.min(1, t));
  if(fn === 'linear') return t;
  if(fn === 'ease-out') return 1 - Math.pow(1-t, 2);
  return t < .5 ? 2*t*t : 1 - Math.pow(-2*t+2, 2)/2;
}

export function detectPosType(rx, ry, curPosType) {
  if(curPosType === 'GK') return { posType:'GK', side:'center' };
  const L = rx < WT, R = rx > (1-WT);
  const side = L ? 'left' : R ? 'right' : 'center';
  if(ry < 0.28) return { posType: (L||R) ? 'W' : 'CF', side };
  if(ry < 0.44) return { posType: (L||R) ? 'W' : 'AM', side };
  if(ry < 0.58) return { posType: 'CM', side };
  if(ry < 0.72) return { posType: (L||R) ? 'WB' : 'DM', side };
  if(ry < 0.88) return { posType: (L||R) ? 'FB' : 'CB', side };
  return { posType:'CB', side:'center' };
}

export function widthToX(width, side) {
  if(side === 'left')  return 0.50 - width * 0.45;
  if(side === 'right') return 0.50 + width * 0.45;
  return 0.50;
}

export function depthToY(depth) {
  return 0.90 - depth * 0.85;
}

function resolveWaypointXY(wp, side) {
  let x;
  if (side === 'left') {
    x = wp.lateral_bias;
  } else if (side === 'right') {
    x = 1.0 - wp.lateral_bias;
  } else {
    x = 0.5;
  }
  return { x, y: wp.vertical_bias };
}

export function computeWaypointPath(player, phaseData) {
  if (!phaseData || !phaseData.waypoints || phaseData.waypoints.length === 0) return null;
  const side = player.side;
  let totalRatio = 0;
  const segments = phaseData.waypoints.map(wp => {
    const { x, y } = resolveWaypointXY(wp, side);
    totalRatio += (wp.ratio || 1);
    return { x, y, easing: wp.easing || 'ease-in-out', ratio: wp.ratio || 1 };
  });
  return segments.map(s => ({ ...s, ratio: s.ratio / totalRatio }));
}

function fallbackTargetFromTraits(role, side, phase) {
  let delay = 0.15, duration = 0.85, easing = 'ease-in-out';
  let width = role.width;
  let depth = role.depth;

  if (phase === 'possession') {
    if (role.dropsDeep) { depth = Math.max(0.15, depth - 0.30); delay = 0.30; duration = 0.95; }
    if (role.overlap === 'overlap') { width = Math.min(1, width + 0.08); delay = 0.25; duration = 1.05; easing = 'ease-out'; }
    if (role.overlap === 'underlap') { width = Math.max(0, width - 0.15); delay = 0.25; duration = 0.95; }
    if (role.attackingRun && !role.dropsDeep) depth = Math.min(1, depth + 0.05);
  } else if (phase === 'transition_pos') {
    if (role.attackingRun) { depth = Math.min(1, depth + 0.12); delay = 0.05; duration = 0.45; easing = 'linear'; }
    else if (role.pressing === 'hold') { delay = 0; duration = 0.3; easing = 'linear'; }
    else { delay = 0.15; duration = 0.55; easing = 'ease-out'; }
    if (role.overlap === 'overlap') width = Math.min(1, width + 0.05);
  } else if (phase === 'transition_neg') {
    if (role.pressing === 'immediate') { depth = Math.min(1, depth + 0.05); delay = 0; duration = 0.35; easing = 'linear'; }
    else if (role.pressing === 'delayed') { depth = Math.max(0, depth - 0.05); delay = 0.15; duration = 0.55; easing = 'linear'; }
    else { delay = 0; duration = 0.3; easing = 'linear'; }
  } else if (phase === 'defense') {
    width = width * 0.55;
    depth = Math.max(0, depth - 0.45);
    delay = 0.1; duration = 0.9;
    if (role.fillsSpace) depth = Math.max(0, depth - 0.05);
  }

  return {
    x: widthToX(Math.max(0, Math.min(1, width)), side),
    y: depthToY(Math.max(0, Math.min(1, depth))),
    delay, duration, easing,
  };
}

export function computePlayerTarget(player, role, phase, styleModifier, options = {}) {
  const normMod = normalizeStyleModifier(styleModifier);
  const phaseData = role ? PHASE_MOVEMENT_MAP.get(`${role.id}:${phase}`) : null;
  const pressShift = (phase === 'transition_neg' || phase === 'defense') && normMod?.pressBoost
    ? normMod.pressBoost * 0.70
    : 0;

  if (options.phasePin && typeof options.phasePin.x === 'number' && typeof options.phasePin.y === 'number') {
    const duration = (phaseData ? phaseData.move_duration_sec : 0.65) * (normMod?.tempoMult ?? 1);
    return {
      x: clampPitch(options.phasePin.x),
      y: clampPitch(options.phasePin.y),
      delay: 0.05,
      duration,
      easing: 'ease-out',
      waypoints: null,
    };
  }

  if (!role || player.posType === 'GK') {
    let y = 0.91;
    if (role) {
      if (phaseData) {
        y = phaseData.vertical_bias;
      } else {
        if (role.id === 'sweeper_keeper') y = phase === 'defense' ? 0.86 : 0.80;
        if (role.id === 'ball_playing_gk') y = phase === 'possession' ? 0.82 : 0.89;
      }
    }
    if (phase === 'transition_neg') y = 0.90;
    if (pressShift) y -= pressShift * 0.35;
    if (normMod) y = 0.90 - (0.90 - y) * normMod.depthMult;
    const duration = (phaseData ? phaseData.move_duration_sec : 0.5) * (normMod?.tempoMult ?? 1);
    const delay = (phaseData ? phaseData.start_delay_sec : 0) * (normMod?.tempoMult ?? 1);
    const easing = phaseData ? phaseData.easing : 'ease-in-out';
    return { x: 0.50, y: clampPitch(y), delay, duration, easing, waypoints: null };
  }

  const side = player.side;
  const dutyMod = DUTY_MODIFIERS[options.duty] || DUTY_MODIFIERS.support;
  let x, y, delay, duration, easing;
  let waypoints = phaseData ? computeWaypointPath(player, phaseData) : null;

  if (phaseData) {
    y = (player.y * 0.15) + (phaseData.vertical_bias * 0.85);
    const targetX = side === 'left' ? phaseData.lateral_bias : side === 'right' ? 1.0 - phaseData.lateral_bias : 0.5;
    x = (player.x * 0.35) + (targetX * 0.65);
    delay = phaseData.start_delay_sec;
    duration = phaseData.move_duration_sec;
    easing = phaseData.easing;
  } else {
    ({ x, y, delay, duration, easing } = fallbackTargetFromTraits(role, side, phase));
  }

  // Apply role duty offset & defensive pressing boost uniformly across all roles
  if (phase === 'possession' || phase === 'transition_pos') {
    y -= dutyMod.depthOffset;
  } else if (dutyMod.depthOffset < 0) {
    y -= dutyMod.depthOffset * 0.5;
  }
  x = 0.50 + (x - 0.50) * dutyMod.widthMult;
  if (pressShift) y -= pressShift;

  // Ball-side horizontal compactness & weak-side support shift
  if (options.ball && typeof options.ball.x === 'number') {
    const dxBall = options.ball.x - 0.5;
    const shiftFactor = (phase === 'defense' || phase === 'transition_neg') ? 0.16 : 0.08;
    x += dxBall * shiftFactor;
  }

  // Individual FM24 tactical instructions override phase shape
  const instr = Array.isArray(options.instructions) ? options.instructions : [];
  const isPossPhase = phase === 'possession' || phase === 'transition_pos';
  if (instr.length > 0 && isPossPhase) {
    if (instr.includes('hold')) {
      y = Math.max(y, Math.max(0.68, (player.y ?? 0.75) - 0.05));
      waypoints = null;
    }
    if (instr.includes('invert') && phase === 'possession') {
      const targetHalf = player.x < 0.45 ? 0.33 : player.x > 0.55 ? 0.67 : 0.50;
      x = x * 0.35 + targetHalf * 0.65;
      waypoints = null;
    }
    if (instr.includes('wider') && phase === 'possession') {
      const targetWing = player.x <= 0.5 ? 0.08 : 0.92;
      x = x * 0.35 + targetWing * 0.65;
      waypoints = null;
    }
    if (instr.includes('roam')) {
      y -= 0.05;
      if (player.x < 0.45) x += 0.05;
      else if (player.x > 0.55) x -= 0.05;
    }
  }

  if (normMod) {
    x = 0.50 + (x - 0.50) * normMod.widthMult;
    y = 0.90 - (0.90 - y) * normMod.depthMult;
    if (waypoints) {
      waypoints = waypoints.map(wp => ({
        ...wp,
        y: clampPitch(0.90 - (0.90 - wp.y - pressShift) * normMod.depthMult),
        x: clampPitch(0.50 + (wp.x - 0.50) * normMod.widthMult),
      }));
    }
    duration = duration * normMod.tempoMult;
    delay = delay * normMod.tempoMult;
  } else if (waypoints) {
    waypoints = waypoints.map(wp => ({
      ...wp,
      x: clampPitch(wp.x),
      y: clampPitch(wp.y - pressShift),
    }));
  }

  return { x: clampPitch(x), y: clampPitch(y), delay, duration, easing, waypoints };
}

export function isPassLaneBlocked(ax, ay, bx, by, blockers, radius = 18) {
  if (!blockers || blockers.length === 0) return false;
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1) return false;

  for (const b of blockers) {
    const t = Math.max(0, Math.min(1, ((b.cx - ax) * abx + (b.cy - ay) * aby) / lenSq));
    const closestX = ax + t * abx;
    const closestY = ay + t * aby;
    if (Math.hypot(b.cx - closestX, b.cy - closestY) < radius) {
      return true;
    }
  }
  return false;
}

export function detectFormationCode(players) {
  const outfield = (players || []).filter(p => p.posType !== 'GK');
  if (outfield.length === 0) return 'Custom';
  const sorted = [...outfield].sort((a, b) => b.y - a.y);
  const lines = [];
  for (const p of sorted) {
    const last = lines[lines.length - 1];
    if (!last || Math.abs(last.anchorY - p.y) > 0.125) {
      lines.push({ anchorY: p.y, sumY: p.y, count: 1 });
    } else {
      last.count += 1;
      last.sumY += p.y;
      last.anchorY = last.sumY / last.count;
    }
  }
  return lines.map(l => l.count).join('-');
}

export function analyzeTacticalShape(
  players,
  assignedRoles = {},
  roleDuties = {},
  playerInstructions = {},
  phase = null
) {
  const outfield = (players || []).filter(p => p.posType !== 'GK');
  if (outfield.length === 0) {
    return { restDefenseCount: 0, leftCount: 0, rightCount: 0, lineGapM: 0, warnings: [] };
  }

  let restDefenseCount = 0;
  let leftCount = 0;
  let rightCount = 0;
  let minY = 1;
  let maxY = 0;

  for (const p of outfield) {
    const duty = roleDuties[p.id] || 'support';
    const instr = playerInstructions[p.id] || [];
    const roleId = assignedRoles[p.id];
    const staysBack =
      instr.includes('hold') ||
      duty === 'defend' ||
      (p.y >= 0.72 && roleId !== 'libero' && duty !== 'attack') ||
      (p.posType === 'DM' && duty !== 'attack' && !instr.includes('roam'));

    if (staysBack) restDefenseCount += 1;
    if (p.x < 0.26) leftCount += 1;
    if (p.x > 0.74) rightCount += 1;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const lineGapM = Math.round((maxY - minY) * 105);
  const warnings = [];
  if (restDefenseCount < 3) warnings.push(`Rest defence tipis (${restDefenseCount}/3+ bertahan)`);
  if (leftCount === 0) warnings.push('Flank kiri terbuka tanpa lebar');
  if (rightCount === 0) warnings.push('Flank kanan terbuka tanpa lebar');
  if (phase !== null && lineGapM > 46) warnings.push(`Jarak antar-lini renggang (${lineGapM}m)`);

  return { restDefenseCount, leftCount, rightCount, lineGapM, warnings };
}
