import { useRef, useState, useEffect } from 'react';
import { HIT_RADIUS } from '../data/tacticData';
import { detectPosType } from '../utils/helpers';

const EMPTY_OPTIONS = {};
const BALL_HIT_RADIUS = 18;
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
    onPlayerPhasePin = null,
    onEnemyMove = null,
  } = options;
  const dragRef = useRef({ id: null, isEnemy: false, dOX: 0, dOY: 0, lastX: 0, lastY: 0, dragging: false, moved: false, overTrash: false, hoverId: null });
  const [dragUi, setDragUi] = useState({ id: null, isEnemy: false, overTrash: false });

  const phaseRef = useRef(phase);
  const ballRef = useRef(ball);
  const setBallRef = useRef(setBall);
  const enemiesRef = useRef(enemies);
  const setEnemiesRef = useRef(setEnemies);
  const onPlayerPhasePinRef = useRef(onPlayerPhasePin);
  const onEnemyMoveRef = useRef(onEnemyMove);
  useEffect(() => {
    phaseRef.current = phase;
    ballRef.current = ball;
    setBallRef.current = setBall;
    enemiesRef.current = enemies;
    setEnemiesRef.current = setEnemies;
    onPlayerPhasePinRef.current = onPlayerPhasePin;
    onEnemyMoveRef.current = onEnemyMove;
  }, [phase, ball, setBall, enemies, setEnemies, onPlayerPhasePin, onEnemyMove]);

  const onDown = (mx, my, animRunningFalse) => {
    const curBall = ballRef.current;
    if (curBall && setBallRef.current) {
      const bx = PX + curBall.x * PW;
      const by = PY + curBall.y * PH;
      if (Math.hypot(bx - mx, by - my) < BALL_HIT_RADIUS) {
        dragRef.current = { id: 'ball', isEnemy: false, dOX: mx - bx, dOY: my - by, lastX: bx, lastY: by, dragging: false, moved: false, overTrash: false, hoverId: null };
        setDragUi({ id: 'ball', isEnemy: false, overTrash: false });
        return true;
      }
    }

    const h = players.slice().reverse().find(p => Math.hypot(p.cx - mx, p.cy - my) < HIT_RADIUS);
    if (h) {
      if (animRunningFalse) animRunningFalse();
      dragRef.current = { id: h.id, isEnemy: false, dOX: mx - h.cx, dOY: my - h.cy, lastX: h.cx, lastY: h.cy, dragging: false, moved: false, overTrash: false, hoverId: dragRef.current.hoverId };
      setDragUi({ id: h.id, isEnemy: false, overTrash: false });
      return true;
    }

    const curEnemies = enemiesRef.current;
    if (curEnemies && setEnemiesRef.current) {
      const ep = curEnemies.slice().reverse().find(e => Math.hypot((e.cx ?? (PX + e.x * PW)) - mx, (e.cy ?? (PY + e.y * PH)) - my) < HIT_RADIUS);
      if (ep) {
        if (animRunningFalse) animRunningFalse();
        const ex = ep.cx ?? (PX + ep.x * PW);
        const ey = ep.cy ?? (PY + ep.y * PH);
        dragRef.current = { id: ep.id, isEnemy: true, dOX: mx - ex, dOY: my - ey, lastX: ex, lastY: ey, dragging: false, moved: false, overTrash: false, hoverId: null };
        setDragUi({ id: ep.id, isEnemy: true, overTrash: false });
        return true;
      }
    }
    return false;
  };

  const onMove = (mx, my, clientX, clientY, trashRect) => {
    const { id: dragPid, isEnemy, dOX, dOY } = dragRef.current;
    if (dragPid === null) return;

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
      if (isEnemy && moved) {
        onEnemyMoveRef.current?.(phaseRef.current, dragPid, clampNorm((lastX - PX) / PW), clampNorm((lastY - PY) / PH));
      } else if (dragPid !== 'ball' && !isEnemy) {
        const p = players.find(x => x.id === dragPid);
        if (!moved && !overTrash && p) {
          setSelectedPlayer(p);
          setPendingRole(assignedRoles[p.id] || null);
        } else if (moved && overTrash && p && p.posType !== 'GK' && players.length > 2) {
          setPlayers(prev => prev.filter(x => x.id !== dragPid));
          setAssignedRoles?.(prev => { const next = { ...prev }; delete next[dragPid]; return next; });
        } else if (moved && !overTrash) {
          const rx = clampNorm((lastX - PX) / PW);
          const ry = clampNorm((lastY - PY) / PH);
          if (phaseRef.current === null) {
            setPlayers(prev => prev.map(x => {
              if (x.id !== dragPid) return x;
              const newPos = (!assignedRoles[x.id] && !x.rosterPlayerId)
                ? detectPosType(rx, ry, x.posType)
                : { posType: x.posType, side: x.side };
              return { ...x, x: rx, y: ry, posType: newPos.posType, side: newPos.side };
            }));
          } else {
            onPlayerPhasePinRef.current?.(phaseRef.current, dragPid, rx, ry);
          }
        }
      }
      dragRef.current = { id: null, isEnemy: false, dOX: 0, dOY: 0, lastX: 0, lastY: 0, dragging: false, moved: false, overTrash: false, hoverId: null };
      setDragUi({ id: null, isEnemy: false, overTrash: false });
      if (renderPitch) renderPitch();
    }
  };

  return { dragRef, dragUi, onDown, onMove, onUp };
};
