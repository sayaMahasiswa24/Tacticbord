import React, { useState } from 'react';
import { TC, POS_LABEL } from '../../data/tacticData';
import { rolesForPlayer, DUTY_MODIFIERS, PLAYER_INSTRUCTIONS } from '../../utils/helpers';
import { ROLE_EXAMPLES } from '../../data/examples';

const EMPTY_OBJECT = {};
const EMPTY_ARRAY = [];
const INVERTED_ROLES = new Set([
  'inverted_winger', 'inside_forward', 'inverted_wing_back', 'inverted_full_back', 'raumdeuter'
]);
const WIDE_NATURAL_ROLES = new Set([
  'winger', 'full_back', 'wing_back', 'defensive_winger', 'complete_wing_back', 'wide_midfielder'
]);

function isFootMatch(foot, side, roleId) {
  if (!foot || side === 'center' || !roleId) return false;
  const f = foot.toLowerCase();
  if (INVERTED_ROLES.has(roleId)) {
    return (side === 'left' && f === 'kanan') || (side === 'right' && f === 'kiri');
  }
  if (WIDE_NATURAL_ROLES.has(roleId)) {
    return (side === 'left' && f === 'kiri') || (side === 'right' && f === 'kanan');
  }
  return false;
}

const RoleAssignModal = ({
  selectedPlayer, setSelectedPlayer,
  pendingRole, setPendingRole,
  setAssignedRoles,
  roleDuties = EMPTY_OBJECT, setRoleDuties,
  playerInstructions = EMPTY_OBJECT, setPlayerInstructions,
  playerRoles,
  roster, setPlayers
}) => {
  const [pendingPlayerId, setPendingPlayerId] = useState(() => selectedPlayer?.rosterPlayerId || null);
  const [pendingDuty, setPendingDuty] = useState(() => roleDuties?.[selectedPlayer?.id] || 'support');
  const [pendingInstr, setPendingInstr] = useState(() => playerInstructions?.[selectedPlayer?.id] || EMPTY_ARRAY);
  const [step, setStep] = useState(1);

  if (!selectedPlayer) return null;

  const toggleInstruction = (instrId) => {
    setPendingInstr(prev => (
      prev.includes(instrId) ? prev.filter(id => id !== instrId) : [...prev, instrId]
    ));
  };

  const availableRoles = rolesForPlayer(selectedPlayer, playerRoles);
  const matchedPlayers = (roster || []).filter(p => p.position === selectedPlayer.posType);
  const otherPlayers = (roster || []).filter(p => p.position !== selectedPlayer.posType);
  const combinedPlayers = [...matchedPlayers, ...otherPlayers];

  return (
    <div className="overlay open" onClick={(e) => { if (e.target === e.currentTarget) setSelectedPlayer(null); }}>
      <div className="modal wide" style={{ maxWidth: '420px' }}>
        <div className="mh">
          <div className="mbadge" style={{ background: TC[selectedPlayer.posType] || 'var(--blue)', fontSize: 13 }}>
            {POS_LABEL[selectedPlayer.posType]}
          </div>
          <div style={{ flex: 1, cursor: step === 2 ? 'pointer' : 'default' }} onClick={() => step === 2 && setStep(1)}>
            <div className="mtitle" style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {step === 2 && <i className="ti ti-chevron-left" style={{ fontSize: '16px' }}></i>}
              {`Pilih Peran — ${POS_LABEL[selectedPlayer.posType]}`}
            </div>
            <div className="msub">{`${availableRoles.length} role tersedia untuk posisi ${POS_LABEL[selectedPlayer.posType]}`}</div>
          </div>
          <button className="mclose" onClick={() => setSelectedPlayer(null)} aria-label="Tutup">&#x2715;</button>
        </div>

        <div className="mb">
          {selectedPlayer.posType !== 'GK' && (
            <div className="rg" style={{ marginBottom: '16px' }}>
              <div className="rl">Tugas (Duty)</div>
              <div className="ram-seg">
                {Object.entries(DUTY_MODIFIERS).map(([key, meta]) => (
                  <button
                    key={key}
                    type="button"
                    className={`ram-seg-btn ${pendingDuty === key ? 'active' : ''}`}
                    onClick={() => setPendingDuty(key)}
                    style={pendingDuty === key ? { borderColor: meta.color, color: meta.color } : undefined}
                  >
                    {meta.label}
                  </button>
                ))}
              </div>
              <div className="rl" style={{ marginTop: '12px' }}>Instruksi individu</div>
              <div className="ram-chips">
                {Object.entries(PLAYER_INSTRUCTIONS).map(([key, meta]) => (
                  <button
                    key={key}
                    type="button"
                    className={`ram-chip ${pendingInstr.includes(key) ? 'active' : ''}`}
                    onClick={() => toggleInstruction(key)}
                  >
                    {meta.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="rg">
              <div className="rl">{`Semua role ${POS_LABEL[selectedPlayer.posType]}`}</div>
              {availableRoles.map(r => (
                <button
                  key={r.id}
                  className={`ro ${pendingRole === r.id ? 'sel' : ''}`}
                  onClick={() => {
                    setPendingRole(r.id);
                    setStep(2);
                  }}
                >
                  <div className="ro-n">
                    <span className="rl-badge" style={{ background: TC[r.posType] }}>{r.short}</span>
                    <span>{r.name}</span>
                  </div>
                  <div className="ro-d">{r.desc}</div>
                  <div className="ro-tags">
                    <span className="ro-tag">Contoh: {ROLE_EXAMPLES[r.id] || '-'}</span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {step === 2 && (
            <div className="rg">
              <div className="rl">Pemain tersedia</div>
              {!roster || roster.length === 0 ? (
                <div className="empty-saves">Belum ada pemain di daftar tim.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {combinedPlayers.map(p => {
                    const fit = isFootMatch(p.foot, selectedPlayer.side, pendingRole);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={`ram-player ${pendingPlayerId === p.id ? 'sel' : ''}`}
                        onClick={() => setPendingPlayerId(p.id === pendingPlayerId ? null : p.id)}
                        style={{ opacity: p.position === selectedPlayer.posType ? 1 : 0.65 }}
                      >
                        <div className="ram-num" style={{ background: TC[selectedPlayer.posType] || 'var(--blue)' }}>
                          {p.number || '-'}
                        </div>
                        <div style={{ flex: 1 }}>
                          <div className="ram-name">
                            {p.name}
                            {fit && <span className="ram-fit-tag">Cocok</span>}
                          </div>
                          <div className="ram-meta">
                            {p.foot?.toLowerCase() === 'kiri' ? 'Kaki kiri' : p.foot?.toLowerCase() === 'kanan' ? 'Kaki kanan' : p.foot || 'Kedua kaki'} · {p.position}
                          </div>
                        </div>
                        <div className="ram-squad-tag">{p.squad || 'Skuad'}</div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mf">
          <button onClick={() => {
            setAssignedRoles(prev => { const next = { ...prev }; delete next[selectedPlayer.id]; return next; });
            setRoleDuties?.(prev => { const next = { ...prev }; delete next[selectedPlayer.id]; return next; });
            setPlayerInstructions?.(prev => { const next = { ...prev }; delete next[selectedPlayer.id]; return next; });
            setPlayers(prev => prev.map(p => p.id === selectedPlayer.id ? { ...p, rosterPlayerId: null, rosterPlayerName: null } : p));
            setSelectedPlayer(null);
          }}>Hapus Peran</button>

          <button className="ok" onClick={() => {
            if (pendingRole) setAssignedRoles(prev => ({ ...prev, [selectedPlayer.id]: pendingRole }));
            setRoleDuties?.(prev => ({ ...prev, [selectedPlayer.id]: pendingDuty }));
            setPlayerInstructions?.(prev => ({ ...prev, [selectedPlayer.id]: pendingInstr }));
            if (pendingPlayerId) {
              const p = roster.find(r => r.id === pendingPlayerId);
              setPlayers(prev => prev.map(pl => pl.id === selectedPlayer.id ? { ...pl, rosterPlayerId: pendingPlayerId, rosterPlayerName: p?.name } : pl));
            } else {
              setPlayers(prev => prev.map(pl => pl.id === selectedPlayer.id ? { ...pl, rosterPlayerId: null, rosterPlayerName: null } : pl));
            }
            setSelectedPlayer(null);
          }}>Simpan Peran</button>
        </div>
      </div>
    </div>
  );
};

export default RoleAssignModal;
