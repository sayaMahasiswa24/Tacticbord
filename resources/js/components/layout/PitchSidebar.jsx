import React, { useState } from 'react';

const DEFAULT_MODIFIERS = { widthMult: 1, depthMult: 1 };
const EMPTY_OBJECT = {};

const PitchSidebar = ({
  phase, triggerPhase, resetBaseShape,
  isCycling = false, toggleAutoCycle,
  simSpd, setSimSpd,
  enemyFId = '', setEnemyFId,
  customFormations = EMPTY_OBJECT,
  hasPhasePins = false, onResetPhasePins,
  showEnemyInBase = false, onToggleEnemyInBase,
  teamModifiers = DEFAULT_MODIFIERS, setTeamModifiers,
  overlays, setOverlays,
  zoom, setZoom
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const phases = [
    { id: 'possession',     label: 'In Poss',  color: '#3b82f6', activeClass: 'sb-phase--poss' },
    { id: 'transition_pos', label: 'Counter',  color: '#f59e0b', activeClass: 'sb-phase--tp'   },
    { id: 'transition_neg', label: 'Press',    color: '#8b5cf6', activeClass: 'sb-phase--tn'   },
    { id: 'defense',        label: 'Out Poss', color: '#ef4444', activeClass: 'sb-phase--def'  },
  ];
  const activePhase = phases.find(p => p.id === phase);
  const widthMult = teamModifiers?.widthMult ?? 1;
  const depthMult = teamModifiers?.depthMult ?? 1;
  const hasCustomTeamMod = Math.abs(widthMult - 1) > 0.01 || Math.abs(depthMult - 1) > 0.01;

  return (
    <div className={`pitch-sidebar ${isExpanded ? 'expanded' : 'collapsed'}`}>
      <button
        className="sb-toggle"
        onClick={() => setIsExpanded(prev => !prev)}
        aria-label={isExpanded ? 'Tutup sidebar' : 'Buka sidebar'}
      >
        <i className={`ti ${isExpanded ? 'ti-chevron-left' : 'ti-chevron-right'}`}></i>
      </button>

      {!isExpanded && (
        <div className="sb-mini">
          <div
            className="sb-mini-dot"
            style={{ background: activePhase?.color || 'var(--txt3)' }}
            title={activePhase?.label || 'Base shape'}
          ></div>
          <span className="sb-mini-zoom">{zoom.toFixed(1)}×</span>
        </div>
      )}

      {isExpanded && (
        <div className="sb-content">
          <div className="sb-section">
            <div className="sb-section-header-row">
              <div className="sb-section-label" style={{ marginBottom: 0 }}>Fase</div>
              {hasPhasePins && onResetPhasePins && (
                <button
                  type="button"
                  className="sb-mini-reset"
                  onClick={onResetPhasePins}
                  title="Hapus pin posisi fase kustom"
                >
                  Reset Pin
                </button>
              )}
            </div>
            <div className="sb-phase-group">
              {resetBaseShape && (
                <button
                  className={`sb-phase-btn ${phase === null ? 'sb-phase--base' : ''}`}
                  onClick={resetBaseShape}
                  title="Kembali ke formasi dasar tanpa menghapus peran"
                >
                  <div className="sb-phase-dot" style={{ background: '#22c55e' }}></div>
                  <span className="sb-phase-label">Base Shape</span>
                </button>
              )}
              {phases.map(ph => (
                <button
                  key={ph.id}
                  className={`sb-phase-btn ${phase === ph.id ? ph.activeClass : ''}`}
                  onClick={() => triggerPhase(ph.id)}
                >
                  <div className="sb-phase-dot" style={{ background: ph.color }}></div>
                  <span className="sb-phase-label">{ph.label}</span>
                </button>
              ))}
              {toggleAutoCycle && (
                <button
                  className={`sb-overlay-btn sb-cycle-btn ${isCycling ? 'active' : ''}`}
                  onClick={toggleAutoCycle}
                  title="Putar siklus 4 fase otomatis"
                >
                  <i className={`ti ${isCycling ? 'ti-player-stop' : 'ti-player-play'}`} style={{ fontSize: 13 }}></i>
                  <span>{isCycling ? 'Stop Loop' : 'Auto 4 Fase'}</span>
                </button>
              )}
            </div>
          </div>

          {setEnemyFId && (
            <div className="sb-section">
              <div className="sb-section-label">Lawan</div>
              <select
                id="enemy-formation-select"
                name="enemy_formation"
                aria-label="Formasi lawan"
                className="sb-select"
                value={enemyFId}
                onChange={(e) => setEnemyFId(e.target.value)}
              >
                <option value="">Auto Counter</option>
                <option value="433">4-3-3</option>
                <option value="442">4-4-2</option>
                <option value="4231">4-2-3-1</option>
                <option value="4132">4-1-3-2</option>
                <option value="352">3-5-2</option>
                <option value="343">3-4-3</option>
                <option value="541">5-4-1</option>
                <option value="3241">3-2-4-1</option>
                <option value="4222">4-2-2-2</option>
                <option value="3421">3-4-2-1</option>
                <option value="4141">4-1-4-1</option>
                <option value="235">2-3-5</option>
                {Object.values(customFormations || {}).map(cf => (
                  <option key={cf.id} value={cf.id}>{cf.name}</option>
                ))}
              </select>
              {onToggleEnemyInBase && (
                <button
                  type="button"
                  className={`sb-overlay-btn sb-cycle-btn ${showEnemyInBase ? 'active' : ''}`}
                  onClick={onToggleEnemyInBase}
                  title="Tampilkan & geser pion lawan saat Base Shape"
                >
                  <span>Pion Lawan</span>
                </button>
              )}
            </div>
          )}

          {setTeamModifiers && (
            <div className="sb-section">
              <div className="sb-section-header-row">
                <div className="sb-section-label" style={{ marginBottom: 0 }}>Taktik Tim</div>
                {hasCustomTeamMod && (
                  <button
                    type="button"
                    className="sb-mini-reset"
                    onClick={() => setTeamModifiers(DEFAULT_MODIFIERS)}
                    title="Reset lebar & garis pertahanan"
                  >
                    Reset
                  </button>
                )}
              </div>
              <label className="sb-slider-row" htmlFor="team-width-slider">
                <span>Lebar</span>
                <span className="sb-slider-val">{Math.round(widthMult * 100)}%</span>
              </label>
              <input
                id="team-width-slider"
                name="team_width"
                type="range"
                min="0.7"
                max="1.2"
                step="0.05"
                value={widthMult}
                onChange={(e) => setTeamModifiers(prev => ({ ...(prev || DEFAULT_MODIFIERS), widthMult: parseFloat(e.target.value) }))}
                className="sb-range"
              />
              <label className="sb-slider-row" htmlFor="team-depth-slider">
                <span>Garis</span>
                <span className="sb-slider-val">{Math.round(depthMult * 100)}%</span>
              </label>
              <input
                id="team-depth-slider"
                name="team_depth"
                type="range"
                min="0.6"
                max="1.2"
                step="0.05"
                value={depthMult}
                onChange={(e) => setTeamModifiers(prev => ({ ...(prev || DEFAULT_MODIFIERS), depthMult: parseFloat(e.target.value) }))}
                className="sb-range"
              />
            </div>
          )}

          <div className="sb-section">
            <div className="sb-section-label">Speed</div>
            <div className="sb-speed-group">
              {[0.5, 1, 2].map(s => (
                <button
                  key={s}
                  className={`sb-speed-btn ${simSpd === s ? 'active' : ''}`}
                  onClick={() => setSimSpd(s)}
                >
                  {s}×
                </button>
              ))}
            </div>
          </div>

          <div className="sb-section">
            <div className="sb-section-label">Overlay</div>
            <div className="sb-overlay-group">
              <button
                className={`sb-overlay-btn ${overlays.zone ? 'active' : ''}`}
                onClick={() => setOverlays(p => ({ ...p, zone: !p.zone }))}
              >
                <i className="ti ti-layout-rows" style={{ fontSize: 13 }}></i>
                <span>Zona</span>
              </button>
              <button
                className={`sb-overlay-btn ${overlays.pass ? 'active' : ''}`}
                onClick={() => setOverlays(p => ({ ...p, pass: !p.pass }))}
              >
                <i className="ti ti-arrows-exchange" style={{ fontSize: 13 }}></i>
                <span>Pass</span>
              </button>
              <button
                className={`sb-overlay-btn ${overlays.ball !== false ? 'active' : ''}`}
                onClick={() => setOverlays(p => ({ ...p, ball: p.ball === false }))}
                title="Tampilkan / sembunyikan bola"
              >
                <span>Bola</span>
              </button>
              <button
                className={`sb-overlay-btn ${overlays.corridors ? 'active' : ''}`}
                onClick={() => setOverlays(p => ({ ...p, corridors: !p.corridors }))}
                title="Tampilkan 5 koridor Half-Space & Zone 14"
              >
                <span>5 Koridor</span>
              </button>
              <button
                className={`sb-overlay-btn ${overlays.darkPitch ? 'active' : ''}`}
                onClick={() => setOverlays(p => ({ ...p, darkPitch: !p.darkPitch }))}
                title="Tema lapangan Broadcast Gelap"
              >
                <span>Gelap</span>
              </button>
            </div>
          </div>

          <div className="sb-section sb-zoom-section">
            <div className="sb-section-label">Zoom</div>
            <div className="sb-zoom-group">
              <button
                className="sb-zoom-btn"
                onClick={() => setZoom(z => Math.min(z + 0.2, 2.5))}
                aria-label="Zoom in"
              >
                <i className="ti ti-plus"></i>
              </button>
              <button
                className="sb-zoom-reset"
                onClick={() => setZoom(1)}
                title="Reset zoom"
              >
                {zoom.toFixed(1)}×
              </button>
              <button
                className="sb-zoom-btn"
                onClick={() => setZoom(z => Math.max(z - 0.2, 0.5))}
                aria-label="Zoom out"
              >
                <i className="ti ti-minus"></i>
              </button>
            </div>
            <div className="sb-zoom-track">
              <div
                className="sb-zoom-fill"
                style={{ width: `${((zoom - 0.5) / 2) * 100}%` }}
              ></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PitchSidebar;
