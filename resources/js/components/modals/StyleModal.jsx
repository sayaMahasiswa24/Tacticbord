import React from 'react';
import { FORMATIONS, STYLE_PRESETS } from '../../data/tacticData';
import { STYLE_COACHES } from '../../data/examples';

const StyleModal = ({ isStyleModalOpen, setIsStyleModalOpen, applyStyle, activeStyleId, stylePresets = STYLE_PRESETS }) => {
  if (!isStyleModalOpen) return null;
  const presets = Object.keys(stylePresets || {}).length > 0 ? stylePresets : STYLE_PRESETS;
  return (
    <div className="overlay open" onClick={(e) => { if (e.target === e.currentTarget) setIsStyleModalOpen(false); }}>
      <div className="modal">
        <div className="mh">
          <div className="modal-icon-tile"><i className="ti ti-chess-queen"></i></div>
          <div><div className="mtitle">Preset Gaya Bermain</div><div className="msub">Otomatis isi formasi &amp; peran</div></div>
          <button className="mclose" onClick={() => setIsStyleModalOpen(false)} aria-label="Tutup">&#x2715;</button>
        </div>
        <div className="mb">
          <div className="rg">
            <div className="rl">Semua preset gaya bermain</div>
            {Object.entries(presets).map(([id, style]) => (
              <button key={id} className={`ro ${activeStyleId === id ? 'sel' : ''}`} onClick={() => applyStyle(id)}>
                <div className="ro-n">{style.name}</div>
                <div className="ro-d">{style.desc || style.description}</div>
                <div className="ro-tags">
                  <span className="ro-tag"><i className="ti ti-layout-grid"></i> {FORMATIONS[style.formation]?.name || style.formation}</span>
                  <span className="ro-tag"><i className="ti ti-user"></i> {STYLE_COACHES[id] || '-'}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
        <div className="mf"><button className="ok" onClick={() => setIsStyleModalOpen(false)}>Tutup</button></div>
      </div>
    </div>
  );
};

export default StyleModal;
