import { useRef, useState } from 'react';
import { HIT_RADIUS } from '../data/tacticData';
import { detectPosType } from '../utils/helpers';

export const useDragAndDrop = (players, setPlayers, assignedRoles, _setAssignedRoles, setSelectedPlayer, setPendingRole, startLoop, renderPitch, PX, PY, PW, PH) => {
  const dragRef = useRef({ id: null, dOX: 0, dOY: 0, dragging: false, moved: false, overTrash: false, hoverId: null });
  const [dragUi, setDragUi] = useState({ id: null, overTrash: false });

  const onDown = (mx, my, animRunningFalse) => {
    const h = players.slice().reverse().find(p => Math.hypot(p.cx - mx, p.cy - my) < HIT_RADIUS);
    if (!h) return false;
    if (animRunningFalse) animRunningFalse();
    dragRef.current = { id: h.id, dOX: mx - h.cx, dOY: my - h.cy, dragging: false, moved: false, overTrash: false, hoverId: dragRef.current.hoverId };
    setDragUi({ id: h.id, overTrash: false });
    return true;
  };

  const onMove = (mx, my, clientX, clientY, trashRect) => {
    const { id: dragPid, dOX, dOY } = dragRef.current;
    if (dragPid !== null) {
      const nextCx = Math.max(PX + 13, Math.min(PX + PW - 13, mx - dOX));
      const nextCy = Math.max(PY + 13, Math.min(PY + PH - 13, my - dOY));
      dragRef.current.dragging = true;
      dragRef.current.moved = true;
      if (clientX !== undefined && trashRect) {
        const nextOverTrash = clientX >= trashRect.left && clientX <= trashRect.right && clientY >= trashRect.top && clientY <= trashRect.bottom;
        if (nextOverTrash !== dragRef.current.overTrash) {
          dragRef.current.overTrash = nextOverTrash;
          setDragUi({ id: dragPid, overTrash: nextOverTrash });
        }
      }
      setPlayers(players.map(x => (x.id === dragPid ? { ...x, cx: nextCx, cy: nextCy } : x)));
      if (startLoop) startLoop();
    }
  };

  const onUp = () => {
    const { id: dragPid, moved, overTrash } = dragRef.current;
    if (dragPid !== null) {
      const p = players.find(x => x.id === dragPid);
      if (!moved && !overTrash && p) {
        setSelectedPlayer(p);
        setPendingRole(assignedRoles[p.id] || null);
      } else if (moved && !overTrash && p) {
        if (!assignedRoles[p.id] && !p.rosterPlayerId) {
          const rx = (p.cx - PX) / PW;
          const ry = (p.cy - PY) / PH;
          const newPos = detectPosType(rx, ry, p.posType);
          if (newPos.posType !== p.posType || newPos.side !== p.side) {
            setPlayers(players.map(x => (x.id === dragPid ? { ...x, posType: newPos.posType, side: newPos.side } : x)));
          }
        }
      }
      dragRef.current = { id: null, dOX: 0, dOY: 0, dragging: false, moved: false, overTrash: false, hoverId: null };
      setDragUi({ id: null, overTrash: false });
      if (renderPitch) renderPitch();
    }
  };

  return { dragRef, dragUi, onDown, onMove, onUp };
};
