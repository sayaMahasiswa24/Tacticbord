import React, { useEffect, useRef, useState } from 'react';
import PitchSidebar from '../layout/PitchSidebar';
import RightSidebar from '../layout/RightSidebar';

// Dimensi logis lapangan (portrait mode)
const CANVAS_W = 460;
const CANVAS_H = 580;

// DPR di-clamp maksimal 3 agar tidak OOM di monitor 4K
function getSafeDPR() {
  return Math.min(window.devicePixelRatio || 1, 3);
}

const PitchCanvas = ({
  zoom, setZoom,
  mcRef, drawcRef, trashRef,
  drawTool, dragId, dragIsEnemy = false, overTrash,
  isLandscape, getPointerCoords,
  onDown, onMove, onUp,
  onDrawStart, onDrawMove, onDrawEnd,
  phase, triggerPhase, resetBaseShape,
  isCycling, toggleAutoCycle,
  simSpd, setSimSpd,
  enemyFId, setEnemyFId,
  customFormations,
  hasPhasePins, onResetPhasePins,
  showEnemyInBase, onToggleEnemyInBase,
  tacticalAnalysis = null,
  playerCount = 11,
  onAddToken,
  teamModifiers, setTeamModifiers,
  overlays, setOverlays,
  roster, addPlayer, addPlayers, deletePlayer,
  scenario,
  setIsBrowserOpen, setIsSaveOpen, setIsLoadOpen,
  renderPitch, redrawDrawings
}) => {

  // ── Dimensi kanvas fisik (piksel) berdasarkan orientasi & DPR aman ─────────
  const dpr = getSafeDPR();
  const logicalW = isLandscape ? CANVAS_H : CANVAS_W;
  const logicalH = isLandscape ? CANVAS_W : CANVAS_H;
  const canvasW = Math.round(logicalW * dpr);
  const canvasH = Math.round(logicalH * dpr);

  // Pantau perubahan dpr (misal laptop pindah ke monitor eksternal)
  const [, setDprTick] = useState(0);
  useEffect(() => {
    const update = () => setDprTick(t => t + 1);
    const mql = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, []);

  // ── Touch event listeners (attach once, read latest handlers via ref) ─────
  const handlersRef = useRef({ getPointerCoords, onDown, onMove, onUp, onDrawStart, onDrawMove, onDrawEnd, dragId, drawTool });
  useEffect(() => {
    handlersRef.current = { getPointerCoords, onDown, onMove, onUp, onDrawStart, onDrawMove, onDrawEnd, dragId, drawTool };
  });

  useEffect(() => {
    const canvasMC = mcRef.current;
    const canvasDC = drawcRef.current;
    if (!canvasMC || !canvasDC) return;

    let touchDragging = false;

    const handleTouchStartMC = (e) => {
      const h = handlersRef.current;
      const t = e.touches[0];
      const { x, y } = h.getPointerCoords(t.clientX, t.clientY);
      if (h.onDown(x, y)) {
        touchDragging = true;
        e.preventDefault();
      }
    };
    const handleTouchMoveMC = (e) => {
      const h = handlersRef.current;
      const t = e.touches[0];
      const { x, y } = h.getPointerCoords(t.clientX, t.clientY);
      h.onMove(x, y, t.clientX, t.clientY);
      if (touchDragging || h.dragId !== null) e.preventDefault();
    };
    const handleTouchEndMC = (e) => {
      touchDragging = false;
      const h = handlersRef.current;
      const t = e.changedTouches[0];
      const { x, y } = h.getPointerCoords(t.clientX, t.clientY);
      h.onUp(x, y, t.clientX, t.clientY);
    };
    const handleTouchStartDC = (e) => {
      const h = handlersRef.current;
      if (h.drawTool === 'select') return;
      const t = e.touches[0];
      const { x, y } = h.getPointerCoords(t.clientX, t.clientY);
      h.onDrawStart(x, y);
      e.preventDefault();
    };
    const handleTouchMoveDC = (e) => {
      const h = handlersRef.current;
      if (h.drawTool === 'select') return;
      const t = e.touches[0];
      const { x, y } = h.getPointerCoords(t.clientX, t.clientY);
      h.onDrawMove(x, y, canvasDC);
      e.preventDefault();
    };
    const handleTouchEndDC = () => {
      const h = handlersRef.current;
      if (h.drawTool !== 'select') h.onDrawEnd(canvasDC);
    };

    canvasMC.addEventListener('touchstart', handleTouchStartMC, { passive: false });
    canvasMC.addEventListener('touchmove', handleTouchMoveMC, { passive: false });
    canvasMC.addEventListener('touchend', handleTouchEndMC);
    canvasDC.addEventListener('touchstart', handleTouchStartDC, { passive: false });
    canvasDC.addEventListener('touchmove', handleTouchMoveDC, { passive: false });
    canvasDC.addEventListener('touchend', handleTouchEndDC);

    return () => {
      canvasMC.removeEventListener('touchstart', handleTouchStartMC);
      canvasMC.removeEventListener('touchmove', handleTouchMoveMC);
      canvasMC.removeEventListener('touchend', handleTouchEndMC);
      canvasDC.removeEventListener('touchstart', handleTouchStartDC);
      canvasDC.removeEventListener('touchmove', handleTouchMoveDC);
      canvasDC.removeEventListener('touchend', handleTouchEndDC);
    };
  }, [mcRef, drawcRef]);

  // ── Fit-to-container: lapangan selalu proporsional di semua device ─────────
  const wrapRef = useRef(null);
  const [wrapSize, setWrapSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      setWrapSize({ w: r.width, h: r.height });
    }
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setWrapSize(prev => {
          if (Math.abs(prev.w - rect.width) < 0.5 && Math.abs(prev.h - rect.height) < 0.5) return prev;
          return { w: rect.width, h: rect.height };
        });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Rasio lebar/tinggi lapangan: portrait = 460/580, landscape = 580/460
  const pitchRatio = isLandscape ? CANVAS_H / CANVAS_W : CANVAS_W / CANVAS_H;
  // Padding aman 8px agar tidak pernah terpotong / memicu scrollbar saat zoom 1.0
  const availW = Math.max((wrapSize.w || CANVAS_W) - 8, 10);
  const availH = Math.max((wrapSize.h || CANVAS_H) - 8, 10);
  let baseW = availW;
  let baseH = availH;
  if (baseW > 0 && baseH > 0) {
    if (baseW / baseH > pitchRatio) {
      baseW = baseH * pitchRatio;
    } else {
      baseH = baseW / pitchRatio;
    }
  }
  const finalW = Math.floor(Math.max(baseW * zoom, 10));
  const finalH = Math.floor(Math.max(baseH * zoom, 10));

  useEffect(() => {
    if (mcRef.current) {
      renderPitch?.();
    }
    if (drawcRef.current) {
      redrawDrawings?.(drawcRef.current);
    }
  }, [canvasW, canvasH, finalW, finalH, isLandscape, renderPitch, redrawDrawings, mcRef, drawcRef]);

  const drawingTouchAction = drawTool !== 'select' ? 'none' : 'auto';
  const isDraggingPlayer = dragId !== null && dragId !== 'ball' && !dragIsEnemy;

  return (
    <div className="main">
      <div className="pitch-col">
        <PitchSidebar
          phase={phase} triggerPhase={triggerPhase} resetBaseShape={resetBaseShape}
          isCycling={isCycling} toggleAutoCycle={toggleAutoCycle}
          simSpd={simSpd} setSimSpd={setSimSpd}
          enemyFId={enemyFId} setEnemyFId={setEnemyFId}
          customFormations={customFormations}
          hasPhasePins={hasPhasePins} onResetPhasePins={onResetPhasePins}
          showEnemyInBase={showEnemyInBase} onToggleEnemyInBase={onToggleEnemyInBase}
          teamModifiers={teamModifiers} setTeamModifiers={setTeamModifiers}
          overlays={overlays} setOverlays={setOverlays}
          zoom={zoom} setZoom={setZoom}
        />
        <RightSidebar
          roster={roster} addPlayer={addPlayer} addPlayers={addPlayers}
          deletePlayer={deletePlayer}
          scenario={scenario}
          setIsBrowserOpen={setIsBrowserOpen}
          setIsSaveOpen={setIsSaveOpen}
          setIsLoadOpen={setIsLoadOpen}
        />

        {/* ── Lapangan + kanvas gambar ── */}
        <div
          className="pitch-wrap"
          ref={wrapRef}
          style={{ overflow: zoom > 1.02 ? 'auto' : 'hidden' }}
        >
          <div
            className="canvas-zoom-wrapper"
            style={{
              width: `${finalW}px`,
              height: `${finalH}px`,
              margin: 'auto',
              flexShrink: 0,
              position: 'relative',
            }}
          >
            {/* Kanvas utama: lapangan + pion pemain */}
            <canvas
              ref={mcRef}
              id="mc"
              width={canvasW}
              height={canvasH}
              style={{ touchAction: drawingTouchAction }}
              onMouseDown={(e) => {
                const { x, y } = getPointerCoords(e.clientX, e.clientY);
                if (onDown(x, y)) e.preventDefault();
              }}
              onMouseMove={(e) => {
                const { x, y } = getPointerCoords(e.clientX, e.clientY);
                onMove(x, y, e.clientX, e.clientY);
              }}
              onMouseUp={(e) => {
                const { x, y } = getPointerCoords(e.clientX, e.clientY);
                onUp(x, y, e.clientX, e.clientY);
              }}
            />
            {/* Kanvas anotasi: garis taktik & panah */}
            <canvas
              ref={drawcRef}
              id="drawc"
              width={canvasW}
              height={canvasH}
              className={drawTool !== 'select' ? 'pen-active' : ''}
              style={{
                touchAction: drawingTouchAction,
                pointerEvents: drawTool === 'select' ? 'none' : 'auto',
              }}
              onMouseDown={(e) => {
                const { x, y } = getPointerCoords(e.clientX, e.clientY);
                onDrawStart(x, y);
              }}
              onMouseMove={(e) => {
                const { x, y } = getPointerCoords(e.clientX, e.clientY);
                onDrawMove(x, y, drawcRef.current);
              }}
              onMouseUp={() => onDrawEnd(drawcRef.current)}
              onMouseLeave={() => onDrawEnd(drawcRef.current)}
            />
          </div>
        </div>

        {/* ── Live FM24 Rest Defence / Tactical Warning Strip ── */}
        {tacticalAnalysis && (
          <div className={`tactic-health-strip ${tacticalAnalysis.warnings.length > 0 ? 'warn' : 'ok'}`}>
            <span className="ths-stat">RD: {tacticalAnalysis.restDefenseCount}</span>
            <span className="ths-msg">
              {tacticalAnalysis.warnings.length > 0
                ? tacticalAnalysis.warnings[0]
                : 'Struktur & lebar seimbang'}
            </span>
          </div>
        )}

        {/* ── Hint bar ── */}
        <div className="hint-bar">
          <span><i className="ti ti-drag-drop" /> Seret pion atau bola · Ketuk pilih peran</span>
          {playerCount < 11 && onAddToken && (
            <button type="button" className="hint-add-token" onClick={onAddToken}>
              + Pemain
            </button>
          )}
        </div>

        {/* ── Playback controls untuk Scenario / Fase ── */}
        {scenario && scenario.layers.length > 0 && (
          <div className="playback-controls">
            <button
              className="playback-btn"
              onClick={scenario.prevPhase}
              disabled={scenario.currentLayerIndex === 0}
              style={{ opacity: scenario.currentLayerIndex === 0 ? 0.3 : 1 }}
              aria-label="Fase sebelumnya"
            >
              <i className="ti ti-player-skip-back" />
            </button>

            {scenario.isPlaying && !scenario.isPaused ? (
              <button
                className="playback-btn playback-btn--play"
                onClick={scenario.pauseScenario}
                aria-label="Jeda"
              >
                <i className="ti ti-player-pause" />
              </button>
            ) : (
              <button
                className="playback-btn playback-btn--play"
                onClick={() => {
                  if (scenario.isPaused) scenario.resumeScenario();
                  else scenario.playScenario();
                }}
                aria-label="Putar"
              >
                <i className="ti ti-player-play" />
              </button>
            )}

            <button
              className="playback-btn"
              onClick={scenario.nextPhase}
              disabled={scenario.currentLayerIndex >= scenario.layers.length - 1}
              style={{ opacity: scenario.currentLayerIndex >= scenario.layers.length - 1 ? 0.3 : 1 }}
              aria-label="Fase berikutnya"
            >
              <i className="ti ti-player-skip-forward" />
            </button>

            <div className="playback-counter">
              Fase {scenario.currentLayerIndex + 1} / {scenario.layers.length}
            </div>
          </div>
        )}

        {/* ── Trash zone: muncul saat drag pion ── */}
        <div
          ref={trashRef}
          className={`trash-zone ${isDraggingPlayer ? 'show' : ''} ${overTrash ? 'hover' : ''}`}
        >
          <i className="ti ti-trash" />
        </div>
      </div>
    </div>
  );
};

export default PitchCanvas;
