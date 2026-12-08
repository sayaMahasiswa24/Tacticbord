import { useState, useRef, useCallback, useEffect } from 'react';
import { getRole, computePlayerTarget, ease } from '../utils/helpers';
import { STYLE_PRESETS, FORMATIONS, ROLE_MASTER } from '../data/tacticData';
import { getAdaptiveEnemy } from '../utils/matchupEngine';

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

export const useSimulation = (players, setPlayers, enemies, setEnemies, assignedRoles, activeStyleId, simSpd, renderPitch, curFId) => {
  const [phase, setPhase] = useState(null);
  const [trajectories, setTrajectories] = useState({});
  const animRef = useRef({ pAnim: {}, eAnim: {}, running: false, start: null, rafId: null, curPlayers: [], curEnemies: [] });
  const renderPitchRef = useRef(renderPitch);

  useEffect(() => {
    renderPitchRef.current = renderPitch;
  }, [renderPitch]);

  useEffect(() => () => {
    if (animRef.current.rafId) {
      cancelAnimationFrame(animRef.current.rafId);
      animRef.current.rafId = null;
    }
  }, []);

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
          const d = animRef.current.pAnim[p.id];
          if (!d) return p;
          const prog = d.dr <= 0 ? 1 : Math.max(0, Math.min(1, (el - d.dl) / d.dr));
          if (prog < 1) done = false;
          const elapsed = ease(prog, d.e);

          if (d.waypoints && d.waypoints.length > 0) {
            const pos = sampleWaypointPath(d, elapsed);
            return { ...p, cx: pos.cx, cy: pos.cy };
          }
          return {
            ...p,
            cx: d.sx + (d.tx - d.sx) * elapsed,
            cy: d.sy + (d.ty - d.sy) * elapsed,
          };
        });

        const nextEnemies = (animRef.current.curEnemies || []).map(ep => {
          const d = animRef.current.eAnim[ep.id];
          if (!d) return ep;
          const prog = d.dr <= 0 ? 1 : Math.max(0, Math.min(1, (el - d.dl) / d.dr));
          if (prog < 1) done = false;
          const elapsed = ease(prog, d.e);

          if (d.waypoints && d.waypoints.length > 0) {
            const pos = sampleWaypointPath(d, elapsed);
            return { ...ep, cx: pos.cx, cy: pos.cy };
          }
          return {
            ...ep,
            cx: d.sx + (d.tx - d.sx) * elapsed,
            cy: d.sy + (d.ty - d.sy) * elapsed,
          };
        });

        animRef.current.curPlayers = nextPlayers;
        animRef.current.curEnemies = nextEnemies;
        // setPlayers/setEnemies triggers Index's renderPitch effect once per frame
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

  const triggerPhase = useCallback((ph, gx, gy) => {
    setPhase(ph);
    const styleMod = activeStyleId ? STYLE_PRESETS[activeStyleId]?.modifiers : null;
    const pAnim = {};
    const eAnim = {};
    const newTrajectories = {};
    let enemyPhase = 'defense';
    if (ph === 'defense') enemyPhase = 'possession';
    if (ph === 'transition_plus') enemyPhase = 'transition_minus';
    if (ph === 'transition_minus') enemyPhase = 'transition_plus';
    const { enemyPlayers, enemyRoles } = getAdaptiveEnemy(curFId, assignedRoles, FORMATIONS);

    const nextPlayers = players.map(p => {
      const r = getRole(assignedRoles[p.id]);
      const t = computePlayerTarget(p, r, ph, styleMod);
      const startX = p.cx !== undefined ? p.cx : gx(p.x);
      const startY = p.cy !== undefined ? p.cy : gy(p.y);

      let canvasWaypoints = null;
      if (t.waypoints && t.waypoints.length > 0) {
        canvasWaypoints = t.waypoints.map(wp => ({
          x: gx(wp.x),
          y: gy(wp.y),
          easing: wp.easing,
          ratio: wp.ratio,
        }));
        const lastWp = canvasWaypoints[canvasWaypoints.length - 1];
        if (Math.abs(lastWp.x - gx(t.x)) > 1 || Math.abs(lastWp.y - gy(t.y)) > 1) {
          canvasWaypoints.push({ x: gx(t.x), y: gy(t.y), easing: t.easing, ratio: 0.05 });
          const sum = canvasWaypoints.reduce((acc, wp) => acc + wp.ratio, 0);
          canvasWaypoints = canvasWaypoints.map(wp => ({ ...wp, ratio: wp.ratio / sum }));
        }
      }

      pAnim[p.id] = {
        sx: startX, sy: startY,
        tx: gx(t.x), ty: gy(t.y),
        dl: t.delay / simSpd, dr: t.duration / simSpd, e: t.easing,
        waypoints: canvasWaypoints,
      };

      if (canvasWaypoints && canvasWaypoints.length > 0) {
        newTrajectories[p.id] = {
          startX,
          startY,
          waypoints: canvasWaypoints,
          finalX: gx(t.x),
          finalY: gy(t.y),
        };
      } else {
        newTrajectories[p.id] = {
          startX,
          startY,
          waypoints: [{ x: gx(t.x), y: gy(t.y), easing: t.easing, ratio: 1 }],
          finalX: gx(t.x),
          finalY: gy(t.y),
          simple: true,
        };
      }

      return { ...p, cx: startX, cy: startY };
    });

    const nextEnemies = enemyPlayers.map(ep => {
      const enemyRoleId = enemyRoles[ep.id];
      const enemyRoleObj = ROLE_MASTER.find(r => r.id === enemyRoleId);
      const dummyP = { ...ep, x: 1 - ep.x, y: 1 - ep.y, side: ep.side === 'left' ? 'right' : ep.side === 'right' ? 'left' : 'center' };
      const t = computePlayerTarget(dummyP, enemyRoleObj, enemyPhase, null);
      const prevE = enemies.find(e => e.id === ep.id);
      const startX = (phase !== null && prevE && prevE.cx !== undefined) ? prevE.cx : gx(ep.x);
      const startY = (phase !== null && prevE && prevE.cy !== undefined) ? prevE.cy : gy(1 - getKickoffY(ep.posType));

      let canvasWaypoints = null;
      if (t.waypoints && t.waypoints.length > 0) {
        canvasWaypoints = t.waypoints.map(wp => ({
          x: gx(1 - wp.x),
          y: gy(1 - wp.y),
          easing: wp.easing,
          ratio: wp.ratio,
        }));
      }

      eAnim[ep.id] = {
        sx: startX, sy: startY,
        tx: gx(1 - t.x), ty: gy(1 - t.y),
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
  }, [players, enemies, phase, assignedRoles, activeStyleId, simSpd, startLoop, curFId, setPlayers, setEnemies]);

  const stopSim = useCallback(() => {
    animRef.current.running = false;
    if (animRef.current.rafId) {
      cancelAnimationFrame(animRef.current.rafId);
      animRef.current.rafId = null;
    }
    setPhase(null);
    setEnemies([]);
    setTrajectories({});
    renderPitchRef.current?.();
  }, [setEnemies]);

  return { phase, triggerPhase, stopSim, startLoop, animRef, trajectories };
};
