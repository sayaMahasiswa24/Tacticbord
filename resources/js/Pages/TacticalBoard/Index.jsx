import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { Head, usePage } from '@inertiajs/react';
import { FORMATIONS as STATIC_FORMATIONS, TC, TB, POS_LABEL, ICON_R_NORMAL, ICON_R_DRAG, ZBANDS, STYLE_PRESETS as STATIC_STYLE_PRESETS } from '../../data/tacticData';
import { lighten, DUTY_MODIFIERS, PLAYER_INSTRUCTIONS, getRole, normalizeStyleModifier, isPassLaneBlocked, detectFormationCode, analyzeTacticalShape } from '../../utils/helpers';
import { getCustomFormations, saveCustomFormation, deleteCustomFormation } from '../../utils/localTacticsStorage';
import { useSimulation } from '../../hooks/useSimulation';
import { useDragAndDrop } from '../../hooks/useDragAndDrop';
import { useDrawing } from '../../hooks/useDrawing';
import { useAIChat } from '../../hooks/useAIChat';
import { useTacticStorage } from '../../hooks/useTacticStorage';
import { useTeamRoster } from '../../hooks/useTeamRoster';
import { useScenario } from '../../hooks/useScenario';
import Header from '../../components/layout/Header';
import BottomBar from '../../components/layout/BottomBar';
import PitchCanvas from '../../components/pitch/PitchCanvas';
import AllModals from '../../components/modals/AllModals';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import PWAInstallModal from '../../components/modals/PWAInstallModal';

const EMPTY_OBJECT = {};
const EMPTY_ARRAY = [];
const DEFAULT_TEAM_MODIFIERS = { widthMult: 1, depthMult: 1, pressBoost: 0 };
const DEFAULT_BALL = { x: 0.5, y: 0.5 };
const CW = 460;
const CH = 580;
const PX = 18;
const PY = 14;
const PW = CW - PX * 2;
const PH = CH - PY * 2;
const gx = (r) => PX + r * PW;
const gy = (r) => PY + r * PH;

export default function Index({
  formations = STATIC_FORMATIONS,
  playerRoles = EMPTY_OBJECT,
  stylePresets = STATIC_STYLE_PRESETS,
  savedTactics = EMPTY_ARRAY
}) {
  const { features } = usePage().props;
  const aiAssistantEnabled = Boolean(features?.aiAssistant);

  const [isLandscape, setIsLandscape] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(orientation: landscape)').matches : false));
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia('(orientation: landscape)');
    const onChange = e => setIsLandscape(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  const getPointerCoords = useCallback((clientX, clientY) => {
    const r = mcRef.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0, rect: { left: 0, top: 0 } };
    if (isLandscape) {
      const sx = 580 / r.width;
      const sy = 460 / r.height;
      const vx = (clientX - r.left) * sx;
      const vy = (clientY - r.top) * sy;
      return { x: 460 - vy, y: vx, rect: r };
    }
    return { x: (clientX - r.left) * (460 / r.width), y: (clientY - r.top) * (580 / r.height), rect: r };
  }, [isLandscape]);

  const mcRef = useRef(null);
  const drawcRef = useRef(null);
  const trashRef = useRef(null);
  const toastTimerRef = useRef(null);
  const resetHoldRef = useRef({ start: null, raf: null });

  // Formation registry (server props + local custom formations + static fallback)
  const [customFormations, setCustomFormations] = useState(() => getCustomFormations());
  const activeFormations = useMemo(
    () => ({ ...STATIC_FORMATIONS, ...(formations || {}), ...(customFormations || {}) }),
    [formations, customFormations]
  );
  const activePresets = { ...STATIC_STYLE_PRESETS, ...(stylePresets || {}) };

  const [curFId, setCurFId] = useState('433');
  const [players, setPlayers] = useState(() => {
    const base = activeFormations['433'] || STATIC_FORMATIONS['433'];
    return base.players.map(p => ({ ...p, cx: gx(p.x), cy: gy(p.y) }));
  });

  const [enemies, setEnemies] = useState([]);
  const enemiesRef = useRef(enemies);
  useEffect(() => { enemiesRef.current = enemies; }, [enemies]);

  const [assignedRoles, setAssignedRoles] = useState({});
  const [roleDuties, setRoleDuties] = useState({});
  const [playerInstructions, setPlayerInstructions] = useState({});
  const [phasePins, setPhasePins] = useState({});
  const [enemyPins, setEnemyPins] = useState({});
  const [showEnemyInBase, setShowEnemyInBase] = useState(false);
  const [activeStyleId, setActiveStyleId] = useState(null);
  const [teamModifiers, setTeamModifiers] = useState(DEFAULT_TEAM_MODIFIERS);
  const [enemyFId, setEnemyFId] = useState('');
  const [ball, setBall] = useState(DEFAULT_BALL);
  const [overlays, setOverlays] = useState({ zone: true, pass: false });
  const [simSpd, setSimSpd] = useState(1);
  const [toastData, setToastData] = useState({ show: false, msg: '', col: '#0ea5e9' });
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [pendingRole, setPendingRole] = useState(null);
  const [isStyleModalOpen, setIsStyleModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isBrowserOpen, setIsBrowserOpen] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(() => (
    typeof window !== 'undefined' && !localStorage.getItem('tacticbord_tutorial_seen')
  ));

  useEffect(() => {
    if (typeof window !== 'undefined' && isTutorialOpen) {
      localStorage.setItem('tacticbord_tutorial_seen', 'true');
    }
  }, [isTutorialOpen]);

  const showToast = useCallback((msg, col = '#0ea5e9') => {
    setToastData({ show: true, msg, col });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastData(prev => ({ ...prev, show: false })), 2600);
  }, []);

  const { isInstallable, isInstalled, isIOS, isOnline, showInstallGuide, setShowInstallGuide, promptInstall } = usePWAInstall();

  // Notify user when connection status changes
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOff = () => showToast('Anda sedang offline (taktik tetap tersimpan lokal)', '#f59e0b');
    const handleOn = () => showToast('Koneksi internet kembali aktif', '#16a34a');
    window.addEventListener('offline', handleOff);
    window.addEventListener('online', handleOn);
    return () => {
      window.removeEventListener('offline', handleOff);
      window.removeEventListener('online', handleOn);
    };
  }, [showToast]);

  const [isHoldingReset, setIsHoldingReset] = useState(false);
  const [resetHoldProgress, setResetHoldProgress] = useState(0);
  const [zoom, setZoom] = useState(1);
  const { roster, addPlayer, addPlayers, deletePlayer } = useTeamRoster();
  const { drawTool, setDrawTool, drawColor, setDrawColor, drawingPaths, setDrawingPaths, clearDrawings, undoDrawing, handleDrawStart, handleDrawMove, handleDrawEnd, redrawDrawings } = useDrawing();
  const startLoopRef = useRef(null);
  const renderPitchRef = useRef(null);
  const {
    phase, isCycling, triggerPhase: simTrigger, toggleAutoCycle, stopSim, resetToBaseShape, spawnPreviewEnemies, startLoop, animRef, trajectories
  } = useSimulation(
    players, setPlayers, enemies, setEnemies, assignedRoles, activeStyleId, simSpd, () => renderPitchRef.current?.(), curFId,
    {
      activePresets,
      activeFormations,
      playerRoles,
      enemyFId: enemyFId || null,
      roleDuties,
      teamModifiers,
      ball,
      playerInstructions,
      phasePins,
      enemyPins,
      showEnemyInBase,
    }
  );
  useEffect(() => { startLoopRef.current = startLoop; }, [startLoop]);

  // Keep a ref so renderPitch always reads the latest trajectories without stale closure
  const trajRef = useRef({});
  useEffect(() => { trajRef.current = trajectories; }, [trajectories]);

  const scenario = useScenario(players, setPlayers, drawingPaths, setDrawingPaths, () => renderPitchRef.current?.());

  const handlePlayerPhasePin = useCallback((activePh, pid, x, y) => {
    setPhasePins(prev => ({
      ...prev,
      [activePh]: { ...(prev[activePh] || {}), [pid]: { x, y } },
    }));
  }, []);

  const handleEnemyMove = useCallback((activePh, epid, x, y) => {
    const bucket = activePh || 'base';
    setEnemyPins(prev => ({
      ...prev,
      [bucket]: { ...(prev[bucket] || {}), [epid]: { x, y } },
    }));
  }, []);

  const detectedShape = useMemo(() => detectFormationCode(players), [players]);
  const tacticalAnalysis = useMemo(
    () => analyzeTacticalShape(players, assignedRoles, roleDuties, playerInstructions, phase),
    [players, assignedRoles, roleDuties, playerInstructions, phase]
  );
  const hasPhasePins = useMemo(
    () => Object.values(phasePins).some(m => m && Object.keys(m).length > 0) ||
      Object.values(enemyPins).some(m => m && Object.keys(m).length > 0),
    [phasePins, enemyPins]
  );

  const { dragRef, dragUi, onDown: dragDown, onMove: dragMove, onUp: dragUp } = useDragAndDrop(
    players, setPlayers, assignedRoles, setAssignedRoles, setSelectedPlayer, setPendingRole,
    () => startLoopRef.current?.(),
    () => renderPitchRef.current?.(),
    PX, PY, PW, PH,
    {
      phase,
      ball: overlays.ball !== false ? ball : null,
      setBall,
      enemies,
      setEnemies,
      onPlayerPhasePin: handlePlayerPhasePin,
      onEnemyMove: handleEnemyMove,
    }
  );

  const renderPitch = useCallback(() => {
    const canvas = mcRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const targetW = isLandscape ? 580 : 460;
    const dpr = canvas.width / targetW;
    const dragPid = dragRef?.current?.id;
    const overTrash = dragRef?.current?.overTrash;
    const dragging = dragRef?.current?.dragging;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(dpr, dpr);
    if (isLandscape) {
      ctx.translate(580 / 2, 460 / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.translate(-460 / 2, -580 / 2);
    }

    // Pitch Background and Grass Stripes (Pro Turf vs Broadcast Dark Slate)
    const isDarkPitch = Boolean(overlays.darkPitch);
    ctx.fillStyle = isDarkPitch ? '#0b1220' : '#144d27';
    ctx.fillRect(0, 0, CW, CH);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = isDarkPitch
        ? (i % 2 ? '#0e1729' : '#111d33')
        : (i % 2 ? '#144d27' : '#18592e');
      ctx.fillRect(PX, PY + i * PH / 6, PW, PH / 6);
    }

    // Field Lines
    ctx.strokeStyle = isDarkPitch ? 'rgba(148,163,184,.36)' : 'rgba(255,255,255,.36)';
    ctx.fillStyle = isDarkPitch ? 'rgba(148,163,184,.36)' : 'rgba(255,255,255,.36)';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(PX, PY, PW, PH);
    ctx.beginPath(); ctx.moveTo(PX, PY + PH / 2); ctx.lineTo(PX + PW, PY + PH / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(PX + PW / 2, PY + PH / 2, 36, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(PX + PW / 2, PY + PH / 2, 2, 0, Math.PI * 2); ctx.fill();

    // Penalty Boxes & Arcs
    ctx.strokeRect(PX + PW / 2 - 120, PY, 240, 80);
    ctx.strokeRect(PX + PW / 2 - 50, PY, 100, 30);
    ctx.beginPath(); ctx.arc(PX + PW / 2, PY + 60, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(PX + PW / 2, PY + 60, 40, Math.PI / 6, Math.PI - Math.PI / 6); ctx.stroke();
    ctx.strokeRect(PX + PW / 2 - 120, PY + PH - 80, 240, 80);
    ctx.strokeRect(PX + PW / 2 - 50, PY + PH - 30, 100, 30);
    ctx.beginPath(); ctx.arc(PX + PW / 2, PY + PH - 60, 2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(PX + PW / 2, PY + PH - 60, 40, Math.PI + Math.PI / 6, Math.PI * 2 - Math.PI / 6); ctx.stroke();

    // Corner Arcs
    ctx.beginPath(); ctx.arc(PX, PY, 10, 0, Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(PX + PW, PY, 10, Math.PI / 2, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(PX + PW, PY + PH, 10, Math.PI, 1.5 * Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(PX, PY + PH, 10, 1.5 * Math.PI, 2 * Math.PI); ctx.stroke();

    // Tactical Zone Overlays
    if (overlays.zone) {
      let lastY = 0;
      ZBANDS.forEach(b => {
        const h = b.m * PH - lastY;
        ctx.fillStyle = b.bg;
        ctx.fillRect(PX, PY + lastY, PW, h);
        ctx.fillStyle = b.tc;
        ctx.font = '600 12px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(b.l, PX + 8, PY + lastY + 16);
        lastY += h;
      });
    }

    // 5 Vertical Tactical Corridors (Wide / Half-Spaces / Central) + Zone 14
    if (overlays.corridors) {
      ctx.save();
      const splits = [0.18, 0.36, 0.64, 0.82];
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 1;
      splits.forEach(r => {
        const lx = PX + PW * r;
        ctx.beginPath();
        ctx.moveTo(lx, PY);
        ctx.lineTo(lx, PY + PH);
        ctx.stroke();
      });

      // Highlight Zone 14 pocket directly ahead of opponent penalty area
      const z14x = PX + PW * 0.36;
      const z14y = PY + 80;
      const z14w = PW * 0.28;
      const z14h = PH * 0.14;
      ctx.fillStyle = 'rgba(250, 204, 21, 0.08)';
      ctx.fillRect(z14x, z14y, z14w, z14h);
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.strokeRect(z14x, z14y, z14w, z14h);
      ctx.setLineDash([]);

      const laneLabels = [
        { x: 0.09, text: 'W' },
        { x: 0.27, text: 'HS' },
        { x: 0.50, text: 'C' },
        { x: 0.73, text: 'HS' },
        { x: 0.91, text: 'W' },
      ];
      ctx.font = '700 10px monospace';
      ctx.fillStyle = 'rgba(125, 211, 252, 0.68)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      laneLabels.forEach(l => ctx.fillText(l.text, PX + PW * l.x, PY + 11));
      ctx.fillStyle = 'rgba(253, 224, 71, 0.78)';
      ctx.fillText('Z14', z14x + z14w / 2, z14y + z14h / 2);
      ctx.restore();
    }

    // Passing Lane Overlays (open vs blocked by opponent intercept shadow)
    if (overlays.pass) {
      const blockers = enemiesRef.current || [];
      const openPaths = [];
      const blockedPaths = [];
      for (let i = 0; i < players.length; i++) {
        for (let j = i + 1; j < players.length; j++) {
          const dx = players[i].cx - players[j].cx;
          const dy = players[i].cy - players[j].cy;
          if (Math.hypot(dx, dy) < 160) {
            const blocked = blockers.length > 0 && isPassLaneBlocked(
              players[i].cx, players[i].cy,
              players[j].cx, players[j].cy,
              blockers, 18
            );
            (blocked ? blockedPaths : openPaths).push([players[i], players[j]]);
          }
        }
      }
      if (openPaths.length > 0) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 1.5;
        openPaths.forEach(([a, b]) => { ctx.moveTo(a.cx, a.cy); ctx.lineTo(b.cx, b.cy); });
        ctx.stroke();
      }
      if (blockedPaths.length > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.48)';
        ctx.lineWidth = 1.6;
        blockedPaths.forEach(([a, b]) => { ctx.moveTo(a.cx, a.cy); ctx.lineTo(b.cx, b.cy); });
        ctx.stroke();
        ctx.restore();
      }
    }

    // Compactness & Line Depth HUD during active phase
    if (phase !== null) {
      const outfield = players.filter(p => p.posType !== 'GK');
      if (outfield.length >= 2) {
        const minY = Math.min(...outfield.map(p => p.cy));
        const maxY = Math.max(...outfield.map(p => p.cy));
        const minX = Math.min(...outfield.map(p => p.cx));
        const maxX = Math.max(...outfield.map(p => p.cx));
        const depthM = Math.round(((maxY - minY) / PH) * 105);
        const widthM = Math.round(((maxX - minX) / PW) * 68);

        ctx.save();
        ctx.setLineDash([3, 5]);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(PX, minY); ctx.lineTo(PX + PW, minY);
        ctx.moveTo(PX, maxY); ctx.lineTo(PX + PW, maxY);
        ctx.stroke();
        ctx.setLineDash([]);

        const hudText = `Blok: ${depthM}x${widthM}m · RD:${tacticalAnalysis.restDefenseCount}`;
        ctx.font = '700 10px monospace';
        const hudW = (typeof ctx.measureText === 'function' ? ctx.measureText(hudText).width : hudText.length * 6.5) + 12;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.fillRect(PX + PW - hudW - 6, PY + 6, hudW, 18);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1;
        ctx.strokeRect(PX + PW - hudW - 6, PY + 6, hudW, 18);
        ctx.fillStyle = '#bae6fd';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(hudText, PX + PW - 12, PY + 15);
        ctx.restore();
      }
    }

    // ── Tactical Run Trajectory Vectors ─────────────────────────────────────
    // Draw dashed run vectors for each player when a simulation phase is active
    const activeTraj = trajRef.current;
    if (activeTraj && Object.keys(activeTraj).length > 0) {
      players.forEach(p => {
        const traj = activeTraj[p.id];
        if (!traj || !traj.waypoints || traj.waypoints.length === 0) return;

        const col = TC[p.posType] || '#88aaff';
        // Draw dashed path through all waypoints
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = col + 'aa';
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(traj.startX, traj.startY);
        traj.waypoints.forEach(wp => ctx.lineTo(wp.x, wp.y));
        ctx.stroke();

        // Draw waypoint dots (intermediate stops)
        if (!traj.simple && traj.waypoints.length > 1) {
          traj.waypoints.slice(0, -1).forEach(wp => {
            ctx.setLineDash([]);
            ctx.fillStyle = col + 'cc';
            ctx.beginPath();
            ctx.arc(wp.x, wp.y, 3, 0, Math.PI * 2);
            ctx.fill();
          });
        }

        // Arrowhead at the final destination
        const lastWp = traj.waypoints[traj.waypoints.length - 1];
        const prevPt = traj.waypoints.length > 1
          ? traj.waypoints[traj.waypoints.length - 2]
          : { x: traj.startX, y: traj.startY };
        const angle = Math.atan2(lastWp.y - prevPt.y, lastWp.x - prevPt.x);
        const headLen = 9;
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(lastWp.x, lastWp.y);
        ctx.lineTo(
          lastWp.x - headLen * Math.cos(angle - Math.PI / 6),
          lastWp.y - headLen * Math.sin(angle - Math.PI / 6)
        );
        ctx.moveTo(lastWp.x, lastWp.y);
        ctx.lineTo(
          lastWp.x - headLen * Math.cos(angle + Math.PI / 6),
          lastWp.y - headLen * Math.sin(angle + Math.PI / 6)
        );
        ctx.stroke();
        ctx.restore();
      });
    }

    // Opponent/Enemy Players
    enemiesRef.current.forEach(ep => {
      ctx.beginPath(); ctx.arc(ep.cx, ep.cy, ICON_R_NORMAL, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.4)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '800 11.5px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.fillText(POS_LABEL[ep.posType] || ep.posType, ep.cx, ep.cy);
    });

    // Home Team Players
    [...players].sort((a, b) => (a.id === dragPid ? 1 : b.id === dragPid ? -1 : 0)).forEach(p => {
      const roleId = assignedRoles[p.id];
      const roleObj = roleId ? getRole(roleId, playerRoles) : null;
      const isD = dragPid === p.id && dragging;
      const col = TC[p.posType] || '#888', bdr = TB[p.posType] || '#444';
      const R = isD ? ICON_R_DRAG : ICON_R_NORMAL;
      const instrList = playerInstructions[p.id] || [];
      const isPinned = Boolean(phase && phasePins?.[phase]?.[p.id]);

      // Token pitch drop shadow (radius != 18)
      ctx.beginPath();
      ctx.arc(p.cx + 1.5, p.cy + 2.5, R + 1.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
      ctx.fill();

      ctx.beginPath(); ctx.arc(p.cx, p.cy, R, 0, Math.PI * 2);
      if (roleId) {
        ctx.fillStyle = overTrash && isD ? '#dc2626' : (isD ? lighten(col) : col);
        ctx.fill(); ctx.strokeStyle = isD ? '#ffffff' : bdr; ctx.lineWidth = isD ? 2.6 : 2.2; ctx.stroke();

        // Subtle inner collar highlight (radius R - 3 != 18)
        ctx.beginPath();
        ctx.arc(p.cx, p.cy, R - 3, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)'; ctx.lineWidth = 1.8; ctx.setLineDash([5, 3]); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.font = '800 11.5px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = roleId ? '#ffffff' : 'rgba(255,255,255,.78)';
      ctx.fillText(p.rosterPlayerName || POS_LABEL[p.posType] || p.posType, p.cx, p.cy);

      // Role short & instruction micro-tag below token
      if (roleObj?.short || instrList.length > 0) {
        const instrShort = instrList.length > 0 ? (PLAYER_INSTRUCTIONS[instrList[0]]?.short || '') : '';
        const tagText = [roleObj?.short, instrShort].filter(Boolean).join('·');
        ctx.font = '700 8.5px monospace';
        ctx.fillStyle = 'rgba(226, 232, 240, 0.88)';
        ctx.fillText(tagText, p.cx, p.cy + R + 7.5);
      }

      // Custom Phase Pin indicator dot on top-left shoulder
      if (isPinned) {
        ctx.beginPath();
        ctx.arc(p.cx - R * 0.72, p.cy - R * 0.72, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#f43f5e';
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Duty indicator badge (D / S / A) for assigned outfield players
      if (roleId && p.posType !== 'GK') {
        const dutyKey = roleDuties[p.id] || 'support';
        const dutyMeta = DUTY_MODIFIERS[dutyKey] || DUTY_MODIFIERS.support;
        const bx = p.cx + R * 0.72;
        const by = p.cy - R * 0.72;
        ctx.beginPath();
        ctx.arc(bx, by, 6.2, 0, Math.PI * 2);
        ctx.fillStyle = dutyMeta.color;
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.font = '800 8px monospace';
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(dutyMeta.short, bx, by + 0.3);
      }
    });

    // Interactive Match Football
    if (overlays.ball !== false && ball) {
      const bx = gx(ball.x);
      const by = gy(ball.y);
      const isBallDrag = dragPid === 'ball' && dragging;
      const br = isBallDrag ? 9 : 7.5;

      if (isBallDrag) {
        ctx.beginPath();
        ctx.arc(bx, by, br + 4.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
        ctx.fill();
      }
      // Pitch shadow
      ctx.beginPath();
      ctx.arc(bx + 1.5, by + 2, br + 0.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      ctx.fill();

      // White ball sphere
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = '#f8fafc';
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Classic pentagon + seam spokes
      ctx.beginPath();
      for (let i = 0; i <= 5; i++) {
        const idx = i % 5;
        const a = (idx * 2 * Math.PI) / 5 - Math.PI / 2;
        const px = bx + Math.cos(a) * (br * 0.42);
        const py = by + Math.sin(a) * (br * 0.42);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.fillStyle = '#0f172a';
      ctx.fill();

      ctx.beginPath();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 5; i++) {
        const a = (i * 2 * Math.PI) / 5 - Math.PI / 2;
        ctx.moveTo(bx + Math.cos(a) * (br * 0.42), by + Math.sin(a) * (br * 0.42));
        ctx.lineTo(bx + Math.cos(a) * br, by + Math.sin(a) * br);
      }
      ctx.stroke();
    }

    ctx.restore();
  // trajRef & enemiesRef read latest simulation frames without stale closure
  }, [players, assignedRoles, roleDuties, playerInstructions, phasePins, playerRoles, overlays, ball, phase, tacticalAnalysis.restDefenseCount, dragRef, isLandscape]);

  useEffect(() => { renderPitchRef.current = renderPitch; }, [renderPitch]);

  const {
    isAIChatOpen, setIsAIChatOpen, chatHistory, chatInput, setChatInput, chatBusy, sendChatMessage
  } = useAIChat(curFId, assignedRoles, showToast);

  const {
    isSaveOpen, setIsSaveOpen, isLoadOpen, setIsLoadOpen, saveName, setSaveName, saveNote, setSaveNote,
    allSaves, saveTacticToStorage, loadTacticFromStorage, deleteSaveFromStorage
  } = useTacticStorage({
    curFId, setCurFId, players, setPlayers, enemies, setEnemies, assignedRoles, setAssignedRoles,
    roleDuties, setRoleDuties, playerInstructions, setPlayerInstructions, phasePins, setPhasePins,
    activeStyleId, setActiveStyleId, teamModifiers, setTeamModifiers,
    enemyFId, setEnemyFId, ball, setBall, overlays, setOverlays, drawingPaths, setDrawingPaths,
    customFormations,
    stopSim, showToast, scenario, serverTactics: savedTactics
  });

  const onDown = (mx, my) => dragDown(mx, my, () => { if (animRef.current) animRef.current.running = false; });
  const onMove = (mx, my, cx, cy) => dragMove(mx, my, cx, cy, trashRef.current?.getBoundingClientRect());
  const onUp = dragUp;

  useEffect(() => { renderPitch(); }, [renderPitch]);
  useEffect(() => { redrawDrawings(drawcRef.current); }, [zoom, drawingPaths, redrawDrawings]);

  const changeFormation = (fid) => {
    stopSim(); setCurFId(fid); setAssignedRoles({}); setRoleDuties({}); setPlayerInstructions({}); setPhasePins({}); setEnemyPins({});
    setActiveStyleId(null); setTeamModifiers(DEFAULT_TEAM_MODIFIERS);
    const targetF = activeFormations[fid] || STATIC_FORMATIONS[fid];
    if (targetF) {
      setPlayers(targetF.players.map(p => ({ ...p, cx: gx(p.x), cy: gy(p.y) })));
    }
    if (showEnemyInBase) {
      setShowEnemyInBase(false);
    }
  };

  const applyStyle = (styleId) => {
    stopSim();
    const style = activePresets[styleId] || STATIC_STYLE_PRESETS[styleId];
    if (!style) return;
    setCurFId(style.formation);
    const targetF = activeFormations[style.formation] || STATIC_FORMATIONS[style.formation];
    if (targetF) {
      setPlayers(targetF.players.map(p => ({ ...p, cx: gx(p.x), cy: gy(p.y) })));
    }
    setAssignedRoles({ ...style.roles });
    setRoleDuties({});
    setPlayerInstructions({});
    setPhasePins({});
    const normMod = normalizeStyleModifier(style.modifiers || style.parameters);
    setTeamModifiers(normMod
      ? { widthMult: normMod.widthMult, depthMult: normMod.depthMult, pressBoost: normMod.pressBoost }
      : DEFAULT_TEAM_MODIFIERS);
    setActiveStyleId(styleId);
    setIsStyleModalOpen(false);
    showToast(`Gaya bermain: ${style.name}`, '#16a34a');
  };

  const doFullReset = () => {
    stopSim(); setAssignedRoles({}); setRoleDuties({}); setPlayerInstructions({}); setPhasePins({}); setEnemyPins({});
    setActiveStyleId(null); setTeamModifiers(DEFAULT_TEAM_MODIFIERS);
    setEnemyFId(''); setShowEnemyInBase(false); setBall(DEFAULT_BALL);
    const baseF = activeFormations[curFId] || STATIC_FORMATIONS[curFId];
    if (baseF) {
      setPlayers(baseF.players.map(p => ({ ...p, cx: gx(p.x), cy: gy(p.y) })));
    }
    setIsResetConfirmOpen(false); showToast('Di-reset ke awal', '#16a34a');
  };

  const handleSaveCustomFormation = (name) => {
    const saved = saveCustomFormation(name, players);
    if (!saved) return;
    setCustomFormations(getCustomFormations());
    setCurFId(saved.id);
    showToast(`Formasi "${saved.name}" tersimpan`, '#16a34a');
  };

  const handleDeleteCustomFormation = (fid) => {
    deleteCustomFormation(fid);
    setCustomFormations(getCustomFormations());
    changeFormation('433');
    showToast('Formasi custom dihapus', '#6b7280');
  };

  const handleToggleEnemyInBase = () => {
    setShowEnemyInBase(prev => {
      const next = !prev;
      if (next) {
        spawnPreviewEnemies(gx, gy);
      } else if (phase === null) {
        setEnemies([]);
      }
      return next;
    });
  };

  const handleEnemyFormationChange = (nextFid) => {
    setEnemyFId(nextFid);
    setEnemyPins({});
    if (showEnemyInBase && phase === null) {
      spawnPreviewEnemies(gx, gy, nextFid || null);
    }
  };

  const handleResetPhasePins = () => {
    setPhasePins({});
    setEnemyPins({});
    showToast('Pin posisi fase direset', '#6b7280');
  };

  const handleClearSinglePhasePin = (activePh, pid) => {
    setPhasePins(prev => {
      const nextPhase = { ...(prev[activePh] || {}) };
      delete nextPhase[pid];
      return { ...prev, [activePh]: nextPhase };
    });
  };

  const handleAddToken = () => {
    if (players.length >= 11) return;
    const maxId = players.reduce((m, p) => Math.max(m, Number(p.id) || 0), 0);
    setPlayers(prev => [
      ...prev,
      { id: maxId + 1, posType: 'CM', side: 'center', x: 0.5, y: 0.55, cx: gx(0.5), cy: gy(0.55) },
    ]);
    showToast('Pemain ditambahkan ke papan', '#0ea5e9');
  };

  const startHoldReset = () => {
    setIsHoldingReset(true);
    resetHoldRef.current.start = null;
    const tick = (ts) => {
      resetHoldRef.current.start ??= ts;
      const pct = Math.min(100, ((ts - resetHoldRef.current.start) / 1000) * 100);
      setResetHoldProgress(pct);
      if (pct >= 100) { doFullReset(); cancelHoldReset(); return; }
      resetHoldRef.current.raf = requestAnimationFrame(tick);
    };
    resetHoldRef.current.raf = requestAnimationFrame(tick);
  };
  const cancelHoldReset = () => { setIsHoldingReset(false); setResetHoldProgress(0); if (resetHoldRef.current.raf) cancelAnimationFrame(resetHoldRef.current.raf); };

  return (
    <div className="app-container">
      <Head title="Papan Taktik" />
      <Header
        curFId={curFId} changeFormation={changeFormation} activeStyleId={activeStyleId} setIsStyleModalOpen={setIsStyleModalOpen}
        clearStyle={() => { setActiveStyleId(null); setTeamModifiers(DEFAULT_TEAM_MODIFIERS); showToast('Gaya bermain dilepas', '#6b7280'); }}
        isSettingsOpen={isSettingsOpen} setIsSettingsOpen={setIsSettingsOpen}
        setIsAIChatOpen={setIsAIChatOpen}
        aiAssistantEnabled={aiAssistantEnabled}
        onInstallClick={promptInstall}
        isInstalled={isInstalled}
        isOnline={isOnline}
        stylePresets={activePresets}
        customFormations={customFormations}
        detectedShape={detectedShape}
        onSaveCustomFormation={handleSaveCustomFormation}
        onDeleteCustomFormation={handleDeleteCustomFormation}
      />
      <PitchCanvas
        zoom={zoom} mcRef={mcRef} drawcRef={drawcRef} trashRef={trashRef}
        drawTool={drawTool} dragId={dragUi.id} dragIsEnemy={dragUi.isEnemy} overTrash={dragUi.overTrash}
        isLandscape={isLandscape} getPointerCoords={getPointerCoords} onDown={onDown} onMove={onMove} onUp={onUp}
        onDrawStart={handleDrawStart} onDrawMove={handleDrawMove} onDrawEnd={handleDrawEnd}
        phase={phase} triggerPhase={(ph) => simTrigger(ph, gx, gy)}
        resetBaseShape={() => resetToBaseShape(gx, gy)}
        isCycling={isCycling} toggleAutoCycle={() => toggleAutoCycle(gx, gy)}
        simSpd={simSpd} setSimSpd={setSimSpd}
        enemyFId={enemyFId} setEnemyFId={handleEnemyFormationChange}
        customFormations={customFormations}
        hasPhasePins={hasPhasePins} onResetPhasePins={handleResetPhasePins}
        showEnemyInBase={showEnemyInBase} onToggleEnemyInBase={handleToggleEnemyInBase}
        tacticalAnalysis={tacticalAnalysis}
        playerCount={players.length}
        onAddToken={handleAddToken}
        teamModifiers={teamModifiers} setTeamModifiers={setTeamModifiers}
        overlays={overlays} setOverlays={setOverlays} setZoom={setZoom}
        roster={roster} addPlayer={addPlayer} addPlayers={addPlayers} deletePlayer={deletePlayer}
        scenario={scenario}
        setIsBrowserOpen={setIsBrowserOpen} setIsSaveOpen={setIsSaveOpen} setIsLoadOpen={setIsLoadOpen}
        renderPitch={renderPitch}
        redrawDrawings={redrawDrawings}
      />
      <BottomBar
        drawTool={drawTool} setDrawTool={setDrawTool} drawColor={drawColor} setDrawColor={setDrawColor}
        clearDrawings={() => { clearDrawings(drawcRef.current); showToast('Coretan dihapus', '#6b7280'); }}
        undoDrawing={() => { undoDrawing(drawcRef.current); }}
        isHoldingReset={isHoldingReset} startHoldReset={startHoldReset} cancelHoldReset={cancelHoldReset} resetHoldProgress={resetHoldProgress}
      />
      <div className={`toast ${toastData.show ? 'show' : ''}`}>
        <div className="t-dot" style={{ background: toastData.col }}></div>
        <span>{toastData.msg}</span>
      </div>
      <AllModals
        isTutorialOpen={isTutorialOpen} setIsTutorialOpen={setIsTutorialOpen}
        selectedPlayer={selectedPlayer} setSelectedPlayer={setSelectedPlayer}
        pendingRole={pendingRole} setPendingRole={setPendingRole} setAssignedRoles={setAssignedRoles}
        roleDuties={roleDuties} setRoleDuties={setRoleDuties}
        playerInstructions={playerInstructions} setPlayerInstructions={setPlayerInstructions}
        activePhase={phase} phasePins={phasePins} onClearPhasePin={handleClearSinglePhasePin}
        isStyleModalOpen={isStyleModalOpen} setIsStyleModalOpen={setIsStyleModalOpen}
        applyStyle={applyStyle} activeStyleId={activeStyleId} stylePresets={activePresets}
        isBrowserOpen={isBrowserOpen} setIsBrowserOpen={setIsBrowserOpen} playerRoles={playerRoles}
        isSaveOpen={isSaveOpen} setIsSaveOpen={setIsSaveOpen}
        saveName={saveName} setSaveName={setSaveName}
        saveNote={saveNote} setSaveNote={setSaveNote}
        saveTacticToStorage={saveTacticToStorage}
        isLoadOpen={isLoadOpen} setIsLoadOpen={setIsLoadOpen}
        loadTacticFromStorage={loadTacticFromStorage}
        deleteSaveFromStorage={deleteSaveFromStorage}
        allSaves={allSaves}
        isAIChatOpen={isAIChatOpen} setIsAIChatOpen={setIsAIChatOpen}
        chatHistory={chatHistory} chatInput={chatInput} setChatInput={setChatInput}
        chatBusy={chatBusy} sendChatMessage={sendChatMessage}
        isResetConfirmOpen={isResetConfirmOpen} setIsResetConfirmOpen={setIsResetConfirmOpen}
        doFullReset={doFullReset}
        roster={roster} setPlayers={setPlayers}
        aiAssistantEnabled={aiAssistantEnabled}
      />
      <PWAInstallModal
        isOpen={showInstallGuide}
        onClose={() => setShowInstallGuide(false)}
        isInstalled={isInstalled}
        isIOS={isIOS}
        isInstallable={isInstallable}
        onInstall={promptInstall}
      />
    </div>
  );
}
