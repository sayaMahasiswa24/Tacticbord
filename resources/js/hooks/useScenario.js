import { useState, useCallback, useRef, useEffect } from 'react';
import { ease } from '../utils/helpers';

const createLayerId = () => (
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
);

export const useScenario = (players, setPlayers, drawingPaths, setDrawingPaths, renderPitch) => {
  const [layers, setLayers] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [currentLayerIndex, setCurrentLayerIndex] = useState(0);

  const layersRef = useRef(layers);
  const setPlayersRef = useRef(setPlayers);
  const setDrawingPathsRef = useRef(setDrawingPaths);
  const renderPitchRef = useRef(renderPitch);

  useEffect(() => {
    layersRef.current = layers;
    setPlayersRef.current = setPlayers;
    setDrawingPathsRef.current = setDrawingPaths;
    renderPitchRef.current = renderPitch;
  });

  const playbackRef = useRef({
    rafId: null,
    timeoutId: null,
    active: false,
    start: null,
    fromPlayers: null,
    toPlayers: null,
    curPlayers: null,
    duration: 1000,
    elapsed: 0
  });

  const clearTimers = () => {
    if (playbackRef.current.timeoutId) {
      clearTimeout(playbackRef.current.timeoutId);
      playbackRef.current.timeoutId = null;
    }
    if (playbackRef.current.rafId) {
      cancelAnimationFrame(playbackRef.current.rafId);
      playbackRef.current.rafId = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  const recordLayer = (title = `Layer ${layers.length + 1}`) => {
    const layer = {
      id: createLayerId(),
      title,
      playersState: players.map(p => ({ ...p })),
      drawings: drawingPaths ? JSON.parse(JSON.stringify(drawingPaths)) : []
    };
    setLayers(prev => [...prev, layer]);
  };

  const removeLayer = (index) => {
    setLayers(prev => prev.filter((_, i) => i !== index));
  };

  const loadLayer = useCallback((index) => {
    const curLayers = layersRef.current;
    if (index >= 0 && index < curLayers.length) {
      setPlayersRef.current(curLayers[index].playersState.map(p => ({ ...p })));
      setDrawingPathsRef.current?.(curLayers[index].drawings);
      setCurrentLayerIndex(index);
    }
  }, []);

  const stopScenario = useCallback(() => {
    playbackRef.current.active = false;
    clearTimers();
    playbackRef.current.elapsed = 0;
    setIsPlaying(false);
    setIsPaused(false);
    renderPitchRef.current?.();
  }, []);

  const pauseScenario = useCallback(() => {
    if (!isPlaying) return;
    clearTimers();
    setIsPaused(true);
  }, [isPlaying]);

  const runTransition = useCallback((fromLayer, toLayer, durationMs, initialElapsed, onComplete) => {
    clearTimers();
    playbackRef.current.start = null;
    playbackRef.current.fromPlayers = fromLayer.playersState;
    playbackRef.current.toPlayers = toLayer.playersState;
    playbackRef.current.curPlayers = (initialElapsed > 0 && playbackRef.current.curPlayers)
      ? playbackRef.current.curPlayers.map(p => ({ ...p }))
      : fromLayer.playersState.map(p => ({ ...p }));
    playbackRef.current.duration = durationMs;
    playbackRef.current.elapsed = initialElapsed;

    setDrawingPathsRef.current?.(toLayer.drawings);

    let lastTime = performance.now();

    const loop = (time) => {
      if (!playbackRef.current.active) return;

      if (playbackRef.current.start === null) {
        playbackRef.current.start = time;
        lastTime = time;
      }
      const delta = time - lastTime;
      lastTime = time;
      playbackRef.current.elapsed += delta;

      const prog = Math.max(0, Math.min(1, playbackRef.current.elapsed / durationMs));
      const et = ease(prog, 'cubic-in-out');

      const nextPlayers = playbackRef.current.curPlayers.map(p => {
        const fp = playbackRef.current.fromPlayers.find(x => x.id === p.id) || p;
        const tp = playbackRef.current.toPlayers.find(x => x.id === p.id) || p;
        return {
          ...p,
          cx: fp.cx + (tp.cx - fp.cx) * et,
          cy: fp.cy + (tp.cy - fp.cy) * et,
        };
      });
      playbackRef.current.curPlayers = nextPlayers;
      setPlayersRef.current(nextPlayers);

      if (prog < 1) {
        playbackRef.current.rafId = requestAnimationFrame(loop);
      } else {
        playbackRef.current.rafId = null;
        playbackRef.current.elapsed = 0;
        if (onComplete) onComplete();
      }
    };
    playbackRef.current.rafId = requestAnimationFrame(loop);
  }, []);

  const playNextRef = useRef(null);
  const playNextFrom = useCallback((index) => {
    if (!playbackRef.current.active) return;
    const curLayers = layersRef.current;
    if (index >= curLayers.length - 1) {
      playbackRef.current.active = false;
      setIsPlaying(false);
      setIsPaused(false);
      return;
    }
    setCurrentLayerIndex(index);
    const fromLayer = curLayers[index];
    const toLayer = curLayers[index + 1];

    runTransition(fromLayer, toLayer, 1000, 0, () => {
      if (!playbackRef.current.active) return;
      const nextIndex = index + 1;
      setCurrentLayerIndex(nextIndex);
      if (nextIndex >= layersRef.current.length - 1) {
        playbackRef.current.active = false;
        setIsPlaying(false);
        setIsPaused(false);
        return;
      }
      playbackRef.current.timeoutId = setTimeout(() => {
        playbackRef.current.timeoutId = null;
        if (!playbackRef.current.active) return;
        playNextRef.current?.(nextIndex);
      }, 1000);
    });
  }, [runTransition]);

  useEffect(() => {
    playNextRef.current = playNextFrom;
  }, [playNextFrom]);

  const resumeScenario = useCallback(() => {
    if (!isPlaying || !isPaused) return;
    setIsPaused(false);

    const curLayers = layersRef.current;
    if (currentLayerIndex >= curLayers.length - 1) {
      playbackRef.current.active = false;
      setIsPlaying(false);
      return;
    }
    const fromLayer = curLayers[currentLayerIndex];
    const toLayer = curLayers[currentLayerIndex + 1];

    runTransition(fromLayer, toLayer, 1000, playbackRef.current.elapsed, () => {
      if (!playbackRef.current.active) return;
      const nextIndex = currentLayerIndex + 1;
      setCurrentLayerIndex(nextIndex);
      if (nextIndex >= layersRef.current.length - 1) {
        playbackRef.current.active = false;
        setIsPlaying(false);
        setIsPaused(false);
      } else {
        playbackRef.current.timeoutId = setTimeout(() => {
          playbackRef.current.timeoutId = null;
          if (!playbackRef.current.active) return;
          playNextFrom(nextIndex);
        }, 1000);
      }
    });
  }, [isPlaying, isPaused, currentLayerIndex, runTransition, playNextFrom]);

  const playScenario = useCallback(() => {
    if (layersRef.current.length < 2) return;
    stopScenario();
    playbackRef.current.active = true;
    setIsPlaying(true);
    setIsPaused(false);

    loadLayer(0);
    playbackRef.current.timeoutId = setTimeout(() => {
      playbackRef.current.timeoutId = null;
      if (!playbackRef.current.active) return;
      playNextFrom(0);
    }, 500);
  }, [stopScenario, loadLayer, playNextFrom]);

  const nextPhase = useCallback(() => {
    if (currentLayerIndex < layersRef.current.length - 1) {
      stopScenario();
      loadLayer(currentLayerIndex + 1);
    }
  }, [currentLayerIndex, stopScenario, loadLayer]);

  const prevPhase = useCallback(() => {
    if (currentLayerIndex > 0) {
      stopScenario();
      loadLayer(currentLayerIndex - 1);
    }
  }, [currentLayerIndex, stopScenario, loadLayer]);

  return {
    layers,
    setLayers,
    isPlaying,
    isPaused,
    currentLayerIndex,
    setCurrentLayerIndex,
    recordLayer,
    removeLayer,
    loadLayer,
    playScenario,
    stopScenario,
    pauseScenario,
    resumeScenario,
    nextPhase,
    prevPhase
  };
};
