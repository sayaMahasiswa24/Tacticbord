import { useRef, useState, useEffect } from 'react';
import { HIT_RADIUS } from '../data/tacticData';
import { detectPosType } from '../utils/helpers';

const EMPTY_OPTIONS = {};
const BALL_HIT_RADIUS = 18;
const DRAG_THRESHOLD_PX = 5;
const clampNorm = (v) => Math.max(0.04, Math.min(0.96, v));

export const useDragAndDrop = (
  players, setPlayers, assignedRoles, setAssignedRoles,
  setSelectedPlayer, setPendingRole, startLoop, renderPitch,
  PX, PY, PW, PH,
  options = EMPTY_OPTIONS
) => {
  const {
    phase = null,
    ball = null,
    setBall = null,
    enemies = null,
    setEnemies = null,
    onUnassignPlayer = null,
  } = options;
  const dragRef = useRef({
    id: null,
    isEnemy: false,
    dOX: 0,
    dOY: 0,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    dragging: false,
    moved: false,
    overTrash: false,
  });
  const [dragUi, setDragUi] = useState({ id: null, isEnemy: false, overTrash: false });

  const phaseRef = useRef(phase);
  const ballRef = useRef(ball);
  const setBallRef = useRef(setBall);
  const enemiesRef = useRef(enemies);
  const setEnemiesRef = useRef(setEnemies);
  const onUnassignRef = useRef(onUnassignPlayer);
  useEffect(() => {
    phaseRef.current = phase;
    ballRef.current = ball;
    setBallRef.current = setBall;
    enemiesRef.current = enemies;
    setEnemiesRef.current = setEnemies;
    onUnassignRef.current = onUnassignPlayer;
  }, [phase, ball, setBall, enemies, setEnemies, onUnassignPlayer]);

  const onDown = (mx, my, animRunningFalse) => {
    const h = players.slice().reverse().find(p => Math.hypot(p.cx - mx, p.cy - my) < HIT_RADIUS);
    const curBall = ballRef.current;
    const ballDist = (curBall && setBallRef.current)
      ? Math.hypot(PX + curBall.x * PW - mx, PY + curBall.y * PH - my)
      : Infinity;

    // Prioritize ball only when pointer is cleanly closer to ball than to any player token
    if (ballDist < BALL_HIT_RADIUS && (!h || ballDist + 4 < Math.hypot(h.cx - mx, h.cy - my))) {
      const bx = PX + curBall.x * PW;
      const by = PY + curBall.y * PH;
      dragRef.current = {
        id: 'ball', isEnemy: false, dOX: mx - bx, dOY: my - by,
        startX: mx, startY: my, lastX: bx, lastY: by,
        dragging: false, moved: false, overTrash: false,
      };
      setDragUi({ id: 'ball', isEnemy: false, overTrash: false });
      return true;
    }

    if (h) {
      if (animRunningFalse) animRunningFalse();
      dragRef.current = {
        id: h.id, isEnemy: false, dOX: mx - h.cx, dOY: my - h.cy,
        startX: mx, startY: my, lastX: h.cx, lastY: h.cy,
        dragging: false, moved: false, overTrash: false,
      };
      setDragUi({ id: h.id, isEnemy: false, overTrash: false });
      return true;
    }

    const curEnemies = enemiesRef.current;
    if (curEnemies && setEnemiesRef.current) {
      const ep = curEnemies.slice().reverse().find(e => (
        Math.hypot((e.cx ?? (PX + e.x * PW)) - mx, (e.cy ?? (PY + e.y * PH)) - my) < HIT_RADIUS
      ));
      if (ep) {
        if (animRunningFalse) animRunningFalse();
        const ex = ep.cx ?? (PX + ep.x * PW);
        const ey = ep.cy ?? (PY + ep.y * PH);
        dragRef.current = {
          id: ep.id, isEnemy: true, dOX: mx - ex, dOY: my - ey,
          startX: mx, startY: my, lastX: ex, lastY: ey,
          dragging: false, moved: false, overTrash: false,
        };
        setDragUi({ id: ep.id, isEnemy: true, overTrash: false });
        return true;
      }
    }
    return false;
  };

  const onMove = (mx, my, clientX, clientY, trashRect) => {
    const { id: dragPid, isEnemy, dOX, dOY, startX, startY, moved } = dragRef.current;
    if (dragPid === null) return;

    if (!moved && Math.hypot(mx - startX, my - startY) < DRAG_THRESHOLD_PX) {
      return;
    }

    const nextCx = Math.max(PX + 13, Math.min(PX + PW - 13, mx - dOX));
    const nextCy = Math.max(PY + 13, Math.min(PY + PH - 13, my - dOY));
    dragRef.current.dragging = true;
    dragRef.current.moved = true;
    dragRef.current.lastX = nextCx;
    dragRef.current.lastY = nextCy;

    if (dragPid === 'ball') {
      setBallRef.current?.({
        x: clampNorm((nextCx - PX) / PW),
        y: clampNorm((nextCy - PY) / PH),
      });
      if (renderPitch) renderPitch();
      return;
    }

    if (isEnemy && setEnemiesRef.current) {
      const nx = clampNorm((nextCx - PX) / PW);
      const ny = clampNorm((nextCy - PY) / PH);
      setEnemiesRef.current(prev => prev.map(e => (
        e.id === dragPid ? { ...e, cx: nextCx, cy: nextCy, x: nx, y: ny } : e
      )));
      if (renderPitch) renderPitch();
      return;
    }

    if (clientX !== undefined && trashRect) {
      const nextOverTrash = clientX >= trashRect.left && clientX <= trashRect.right && clientY >= trashRect.top && clientY <= trashRect.bottom;
      if (nextOverTrash !== dragRef.current.overTrash) {
        dragRef.current.overTrash = nextOverTrash;
        setDragUi({ id: dragPid, isEnemy: false, overTrash: nextOverTrash });
      }
    }

    const isBaseMode = phaseRef.current === null;
    setPlayers(prev => prev.map(x => (
      x.id === dragPid
        ? {
            ...x,
            cx: nextCx,
            cy: nextCy,
            ...(isBaseMode ? { x: clampNorm((nextCx - PX) / PW), y: clampNorm((nextCy - PY) / PH) } : {}),
          }
        : x
    )));
    if (startLoop) startLoop();
  };

  const onUp = () => {
    const { id: dragPid, isEnemy, moved, overTrash, lastX, lastY } = dragRef.current;
    if (dragPid !== null) {
      if (dragPid !== 'ball' && !isEnemy) {
        const p = players.find(x => x.id === dragPid);
        if (!moved && !overTrash && p) {
          setSelectedPlayer(p);
          setPendingRole(assignedRoles[p.id] || null);
        } else if (moved && overTrash && p) {
          setAssignedRoles?.(prev => { const next = { ...prev }; delete next[dragPid]; return next; });
          onUnassignRef.current?.(dragPid);
        } else if (moved && !overTrash && phaseRef.current === null) {
          const rx = clampNorm((lastX - PX) / PW);
          const ry = clampNorm((lastY - PY) / PH);
          setPlayers(prev => prev.map(x => {
            if (x.id !== dragPid) return x;
            const newPos = (!assignedRoles[x.id] && !x.rosterPlayerId)
              ? detectPosType(rx, ry, x.posType)
              : { posType: x.posType, side: x.side };
            return { ...x, x: rx, y: ry, posType: newPos.posType, side: newPos.side };
          }));
        }
      }
      dragRef.current = {
        id: null, isEnemy: false, dOX: 0, dOY: 0, startX: 0, startY: 0, lastX: 0, lastY: 0,
        dragging: false, moved: false, overTrash: false,
      };
      setDragUi({ id: null, isEnemy: false, overTrash: false });
      if (renderPitch) renderPitch();
    }
  };

  return { dragRef, dragUi, onDown, onMove, onUp };
};
