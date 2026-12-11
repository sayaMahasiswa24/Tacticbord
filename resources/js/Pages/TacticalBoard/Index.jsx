import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Head, usePage } from '@inertiajs/react';
import { FORMATIONS as STATIC_FORMATIONS, TC, TB, POS_LABEL, ICON_R_NORMAL, ICON_R_DRAG, ZBANDS, STYLE_PRESETS as STATIC_STYLE_PRESETS } from '../../data/tacticData';
import { lighten } from '../../utils/helpers';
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

  // Formation registry (server props or static fallback)
  const activeFormations = { ...STATIC_FORMATIONS, ...(formations || {}) };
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
  const [activeStyleId, setActiveStyleId] = useState(null);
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
  const { phase, triggerPhase: simTrigger, stopSim, startLoop, animRef, trajectories } = useSimulation(
    players, setPlayers, enemies, setEnemies, assignedRoles, activeStyleId, simSpd, () => renderPitchRef.current?.(), curFId
  );
  useEffect(() => { startLoopRef.current = startLoop; }, [startLoop]);

  // Keep a ref so renderPitch always reads the latest trajectories without stale closure
  const trajRef = useRef({});
  useEffect(() => { trajRef.current = trajectories; }, [trajectories]);

  const scenario = useScenario(players, setPlayers, drawingPaths, setDrawingPaths, () => renderPitchRef.current?.());

  const { dragRef, dragUi, onDown: dragDown, onMove: dragMove, onUp: dragUp } = useDragAndDrop(
    players, setPlayers, assignedRoles, setAssignedRoles, setSelectedPlayer, setPendingRole,
    () => startLoopRef.current?.(),
    () => renderPitchRef.current?.(),
    PX, PY, PW, PH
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

    // Pitch Background and Grass Stripes
    ctx.fillStyle = '#1a5c2e'; ctx.fillRect(0, 0, CW, CH);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#1a5c2e' : '#1e6834';
      ctx.fillRect(PX, PY + i * PH / 6, PW, PH / 6);
    }

    // Field Lines
    ctx.strokeStyle = 'rgba(255,255,255,.32)';
    ctx.fillStyle = 'rgba(255,255,255,.32)';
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

    // Passing Lane Overlays
    if (overlays.pass) {
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < players.length; i++) {
        for (let j = i + 1; j < players.length; j++) {
          const dx = players[i].cx - players[j].cx;
          const dy = players[i].cy - players[j].cy;
          if (Math.hypot(dx, dy) < 160) {
            ctx.moveTo(players[i].cx, players[i].cy);
            ctx.lineTo(players[j].cx, players[j].cy);
          }
        }
      }
      ctx.stroke();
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
      const isD = dragPid === p.id && dragging;
      const col = TC[p.posType] || '#888', bdr = TB[p.posType] || '#444';
      const R = isD ? ICON_R_DRAG : ICON_R_NORMAL;
      ctx.beginPath(); ctx.arc(p.cx, p.cy, R, 0, Math.PI * 2);
      if (roleId) {
        ctx.fillStyle = overTrash && isD ? '#dc2626' : (isD ? lighten(col) : col);
        ctx.fill(); ctx.strokeStyle = bdr; ctx.lineWidth = isD ? 2.6 : 2.2; ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.45)'; ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)'; ctx.lineWidth = 1.8; ctx.setLineDash([5, 3]); ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.font = '800 11.5px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = roleId ? '#ffffff' : 'rgba(255,255,255,.7)'; 
      ctx.fillText(p.rosterPlayerName || POS_LABEL[p.posType] || p.posType, p.cx, p.cy);
    });
    ctx.restore();
  // trajRef is a ref so no need to include in dependency array — it's always current
  }, [players, assignedRoles, overlays, dragRef, isLandscape]);

  useEffect(() => { renderPitchRef.current = renderPitch; }, [renderPitch]);

  const {
    isAIChatOpen, setIsAIChatOpen, chatHistory, chatInput, setChatInput, chatBusy, sendChatMessage
  } = useAIChat(curFId, assignedRoles, showToast);

  const {
    isSaveOpen, setIsSaveOpen, isLoadOpen, setIsLoadOpen, saveName, setSaveName, saveNote, setSaveNote,
    allSaves, saveTacticToStorage, loadTacticFromStorage, deleteSaveFromStorage
  } = useTacticStorage({
    curFId, setCurFId, players, setPlayers, enemies, setEnemies, assignedRoles, setAssignedRoles,
    activeStyleId, setActiveStyleId, overlays, setOverlays, drawingPaths, setDrawingPaths,
    stopSim, showToast, scenario, serverTactics: savedTactics
  });

  const onDown = (mx, my) => dragDown(mx, my, () => { if (animRef.current) animRef.current.running = false; });
  const onMove = (mx, my, cx, cy) => dragMove(mx, my, cx, cy, trashRef.current?.getBoundingClientRect());
  const onUp = dragUp;

  useEffect(() => { renderPitch(); }, [renderPitch]);
  useEffect(() => { redrawDrawings(drawcRef.current); }, [zoom, drawingPaths, redrawDrawings]);

  const changeFormation = (fid) => {
    stopSim(); setCurFId(fid); setAssignedRoles({}); setActiveStyleId(null);
    const targetF = activeFormations[fid] || STATIC_FORMATIONS[fid];
    if (targetF) {
      setPlayers(targetF.players.map(p => ({ ...p, cx: gx(p.x), cy: gy(p.y) })));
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
    setActiveStyleId(styleId);
    setIsStyleModalOpen(false);
    showToast(`Gaya bermain: ${style.name}`, '#16a34a');
  };

  const doFullReset = () => {
    stopSim(); setAssignedRoles({});
    const baseF = activeFormations[curFId] || STATIC_FORMATIONS[curFId];
    if (baseF) {
      setPlayers(baseF.players.map(p => ({ ...p, cx: gx(p.x), cy: gy(p.y) })));
    }
    setIsResetConfirmOpen(false); showToast('Di-reset ke awal', '#16a34a');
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
        clearStyle={() => { setActiveStyleId(null); showToast('Gaya bermain dilepas', '#6b7280'); }}
        isSettingsOpen={isSettingsOpen} setIsSettingsOpen={setIsSettingsOpen}
        setIsAIChatOpen={setIsAIChatOpen}
        aiAssistantEnabled={aiAssistantEnabled}
        onInstallClick={promptInstall}
        isInstalled={isInstalled}
        isOnline={isOnline}
        stylePresets={activePresets}
      />
      <PitchCanvas
        zoom={zoom} mcRef={mcRef} drawcRef={drawcRef} trashRef={trashRef}
        drawTool={drawTool} dragId={dragUi.id} overTrash={dragUi.overTrash}
        isLandscape={isLandscape} getPointerCoords={getPointerCoords} onDown={onDown} onMove={onMove} onUp={onUp}
        onDrawStart={handleDrawStart} onDrawMove={handleDrawMove} onDrawEnd={handleDrawEnd}
        phase={phase} triggerPhase={(ph) => simTrigger(ph, gx, gy)} simSpd={simSpd} setSimSpd={setSimSpd}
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
