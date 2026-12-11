import { useState, useRef, useCallback, useEffect } from 'react';
import { getRole, computePlayerTarget, ease, normalizeStyleModifier } from '../utils/helpers';
import { STYLE_PRESETS, FORMATIONS } from '../data/tacticData';
import { getAdaptiveEnemy } from '../utils/matchupEngine';

const EMPTY_OPTIONS = {};
const CYCLE_PHASES = ['possession', 'transition_neg', 'defense', 'transition_pos'];

const getKickoffY = (posType) => {
  switch (posType) {
    case 'CF': return 0.52;
    case 'W':
    case 'AM': return 0.58;
    case 'CM': return 0.68;
    case 'DM': return 0.74;
    case 'FB':
    case 'WB':
    case 'CB': return 0.85;
    case 'GK': return 0.94;
    default: return 0.7;
  }
};

function sampleWaypointPath(d, elapsed) {
  const pts = d.waypoints;
  const breakpoints = [0];
  pts.forEach(wp => breakpoints.push(breakpoints[breakpoints.length - 1] + wp.ratio));

  let segIdx = pts.length - 1;
  for (let i = 0; i < pts.length; i++) {
    if (elapsed <= breakpoints[i + 1]) { segIdx = i; break; }
  }

  const segStart = breakpoints[segIdx];
  const segEnd = breakpoints[segIdx + 1];
  const segProgress = segEnd > segStart ? (elapsed - segStart) / (segEnd - segStart) : 1;
  const et = ease(Math.max(0, Math.min(1, segProgress)), pts[segIdx].easing || 'ease-in-out');

  const fromX = segIdx === 0 ? d.sx : pts[segIdx - 1].x;
  const fromY = segIdx === 0 ? d.sy : pts[segIdx - 1].y;
  const toX = pts[segIdx].x;
  const toY = pts[segIdx].y;

  return {
    cx: fromX + (toX - fromX) * et,
    cy: fromY + (toY - fromY) * et,
  };
}

function appendFinalWaypoint(canvasWaypoints, targetX, targetY, easing) {
  if (!canvasWaypoints || canvasWaypoints.length === 0) return canvasWaypoints;
  const lastWp = canvasWaypoints[canvasWaypoints.length - 1];
  if (Math.abs(lastWp.x - targetX) > 1 || Math.abs(lastWp.y - targetY) > 1) {
    const extended = [...canvasWaypoints, { x: targetX, y: targetY, easing, ratio: 0.05 }];
    const sum = extended.reduce((acc, wp) => acc + wp.ratio, 0);
    return extended.map(wp => ({ ...wp, ratio: wp.ratio / sum }));
  }
  return canvasWaypoints;
}

function stepEntityPosition(entity, d, elapsedSec) {
  if (!d) return { next: entity, running: false };
  const prog = d.dr <= 0 ? 1 : Math.max(0, Math.min(1, (elapsedSec - d.dl) / d.dr));
  const stillRunning = prog < 1;

  if (d.waypoints && d.waypoints.length > 0) {
    const pos = sampleWaypointPath(d, prog);
    return { next: { ...entity, cx: pos.cx, cy: pos.cy }, running: stillRunning };
  }
  const eased = ease(prog, d.e);
  return {
    next: {
      ...entity,
      cx: d.sx + (d.tx - d.sx) * eased,
      cy: d.sy + (d.ty - d.sy) * eased,
    },
    running: stillRunning,
  };
}

export const useSimulation = (
  players, setPlayers, enemies, setEnemies,
  assignedRoles, activeStyleId, simSpd, renderPitch, curFId,
  options = EMPTY_OPTIONS
) => {
  const {
    activePresets = null,
    activeFormations = null,
    playerRoles = null,
    enemyFId = null,
    roleDuties = null,
    teamModifiers = null,
    ball = null,
    playerInstructions = null,
    phasePins = null,
    enemyPins = null,
    showEnemyInBase = false,
  } = options;

  const [phase, setPhase] = useState(null);
  const [trajectories, setTrajectories] = useState({});
  const [isCycling, setIsCycling] = useState(false);

  const animRef = useRef({ pAnim: {}, eAnim: {}, running: false, start: null, rafId: null, curPlayers: [], curEnemies: [] });
  const renderPitchRef = useRef(renderPitch);
  const basePlayersRef = useRef(null);
  const cycleTimerRef = useRef(null);
  const triggerPhaseRef = useRef(null);

  useEffect(() => {
    renderPitchRef.current = renderPitch;
  }, [renderPitch]);

  // Snapshot base formation positions whenever idle (Base Shape)
  useEffect(() => {
    if (phase === null) {
      basePlayersRef.current = players.map(p => ({ ...p }));
    }
  }, [phase, players]);

  const clearCycleTimer = useCallback(() => {
    if (cycleTimerRef.current) {
      clearTimeout(cycleTimerRef.current);
      cycleTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    if (animRef.current.rafId) {
      cancelAnimationFrame(animRef.current.rafId);
      animRef.current.rafId = null;
    }
    clearCycleTimer();
  }, [clearCycleTimer]);

  const startLoop = useCallback(() => {
    if (animRef.current.rafId) return;
    const loop = (time) => {
      animRef.current.rafId = null;
      let need = false;
      if (animRef.current.running) {
        if (animRef.current.start === null) animRef.current.start = time;
        const el = (time - animRef.current.start) / 1000;
        let done = true;

        const nextPlayers = (animRef.current.curPlayers || []).map(p => {
          const { next, running } = stepEntityPosition(p, animRef.current.pAnim[p.id], el);
          if (running) done = false;
          return next;
        });

        const nextEnemies = (animRef.current.curEnemies || []).map(ep => {
          const { next, running } = stepEntityPosition(ep, animRef.current.eAnim[ep.id], el);
          if (running) done = false;
          return next;
        });

        animRef.current.curPlayers = nextPlayers;
        animRef.current.curEnemies = nextEnemies;
        setPlayers(nextPlayers);
        setEnemies(nextEnemies);
        if (done) animRef.current.running = false; else need = true;
      } else {
        renderPitchRef.current?.();
      }
      if (need) animRef.current.rafId = requestAnimationFrame(loop);
    };
    animRef.current.rafId = requestAnimationFrame(loop);
  }, [setPlayers, setEnemies]);

  const runPhase = useCallback((ph, gx, gy) => {
    setPhase(ph);
    const presetsRegistry = activePresets || STYLE_PRESETS;
    const formationsRegistry = activeFormations || FORMATIONS;
    const rawPresetMod = activeStyleId
      ? (presetsRegistry[activeStyleId]?.modifiers || presetsRegistry[activeStyleId]?.parameters)
      : null;
    const normPreset = normalizeStyleModifier(rawPresetMod);
    const styleMod = (normPreset || teamModifiers)
      ? {
          widthMult: (normPreset?.widthMult ?? 1) * (teamModifiers?.widthMult ?? 1),
          depthMult: (normPreset?.depthMult ?? 1) * (teamModifiers?.depthMult ?? 1),
          tempoMult: normPreset?.tempoMult ?? 1,
          pressBoost: normPreset?.pressBoost ?? 0,
        }
      : null;

    const pAnim = {};
    const eAnim = {};
    const newTrajectories = {};

    let enemyPhase = 'defense';
    if (ph === 'defense') enemyPhase = 'possession';
    if (ph === 'transition_pos') enemyPhase = 'transition_neg';
    if (ph === 'transition_neg') enemyPhase = 'transition_pos';

    const { enemyPlayers, enemyRoles } = getAdaptiveEnemy(
      curFId,
      assignedRoles,
      formationsRegistry,
      enemyFId,
      playerRoles
    );

    const nextPlayers = players.map(p => {
      const r = getRole(assignedRoles[p.id], playerRoles);
      const t = computePlayerTarget(p, r, ph, styleMod, {
        duty: roleDuties?.[p.id] || 'support',
        ball,
        instructions: playerInstructions?.[p.id] || null,
        phasePin: phasePins?.[ph]?.[p.id] || null,
      });
      const startX = p.cx !== undefined ? p.cx : gx(p.x);
      const startY = p.cy !== undefined ? p.cy : gy(p.y);
      const targetX = gx(t.x);
      const targetY = gy(t.y);

      let canvasWaypoints = t.waypoints?.length > 0
        ? t.waypoints.map(wp => ({ x: gx(wp.x), y: gy(wp.y), easing: wp.easing, ratio: wp.ratio }))
        : null;
      canvasWaypoints = appendFinalWaypoint(canvasWaypoints, targetX, targetY, t.easing);

      pAnim[p.id] = {
        sx: startX, sy: startY,
        tx: targetX, ty: targetY,
        dl: t.delay / simSpd, dr: t.duration / simSpd, e: t.easing,
        waypoints: canvasWaypoints,
      };

      newTrajectories[p.id] = canvasWaypoints && canvasWaypoints.length > 0
        ? { startX, startY, waypoints: canvasWaypoints, finalX: targetX, finalY: targetY }
        : { startX, startY, waypoints: [{ x: targetX, y: targetY, easing: t.easing, ratio: 1 }], finalX: targetX, finalY: targetY, simple: true };

      return { ...p, cx: startX, cy: startY };
    });

    const enemyBall = ball ? { x: 1 - ball.x, y: 1 - ball.y } : null;
    const nextEnemies = enemyPlayers.map(ep => {
      const enemyRoleObj = getRole(enemyRoles[ep.id], playerRoles);
      const basePin = enemyPins?.base?.[ep.id];
      const activePhasePin = enemyPins?.[ph]?.[ep.id];
      // ep already holds formation-space side; un-mirror only x/y without inverting side
      const dummyP = {
        ...ep,
        x: 1 - (basePin?.x ?? ep.x),
        y: 1 - (basePin?.y ?? ep.y),
      };
      const t = activePhasePin
        ? { x: 1 - activePhasePin.x, y: 1 - activePhasePin.y, delay: 0.05, duration: 0.65 / simSpd, easing: 'ease-out', waypoints: null }
        : computePlayerTarget(dummyP, enemyRoleObj, enemyPhase, null, { ball: enemyBall });
      const prevE = enemies.find(e => e.id === ep.id);
      const startX = (phase !== null && prevE && prevE.cx !== undefined)
        ? prevE.cx
        : (showEnemyInBase && prevE && prevE.cx !== undefined)
          ? prevE.cx
          : gx(basePin?.x ?? ep.x);
      const startY = (phase !== null && prevE && prevE.cy !== undefined)
        ? prevE.cy
        : (showEnemyInBase && prevE && prevE.cy !== undefined)
          ? prevE.cy
          : gy(phase === null ? ep.y : (1 - getKickoffY(ep.posType)));
      const targetX = gx(1 - t.x);
      const targetY = gy(1 - t.y);

      let canvasWaypoints = t.waypoints?.length > 0
        ? t.waypoints.map(wp => ({ x: gx(1 - wp.x), y: gy(1 - wp.y), easing: wp.easing, ratio: wp.ratio }))
        : null;
      canvasWaypoints = appendFinalWaypoint(canvasWaypoints, targetX, targetY, t.easing);

      eAnim[ep.id] = {
        sx: startX, sy: startY,
        tx: targetX, ty: targetY,
        dl: t.delay / simSpd, dr: t.duration / simSpd, e: t.easing,
        waypoints: canvasWaypoints,
      };
      return { ...ep, cx: startX, cy: startY };
    });

    setTrajectories(newTrajectories);
    setPlayers(nextPlayers);
    setEnemies(nextEnemies);
    animRef.current.pAnim = pAnim;
    animRef.current.eAnim = eAnim;
    animRef.current.curPlayers = nextPlayers;
    animRef.current.curEnemies = nextEnemies;
    animRef.current.start = null;
    animRef.current.running = true;
    startLoop();
  }, [
    players, enemies, phase, assignedRoles, activeStyleId, simSpd, startLoop, curFId,
    setPlayers, setEnemies, activePresets, activeFormations, playerRoles, enemyFId,
    roleDuties, teamModifiers, ball, playerInstructions, phasePins, enemyPins, showEnemyInBase
  ]);

  useEffect(() => {
    triggerPhaseRef.current = runPhase;
  }, [runPhase]);

  const triggerPhase = useCallback((ph, gx, gy) => {
    clearCycleTimer();
    setIsCycling(false);
    runPhase(ph, gx, gy);
  }, [clearCycleTimer, runPhase]);

  const stopSim = useCallback(() => {
    clearCycleTimer();
    setIsCycling(false);
    animRef.current.running = false;
    if (animRef.current.rafId) {
      cancelAnimationFrame(animRef.current.rafId);
      animRef.current.rafId = null;
    }
    setPhase(null);
    setEnemies([]);
    setTrajectories({});
    renderPitchRef.current?.();
  }, [clearCycleTimer, setEnemies]);

  const spawnPreviewEnemies = useCallback((gx, gy, overrideEnemyFId = undefined) => {
    const formationsRegistry = activeFormations || FORMATIONS;
    const targetEnemyId = overrideEnemyFId !== undefined ? overrideEnemyFId : enemyFId;
    const { enemyPlayers } = getAdaptiveEnemy(curFId, assignedRoles, formationsRegistry, targetEnemyId || null, playerRoles);
    setEnemies(enemyPlayers.map(ep => {
      const pin = enemyPins?.base?.[ep.id];
      const x = pin?.x ?? ep.x;
      const y = pin?.y ?? ep.y;
      return { ...ep, x, y, cx: gx(x), cy: gy(y) };
    }));
  }, [activeFormations, curFId, assignedRoles, enemyFId, playerRoles, enemyPins, setEnemies]);

  const resetToBaseShape = useCallback((gx, gy) => {
    clearCycleTimer();
    setIsCycling(false);
    animRef.current.running = false;
    if (animRef.current.rafId) {
      cancelAnimationFrame(animRef.current.rafId);
      animRef.current.rafId = null;
    }
    setPhase(null);
    if (showEnemyInBase) {
      spawnPreviewEnemies(gx, gy);
    } else {
      setEnemies([]);
    }
    setTrajectories({});
    const base = basePlayersRef.current;
    if (base && base.length > 0) {
      setPlayers(base.map(p => ({ ...p, cx: gx(p.x), cy: gy(p.y) })));
    }
    renderPitchRef.current?.();
  }, [clearCycleTimer, setEnemies, setPlayers, showEnemyInBase, spawnPreviewEnemies]);

  const toggleAutoCycle = useCallback((gx, gy) => {
    if (isCycling) {
      clearCycleTimer();
      setIsCycling(false);
      return;
    }
    clearCycleTimer();
    setIsCycling(true);

    let stepIdx = 0;
    const advance = () => {
      triggerPhaseRef.current?.(CYCLE_PHASES[stepIdx % CYCLE_PHASES.length], gx, gy);
      stepIdx += 1;
      cycleTimerRef.current = setTimeout(advance, Math.max(1200, 2600 / simSpd));
    };
    advance();
  }, [isCycling, clearCycleTimer, simSpd]);

  return {
    phase,
    isCycling,
    triggerPhase,
    toggleAutoCycle,
    stopSim,
    resetToBaseShape,
    spawnPreviewEnemies,
    startLoop,
    animRef,
    trajectories,
  };
};
