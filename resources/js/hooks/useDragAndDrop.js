import { useRef, useState, useEffect } from 'react';
import { HIT_RADIUS } from '../data/tacticData';
import { detectPosType } from '../utils/helpers';

const EMPTY_OPTIONS = {};
const BALL_HIT_RADIUS = 18;
const clampNorm = (v) => Math.max(0.04, Math.min(0.96, v));

export const useDragAndDrop = (
  players, setPlayers, assignedRoles, _setAssignedRoles,
  setSelectedPlayer, setPendingRole, startLoop, renderPitch,
  PX, PY, PW, PH,
  options = EMPTY_OPTIONS
) => {
  const { phase = null, ball = null, setBall = null } = options;
  const dragRef = useRef({ id: null, dOX: 0, dOY: 0, dragging: false, moved: false, overTrash: false, hoverId: null });
  const [dragUi, setDragUi] = useState({ id: null, overTrash: false });

  const phaseRef = useRef(phase);
  const ballRef = useRef(ball);
  const setBallRef = useRef(setBall);
  useEffect(() => {
    phaseRef.current = phase;
    ballRef.current = ball;
    setBallRef.current = setBall;
  }, [phase, ball, setBall]);

  const onDown = (mx, my, animRunningFalse) => {
    const curBall = ballRef.current;
    if (curBall && setBallRef.current) {
      const bx = PX + curBall.x * PW;
      const by = PY + curBall.y * PH;
      if (Math.hypot(bx - mx, by - my) < BALL_HIT_RADIUS) {
        dragRef.current = { id: 'ball', dOX: mx - bx, dOY: my - by, dragging: false, moved: false, overTrash: false, hoverId: null };
        setDragUi({ id: 'ball', overTrash: false });
        return true;
      }
    }

    const h = players.slice().reverse().find(p => Math.hypot(p.cx - mx, p.cy - my) < HIT_RADIUS);
    if (!h) return false;
    if (animRunningFalse) animRunningFalse();
    dragRef.current = { id: h.id, dOX: mx - h.cx, dOY: my - h.cy, dragging: false, moved: false, overTrash: false, hoverId: dragRef.current.hoverId };
    setDragUi({ id: h.id, overTrash: false });
    return true;
  };

  const onMove = (mx, my, clientX, clientY, trashRect) => {
    const { id: dragPid, dOX, dOY } = dragRef.current;
    if (dragPid === null) return;

    const nextCx = Math.max(PX + 13, Math.min(PX + PW - 13, mx - dOX));
    const nextCy = Math.max(PY + 13, Math.min(PY + PH - 13, my - dOY));
    dragRef.current.dragging = true;
    dragRef.current.moved = true;

    if (dragPid === 'ball') {
      setBallRef.current?.({
        x: clampNorm((nextCx - PX) / PW),
        y: clampNorm((nextCy - PY) / PH),
      });
      if (renderPitch) renderPitch();
      return;
    }

    if (clientX !== undefined && trashRect) {
      const nextOverTrash = clientX >= trashRect.left && clientX <= trashRect.right && clientY >= trashRect.top && clientY <= trashRect.bottom;
      if (nextOverTrash !== dragRef.current.overTrash) {
        dragRef.current.overTrash = nextOverTrash;
        setDragUi({ id: dragPid, overTrash: nextOverTrash });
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
    const { id: dragPid, moved, overTrash } = dragRef.current;
    if (dragPid !== null) {
      if (dragPid !== 'ball') {
        if (!moved && !overTrash) {
          const p = players.find(x => x.id === dragPid);
          if (p) {
            setSelectedPlayer(p);
            setPendingRole(assignedRoles[p.id] || null);
          }
        } else if (moved && !overTrash && phaseRef.current === null) {
          setPlayers(prev => prev.map(x => {
            if (x.id !== dragPid) return x;
            const rx = clampNorm((x.cx - PX) / PW);
            const ry = clampNorm((x.cy - PY) / PH);
            const newPos = (!assignedRoles[x.id] && !x.rosterPlayerId)
              ? detectPosType(rx, ry, x.posType)
              : { posType: x.posType, side: x.side };
            return { ...x, x: rx, y: ry, posType: newPos.posType, side: newPos.side };
          }));
        }
      }
      dragRef.current = { id: null, dOX: 0, dOY: 0, dragging: false, moved: false, overTrash: false, hoverId: null };
      setDragUi({ id: null, overTrash: false });
      if (renderPitch) renderPitch();
    }
  };

  return { dragRef, dragUi, onDown, onMove, onUp };
};
