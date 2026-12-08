import { useState, useMemo } from 'react';
import { router } from '@inertiajs/react';
import { FORMATIONS } from '../data/tacticData';
import { getLocalTactics, saveLocalTactic, deleteLocalTactic } from '../utils/localTacticsStorage';

const DEFAULT_SERVER_TACTICS = [];

export const useTacticStorage = ({
  curFId, setCurFId,
  players, setPlayers,
  enemies, setEnemies,
  assignedRoles, setAssignedRoles,
  activeStyleId, setActiveStyleId,
  overlays, setOverlays,
  drawingPaths, setDrawingPaths,
  stopSim, showToast, scenario,
  serverTactics = DEFAULT_SERVER_TACTICS
}) => {
  const [isSaveOpen, setIsSaveOpen] = useState(false);
  const [isLoadOpen, setIsLoadOpen] = useState(false);
  const [saveName, setSaveName] = useState('');
  const [saveNote, setSaveNote] = useState('');
  const [localSaves, setLocalSaves] = useState(() => getLocalTactics());
  const [deletedServerIds, setDeletedServerIds] = useState(() => new Set());

  // Derive combined list without JSON.stringify or setState inside useEffect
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

    const payload = {
      title: saveName.trim(),
      note: saveNote.trim(),
      formation: curFId,
      players: players.map(p => ({ id: p.id, posType: p.posType, cx: p.cx, cy: p.cy, number: p.number, x: p.x, y: p.y })),
      enemies,
      assignedRoles,
      activeStyleId,
      annotations: drawingPaths || [],
      overlays,
      scenarioLayers: scenario ? scenario.layers : []
    };

    const saveOfflineFallback = (msg, col) => {
      saveLocalTactic(payload);
      setLocalSaves(getLocalTactics());
      closeSaveModal();
      showToast(msg, col);
    };

    try {
      router.post('/tactics', payload, {
        preserveScroll: true,
        preserveState: true,
        onSuccess: (page) => {
          const updated = page?.props?.savedTactics || [];
          const synced = updated.find(s => s.name === payload.title);
          if (synced?.id) {
            saveLocalTactic({ ...payload, id: synced.id, savedAt: synced.savedAt });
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

    const baseFormation = FORMATIONS[save.formation] || { players: [] };
    const savedPlayers = save.players || [];
    const mergedPlayers = savedPlayers.map(sp => {
      const bp = baseFormation.players.find(p => p.id === sp.id) || {};
      return { ...bp, ...sp };
    });

    setCurFId(save.formation);
    setPlayers(mergedPlayers.length > 0 ? mergedPlayers : baseFormation.players.map(p => ({ ...p, cx: p.x, cy: p.y })));
    setEnemies(save.enemies || []);
    setAssignedRoles(save.assignedRoles || {});
    setActiveStyleId(save.activeStyleId || null);
    setOverlays(save.overlays || { zone: true, pass: false });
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
