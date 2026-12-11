import { useState, useMemo } from 'react';
import { router } from '@inertiajs/react';
import { FORMATIONS } from '../data/tacticData';
import { getLocalTactics, saveLocalTactic, deleteLocalTactic } from '../utils/localTacticsStorage';

const DEFAULT_SERVER_TACTICS = [];
const DEFAULT_MODIFIERS = { widthMult: 1, depthMult: 1 };
const DEFAULT_BALL = { x: 0.5, y: 0.5 };
const defaultGx = (r) => 18 + r * 424;
const defaultGy = (r) => 14 + r * 552;

export const useTacticStorage = ({
  curFId, setCurFId,
  players, setPlayers,
  enemies, setEnemies,
  assignedRoles, setAssignedRoles,
  roleDuties, setRoleDuties,
  playerInstructions, setPlayerInstructions,
  activeStyleId, setActiveStyleId,
  customFormations,
  teamModifiers, setTeamModifiers,
  enemyFId, setEnemyFId,
  ball, setBall,
  overlays, setOverlays,
  drawingPaths, setDrawingPaths,
  stopSim, showToast, scenario,
  serverTactics = DEFAULT_SERVER_TACTICS,
  toGx = defaultGx,
  toGy = defaultGy,
}) => {
  const [isSaveOpen, setIsSaveOpen] = useState(false);
  const [isLoadOpen, setIsLoadOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveNote, setSaveNote] = useState('');
  const [localSaves, setLocalSaves] = useState(() => getLocalTactics());
  const [deletedServerIds, setDeletedServerIds] = useState(() => new Set());

  const allSaves = useMemo(() => {
    const serverList = (serverTactics || []).filter(s => !deletedServerIds.has(s.id));
    const serverMap = new Set(serverList.map(s => s.id));
    return [
      ...serverList,
      ...localSaves.filter(s => !s.id || !serverMap.has(s.id))
    ];
  }, [serverTactics, localSaves, deletedServerIds]);

  const closeSaveModal = () => {
    setIsSaveOpen(false);
    setSaveName('');
    setSaveNote('');
  };

  const saveTacticToStorage = () => {
    if (!saveName.trim()) {
      showToast('Nama taktik tidak boleh kosong', '#ef4444');
      return;
    }

    const basePayload = {
      title: saveName.trim(),
      note: saveNote.trim(),
      formation: curFId,
      players: players.map(p => ({ id: p.id, posType: p.posType, side: p.side, cx: p.cx, cy: p.cy, number: p.number, x: p.x, y: p.y })),
      enemies,
      assignedRoles,
      activeStyleId,
      annotations: drawingPaths || [],
      overlays: { zone: Boolean(overlays?.zone), pass: Boolean(overlays?.pass) },
      scenarioLayers: scenario ? scenario.layers : []
    };

    const localMeta = {
      ...basePayload,
      roleDuties: roleDuties || {},
      playerInstructions: playerInstructions || {},
      teamModifiers: teamModifiers || DEFAULT_MODIFIERS,
      enemyFId: enemyFId || '',
      ball: ball || DEFAULT_BALL,
      overlays,
    };

    const saveOfflineFallback = (msg, col) => {
      saveLocalTactic(localMeta);
      setLocalSaves(getLocalTactics());
      closeSaveModal();
      showToast(msg, col);
    };

    try {
      router.post('/tactics', basePayload, {
        preserveScroll: true,
        preserveState: true,
        onSuccess: (page) => {
          const updated = page?.props?.savedTactics || [];
          const synced = updated.find(s => s.name === basePayload.title);
          if (synced?.id) {
            saveLocalTactic({ ...localMeta, id: synced.id, savedAt: synced.savedAt });
            setLocalSaves(getLocalTactics());
          }
          closeSaveModal();
          showToast('Taktik berhasil disimpan ke SQLite', '#16a34a');
        },
        onError: () => saveOfflineFallback('Taktik tersimpan (mode offline)', '#f59e0b')
      });
    } catch {
      saveOfflineFallback('Taktik tersimpan lokal', '#16a34a');
    }
  };

  const loadTacticFromStorage = (idx) => {
    const save = allSaves[idx];
    if (!save) return;
    stopSim();

    const baseFormation = FORMATIONS[save.formation] || customFormations?.[save.formation] || { players: [] };
    const savedPlayers = save.players || [];
    const mergedPlayers = savedPlayers.map(sp => {
      const bp = baseFormation.players.find(p => p.id === sp.id) || {};
      const nx = sp.x ?? bp.x ?? 0.5;
      const ny = sp.y ?? bp.y ?? 0.5;
      const cx = typeof sp.cx === 'number' ? sp.cx : toGx(nx);
      const cy = typeof sp.cy === 'number' ? sp.cy : toGy(ny);
      return { ...bp, ...sp, x: nx, y: ny, cx, cy };
    });

    setCurFId(save.formation);
    setPlayers(
      mergedPlayers.length > 0
        ? mergedPlayers
        : baseFormation.players.map(p => ({ ...p, cx: toGx(p.x), cy: toGy(p.y) }))
    );
    setEnemies(save.enemies || []);
    setAssignedRoles(save.assignedRoles || {});
    setRoleDuties?.(save.roleDuties || {});
    setPlayerInstructions?.(save.playerInstructions || {});
    setActiveStyleId(save.activeStyleId || null);
    setTeamModifiers?.(save.teamModifiers || DEFAULT_MODIFIERS);
    setEnemyFId?.(save.enemyFId || '');
    setBall?.(save.ball || DEFAULT_BALL);
    setOverlays({ zone: true, pass: false, ball: true, corridors: false, darkPitch: false, ...(save.overlays || {}) });
    if (setDrawingPaths) {
      setDrawingPaths(save.annotations || []);
    }

    if (scenario && save.scenarioLayers) {
      scenario.setLayers(save.scenarioLayers);
      scenario.setCurrentLayerIndex(save.scenarioLayers.length > 0 ? save.scenarioLayers.length - 1 : 0);
    } else if (scenario) {
      scenario.setLayers([]);
      scenario.setCurrentLayerIndex(0);
    }

    setIsLoadOpen(false);
    showToast(`Taktik "${save.name || save.title}" dimuat`, '#16a34a');
  };

  const deleteSaveFromStorage = (e, idx) => {
    e.stopPropagation();
    const save = allSaves[idx];
    if (!save) return;

    const isLocalOnly = typeof save.id === 'string' && save.id.startsWith('local_');
    if (save.id && !isLocalOnly) {
      setDeletedServerIds(prev => new Set(prev).add(save.id));
      try {
        router.delete(`/tactics/${save.id}`, {
          preserveScroll: true,
          preserveState: true,
          onSuccess: () => showToast('Taktik dihapus dari database', '#6b7280'),
          onError: () => showToast('Gagal menghapus dari database', '#ef4444')
        });
      } catch (err) {
        console.error(err);
      }
    } else {
      showToast('Taktik lokal dihapus', '#6b7280');
    }

    if (save.id) {
      deleteLocalTactic(save.id);
      setLocalSaves(getLocalTactics());
    }
  };

  return {
    isSaveOpen, setIsSaveOpen,
    isLoadOpen, setIsLoadOpen,
    saveName, setSaveName,
    saveNote, setSaveNote,
    allSaves,
    saveTacticToStorage,
    loadTacticFromStorage,
    deleteSaveFromStorage
  };
};
