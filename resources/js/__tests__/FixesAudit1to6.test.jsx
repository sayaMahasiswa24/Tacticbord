import React from 'react';
import { render, screen, act } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { router } from '@inertiajs/react';
import AIChatModal from '../components/modals/AIChatModal';
import PitchCanvas from '../components/pitch/PitchCanvas';
import { useTacticStorage } from '../hooks/useTacticStorage';
import { useScenario } from '../hooks/useScenario';

vi.mock('@inertiajs/react', () => ({
  Link: ({ href, children, ...props }) => <a href={href} {...props}>{children}</a>,
  router: {
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('Audit Fixes 1-6 Regression Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('escapes HTML in AIChatModal responses to prevent XSS', () => {
    render(
      <AIChatModal
        isAIChatOpen={true}
        setIsAIChatOpen={() => {}}
        chatHistory={[
          { role: 'assistant', content: '<img src=x onerror="alert(1)">\nTaktik aman' },
        ]}
        chatInput=""
        setChatInput={() => {}}
        chatBusy={false}
        sendChatMessage={() => {}}
      />
    );

    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByText(/<img src=x onerror="alert\(1\)">/i)).toBeInTheDocument();
  });

  it('saves annotations, avoids duplicate local/server rows, and deletes by ID instead of array index', () => {
    const setDrawingPaths = vi.fn();
    const showToast = vi.fn();
    const drawingPaths = [{ tool: 'arrow', color: '#fbbf24', points: [{ x: 10, y: 10 }, { x: 40, y: 40 }] }];

    // Seed an unrelated local-only tactic first
    localStorage.setItem('tacticbord_v2', JSON.stringify([
      { id: 'local_keep', name: 'Local Keep', formation: '433', players: [] },
      { id: 'local_drop', name: 'Local Drop', formation: '442', players: [] },
    ]));

    router.post.mockImplementation((_url, _payload, opts) => {
      opts.onSuccess?.({
        props: {
          savedTactics: [{ id: 10, name: 'Server Tactic', formation: '433', players: [], annotations: drawingPaths, savedAt: 1000 }],
        },
      });
    });

    const serverTactics = [{ id: 10, name: 'Server Tactic', formation: '433', players: [], annotations: drawingPaths, savedAt: 1000 }];

    const { result } = renderHook(() => useTacticStorage({
      curFId: '433',
      setCurFId: vi.fn(),
      players: [{ id: 0, posType: 'GK', cx: 230, cy: 520, x: 0.5, y: 0.91 }],
      setPlayers: vi.fn(),
      enemies: [],
      setEnemies: vi.fn(),
      assignedRoles: {},
      setAssignedRoles: vi.fn(),
      activeStyleId: null,
      setActiveStyleId: vi.fn(),
      overlays: { zone: true, pass: false },
      setOverlays: vi.fn(),
      drawingPaths,
      setDrawingPaths,
      stopSim: vi.fn(),
      showToast,
      scenario: { layers: [], setLayers: vi.fn(), setCurrentLayerIndex: vi.fn() },
      serverTactics,
    }));

    act(() => {
      result.current.setSaveName('Server Tactic');
    });

    act(() => {
      result.current.saveTacticToStorage();
    });

    expect(router.post).toHaveBeenCalledWith(
      '/tactics',
      expect.objectContaining({ annotations: drawingPaths }),
      expect.any(Object)
    );

    // Load server tactic restores drawingPaths
    act(() => {
      result.current.loadTacticFromStorage(0);
    });
    expect(setDrawingPaths).toHaveBeenCalledWith(drawingPaths);

    // Deleting server tactic at idx=0 must NOT delete local_keep at localStorage[0]
    act(() => {
      result.current.deleteSaveFromStorage({ stopPropagation: vi.fn() }, 0);
    });
    expect(router.delete).toHaveBeenCalledWith('/tactics/10', expect.any(Object));
    const afterServerDel = JSON.parse(localStorage.getItem('tacticbord_v2'));
    expect(afterServerDel.map(t => t.id)).toEqual(['local_keep', 'local_drop']);

    // Deleting local_drop at allSaves index=1 (after server item removed) must NOT call router.delete
    router.delete.mockClear();
    act(() => {
      result.current.deleteSaveFromStorage({ stopPropagation: vi.fn() }, 1);
    });
    expect(router.delete).not.toHaveBeenCalled();
    const afterLocalDel = JSON.parse(localStorage.getItem('tacticbord_v2'));
    expect(afterLocalDel.map(t => t.id)).toEqual(['local_keep']);
  });

  it('cancels pending scenario timeouts immediately when stopScenario is called', () => {
    vi.useFakeTimers();
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    const setPlayers = vi.fn();

    const { result, rerender } = renderHook(
      ({ players }) => useScenario(players, setPlayers, [], vi.fn(), vi.fn()),
      { initialProps: { players: [{ id: 0, cx: 100, cy: 100 }] } }
    );

    act(() => { result.current.recordLayer('Phase 1'); });
    rerender({ players: [{ id: 0, cx: 200, cy: 200 }] });
    act(() => { result.current.recordLayer('Phase 2'); });

    act(() => { result.current.playScenario(); });
    act(() => { result.current.stopScenario(); });

    act(() => { vi.advanceTimersByTime(2000); });

    expect(result.current.isPlaying).toBe(false);
    expect(rafSpy).not.toHaveBeenCalled();
    rafSpy.mockRestore();
  });

  it('does not re-attach touch listeners on PitchCanvas during drag re-renders', () => {
    const addTouchCalls = [];
    const removeTouchCalls = [];
    const origAdd = HTMLCanvasElement.prototype.addEventListener;
    const origRemove = HTMLCanvasElement.prototype.removeEventListener;

    const addSpy = vi.spyOn(HTMLCanvasElement.prototype, 'addEventListener').mockImplementation(function (type, fn, opts) {
      if (this.id === 'mc' && type.startsWith('touch')) addTouchCalls.push(type);
      return origAdd.call(this, type, fn, opts);
    });
    const removeSpy = vi.spyOn(HTMLCanvasElement.prototype, 'removeEventListener').mockImplementation(function (type, fn, opts) {
      if (this.id === 'mc' && type.startsWith('touch')) removeTouchCalls.push(type);
      return origRemove.call(this, type, fn, opts);
    });

    const mcRef = { current: null };
    const drawcRef = { current: null };
    const trashRef = { current: null };

    const baseProps = {
      zoom: 1,
      setZoom: () => {},
      mcRef,
      drawcRef,
      trashRef,
      drawTool: 'select',
      dragId: null,
      isLandscape: false,
      getPointerCoords: () => ({ x: 0, y: 0 }),
      onDown: () => false,
      onMove: () => {},
      onUp: () => {},
      onDrawStart: () => {},
      onDrawMove: () => {},
      onDrawEnd: () => {},
      phase: null,
      triggerPhase: () => {},
      simSpd: 1,
      setSimSpd: () => {},
      overlays: { zone: true, pass: false },
      setOverlays: () => {},
      roster: [],
      addPlayer: () => {},
      addPlayers: () => {},
      deletePlayer: () => {},
      scenario: { layers: [], currentLayerIndex: 0 },
      setIsBrowserOpen: () => {},
      setIsSaveOpen: () => {},
      setIsLoadOpen: () => {},
      renderPitch: () => {},
      redrawDrawings: () => {},
    };

    const { rerender } = render(<PitchCanvas {...baseProps} />);
    expect(addTouchCalls).toEqual(['touchstart', 'touchmove', 'touchend']);
    expect(removeTouchCalls).toEqual([]);

    rerender(<PitchCanvas {...baseProps} dragId={0} onMove={() => {}} />);
    expect(addTouchCalls).toEqual(['touchstart', 'touchmove', 'touchend']);
    expect(removeTouchCalls).toEqual([]);

    addSpy.mockRestore();
    removeSpy.mockRestore();
  });
});
