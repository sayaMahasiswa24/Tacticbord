import React, { useState } from 'react';
import { render, screen, fireEvent, renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useSimulation } from '../hooks/useSimulation';
import { useDragAndDrop } from '../hooks/useDragAndDrop';
import RoleAssignModal from '../components/modals/RoleAssignModal';
import PitchSidebar from '../components/layout/PitchSidebar';
import Header from '../components/layout/Header';
import { FORMATIONS, STYLE_PRESETS } from '../data/tacticData';

vi.mock('@inertiajs/react', () => ({
  Link: ({ href, children, ...props }) => <a href={href} {...props}>{children}</a>,
}));

const PX = 18;
const PY = 14;
const PW = 424;
const PH = 552;
const gx = (r) => PX + r * PW;
const gy = (r) => PY + r * PH;

function createBasePlayers(fid = '433') {
  return FORMATIONS[fid].players.map(p => ({ ...p, cx: gx(p.x), cy: gy(p.y) }));
}

describe('useSimulation engine fixes & FM24 behaviors', () => {
  beforeEach(() => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('maps transition_pos <-> transition_neg opponent phase instead of falling back to defense', () => {
    const renderPitch = vi.fn();
    const { result } = renderHook(() => {
      const [players, setPlayers] = useState(() => createBasePlayers('433'));
      const [enemies, setEnemies] = useState([]);
      const sim = useSimulation(
        players, setPlayers, enemies, setEnemies,
        STYLE_PRESETS.gegenpressing.roles, 'gegenpressing', 1, renderPitch, '433'
      );
      return { ...sim, players, enemies };
    });

    act(() => {
      result.current.triggerPhase('possession', gx, gy);
    });
    const enemyAmDuringPoss = result.current.enemies.find(ep => ep.posType === 'AM');
    expect(enemyAmDuringPoss).toBeDefined();
    const targetDuringUserPoss = result.current.animRef.current.eAnim[enemyAmDuringPoss.id].ty;

    act(() => {
      result.current.triggerPhase('transition_pos', gx, gy);
    });
    const targetDuringUserTransPos = result.current.animRef.current.eAnim[enemyAmDuringPoss.id].ty;

    act(() => {
      result.current.triggerPhase('transition_neg', gx, gy);
    });
    const targetDuringUserTransNeg = result.current.animRef.current.eAnim[enemyAmDuringPoss.id].ty;

    // User transition_pos forces enemy transition_neg (pressing trigger), distinct from defense
    expect(Math.abs(targetDuringUserTransPos - targetDuringUserPoss)).toBeGreaterThan(5);
    // User transition_neg lets enemy attack via transition_pos (higher screen Y = attacking downward)
    expect(targetDuringUserTransNeg).toBeGreaterThan(targetDuringUserPoss);
  });

  it('preserves enemy flank orientation without mirroring side across center and appends final waypoint', () => {
    const renderPitch = vi.fn();
    const { result } = renderHook(() => {
      const [players, setPlayers] = useState(() => createBasePlayers('433'));
      const [enemies, setEnemies] = useState([]);
      const sim = useSimulation(
        players, setPlayers, enemies, setEnemies,
        STYLE_PRESETS.tiki_taka.roles, 'tiki_taka', 1, renderPitch, '433'
      );
      return { ...sim, enemies };
    });

    act(() => {
      result.current.triggerPhase('possession', gx, gy);
    });

    // Opponent wide player positioned on screen-left (ep.x < 0.35) must target screen-left (< 230px)
    const screenLeftEnemy = result.current.enemies.find(ep => ep.x < 0.35 && ep.posType !== 'CB');
    expect(screenLeftEnemy).toBeDefined();
    expect(result.current.animRef.current.eAnim[screenLeftEnemy.id].tx).toBeLessThan(gx(0.5));

    const userWithWp = Object.values(result.current.animRef.current.pAnim).find(a => (a.waypoints?.length || 0) > 0);
    expect(userWithWp).toBeDefined();
    const userLastWp = userWithWp.waypoints[userWithWp.waypoints.length - 1];
    expect(userLastWp.x).toBeCloseTo(userWithWp.tx, 5);
    expect(userLastWp.y).toBeCloseTo(userWithWp.ty, 5);

    // User defense triggers enemy possession (inverted_full_back counters inverted_winger with waypoints)
    act(() => {
      result.current.triggerPhase('defense', gx, gy);
    });
    const enemyWithWp = Object.values(result.current.animRef.current.eAnim).find(a => (a.waypoints?.length || 0) > 0);
    expect(enemyWithWp).toBeDefined();
    const enemyLastWp = enemyWithWp.waypoints[enemyWithWp.waypoints.length - 1];
    expect(enemyLastWp.x).toBeCloseTo(enemyWithWp.tx, 5);
    expect(enemyLastWp.y).toBeCloseTo(enemyWithWp.ty, 5);
  });

  it('supports manual opponent formation override, auto cycle, and Base Shape reset keeping roles', () => {
    const renderPitch = vi.fn();
    const roles = { ...STYLE_PRESETS.tiki_taka.roles };
    const { result } = renderHook(() => {
      const [players, setPlayers] = useState(() => createBasePlayers('433'));
      const [enemies, setEnemies] = useState([]);
      const sim = useSimulation(
        players, setPlayers, enemies, setEnemies,
        roles, 'tiki_taka', 1, renderPitch, '433',
        { enemyFId: '541' }
      );
      return { ...sim, players, enemies };
    });

    act(() => {
      result.current.toggleAutoCycle(gx, gy);
    });
    expect(result.current.isCycling).toBe(true);
    expect(result.current.phase).toBe('possession');
    expect(result.current.enemies.filter(ep => ep.posType === 'CB')).toHaveLength(3);

    act(() => {
      result.current.resetToBaseShape(gx, gy);
    });
    expect(result.current.phase).toBeNull();
    expect(result.current.isCycling).toBe(false);
    expect(result.current.enemies).toEqual([]);
    expect(result.current.trajectories).toEqual({});
    expect(result.current.players[0].x).toBeCloseTo(FORMATIONS['433'].players[0].x, 5);
  });
});

describe('useDragAndDrop base coordinate sync & interactive ball drag', () => {
  it('drags interactive football when pointer hits ball radius without opening RoleAssignModal', () => {
    const setSelectedPlayer = vi.fn();
    const setPendingRole = vi.fn();
    const startLoop = vi.fn();
    const renderPitch = vi.fn();

    const { result } = renderHook(() => {
      const [players, setPlayers] = useState(() => createBasePlayers('433'));
      const [assignedRoles, setAssignedRoles] = useState({});
      const [ball, setBall] = useState({ x: 0.5, y: 0.5 });
      const dnd = useDragAndDrop(
        players, setPlayers, assignedRoles, setAssignedRoles,
        setSelectedPlayer, setPendingRole, startLoop, renderPitch,
        PX, PY, PW, PH,
        { phase: null, ball, setBall }
      );
      return { ...dnd, players, ball };
    });

    act(() => {
      result.current.onDown(gx(0.5), gy(0.5), vi.fn());
      result.current.onMove(gx(0.7), gy(0.3), 0, 0, null);
      result.current.onUp();
    });

    expect(result.current.ball.x).toBeCloseTo(0.7, 2);
    expect(result.current.ball.y).toBeCloseTo(0.3, 2);
    expect(setSelectedPlayer).not.toHaveBeenCalled();
  });

  it('syncs normalized base (x, y) when dragging a player in Base Shape', () => {
    const { result } = renderHook(() => {
      const [players, setPlayers] = useState(() => createBasePlayers('433'));
      const [assignedRoles, setAssignedRoles] = useState({ 9: 'complete_forward' });
      const dnd = useDragAndDrop(
        players, setPlayers, assignedRoles, setAssignedRoles,
        vi.fn(), vi.fn(), vi.fn(), vi.fn(),
        PX, PY, PW, PH,
        { phase: null, ball: null, setBall: null }
      );
      return { ...dnd, players };
    });

    const striker = result.current.players.find(p => p.id === 9);
    act(() => {
      result.current.onDown(striker.cx, striker.cy, vi.fn());
      result.current.onMove(gx(0.35), gy(0.25), 0, 0, null);
      result.current.onUp();
    });

    const movedStriker = result.current.players.find(p => p.id === 9);
    expect(movedStriker.x).toBeCloseTo(0.35, 2);
    expect(movedStriker.y).toBeCloseTo(0.25, 2);
  });
});

describe('FM24 UI controls (RoleAssignModal & PitchSidebar)', () => {
  it('allows selecting FM24 role duty and displays Cocok badge for matching foot in RoleAssignModal', () => {
    const setAssignedRoles = vi.fn();
    const setRoleDuties = vi.fn();
    const setPendingRole = vi.fn();
    const setSelectedPlayer = vi.fn();
    const setPlayers = vi.fn();

    const Wrapper = () => {
      const [pending, setPending] = useState(null);
      return (
        <RoleAssignModal
          selectedPlayer={{ id: 8, posType: 'W', side: 'left', x: 0.18, y: 0.25 }}
          setSelectedPlayer={setSelectedPlayer}
          pendingRole={pending}
          setPendingRole={(r) => { setPending(r); setPendingRole(r); }}
          setAssignedRoles={setAssignedRoles}
          roleDuties={{}}
          setRoleDuties={setRoleDuties}
          roster={[
            { id: 'r1', name: 'Natural Left', number: 11, position: 'W', foot: 'Kiri', squad: 'Inti' },
            { id: 'r2', name: 'Inverted Right', number: 7, position: 'W', foot: 'Kanan', squad: 'Inti' },
          ]}
          setPlayers={setPlayers}
        />
      );
    };

    render(<Wrapper />);
    fireEvent.click(screen.getByRole('button', { name: 'Attack' }));
    fireEvent.click(screen.getByText('Inside Forward'));

    // Step 2: Inverted Right on left flank gets Cocok badge
    expect(screen.getByText('Cocok')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Inverted Right'));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Peran' }));

    expect(setRoleDuties).toHaveBeenCalledTimes(1);
    const updater = setRoleDuties.mock.calls[0][0];
    expect(updater({})).toEqual({ 8: 'attack' });
    expect(setAssignedRoles).toHaveBeenCalledTimes(1);
  });

  it('saves individual instructions in RoleAssignModal and handles Header custom formation save', () => {
    const setPlayerInstructions = vi.fn();
    const setAssignedRoles = vi.fn();

    render(
      <RoleAssignModal
        selectedPlayer={{ id: 1, posType: 'FB', side: 'left', x: 0.13, y: 0.78 }}
        setSelectedPlayer={vi.fn()}
        pendingRole="full_back"
        setPendingRole={vi.fn()}
        setAssignedRoles={setAssignedRoles}
        roleDuties={{}}
        setRoleDuties={vi.fn()}
        playerInstructions={{}}
        setPlayerInstructions={setPlayerInstructions}
        roster={[]}
        setPlayers={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Tahan Posisi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Masuk Tengah' }));
    fireEvent.click(screen.getByRole('button', { name: 'Simpan Peran' }));

    const instrUpdater = setPlayerInstructions.mock.calls[0][0];
    expect(instrUpdater({})).toEqual({ 1: ['hold', 'invert'] });

    const onSaveCustomFormation = vi.fn();
    render(
      <Header
        curFId="433"
        changeFormation={vi.fn()}
        activeStyleId={null}
        setIsStyleModalOpen={vi.fn()}
        clearStyle={vi.fn()}
        isSettingsOpen={false}
        setIsSettingsOpen={vi.fn()}
        setIsAIChatOpen={vi.fn()}
        detectedShape="3-2-4-1"
        onSaveCustomFormation={onSaveCustomFormation}
      />
    );

    fireEvent.click(screen.getByLabelText('Simpan formasi custom'));
    const input = screen.getByLabelText('Nama formasi custom');
    fireEvent.change(input, { target: { value: 'Asymmetric 3-2-5' } });
    fireEvent.submit(input.closest('form'));
    expect(onSaveCustomFormation).toHaveBeenCalledWith('Asymmetric 3-2-5');
  });

  it('renders FM24 sidebar controls when expanded (Base Shape, Auto 4 Fase, Lawan, Taktik Tim, Bola)', () => {
    const resetBaseShape = vi.fn();
    const toggleAutoCycle = vi.fn();
    const setEnemyFId = vi.fn();
    const setTeamModifiers = vi.fn();
    const setOverlays = vi.fn();

    render(
      <PitchSidebar
        phase={null}
        triggerPhase={vi.fn()}
        resetBaseShape={resetBaseShape}
        isCycling={false}
        toggleAutoCycle={toggleAutoCycle}
        simSpd={1}
        setSimSpd={vi.fn()}
        enemyFId=""
        setEnemyFId={setEnemyFId}
        teamModifiers={{ widthMult: 1, depthMult: 1 }}
        setTeamModifiers={setTeamModifiers}
        overlays={{ zone: true, pass: false, ball: true }}
        setOverlays={setOverlays}
        zoom={1}
        setZoom={vi.fn()}
      />
    );

    fireEvent.click(screen.getByLabelText('Buka sidebar'));
    expect(screen.getByText('Base Shape')).toBeInTheDocument();
    expect(screen.getByText('Auto 4 Fase')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Formasi lawan'), { target: { value: '352' } });
    expect(setEnemyFId).toHaveBeenCalledWith('352');

    fireEvent.click(screen.getByText('Bola'));
    expect(setOverlays).toHaveBeenCalled();

    fireEvent.click(screen.getByText('Base Shape'));
    expect(resetBaseShape).toHaveBeenCalled();
  });

  it('pins player position during active phase drag and allows dragging enemy tokens', () => {
    const onPlayerPhasePin = vi.fn();
    const onEnemyMove = vi.fn();

    const { result } = renderHook(() => {
      const [players, setPlayers] = useState(() => createBasePlayers('433'));
      const [enemies, setEnemies] = useState([{ id: 'e_9', posType: 'CF', side: 'center', x: 0.42, y: 0.35, cx: gx(0.42), cy: gy(0.35) }]);
      const dnd = useDragAndDrop(
        players, setPlayers, { 1: 'full_back' }, vi.fn(),
        vi.fn(), vi.fn(), vi.fn(), vi.fn(),
        PX, PY, PW, PH,
        { phase: 'possession', enemies, setEnemies, onPlayerPhasePin, onEnemyMove }
      );
      return { ...dnd, enemies };
    });

    act(() => {
      result.current.onDown(gx(0.13), gy(0.78), vi.fn());
      result.current.onMove(gx(0.29), gy(0.74), 0, 0, null);
      result.current.onUp();
    });
    expect(onPlayerPhasePin).toHaveBeenCalledTimes(1);
    expect(onPlayerPhasePin.mock.calls[0][0]).toBe('possession');
    expect(onPlayerPhasePin.mock.calls[0][1]).toBe(1);
    expect(onPlayerPhasePin.mock.calls[0][2]).toBeCloseTo(0.29, 2);

    act(() => {
      result.current.onDown(gx(0.42), gy(0.35), vi.fn());
      result.current.onMove(gx(0.35), gy(0.35), 0, 0, null);
      result.current.onUp();
    });
    expect(onEnemyMove).toHaveBeenCalledWith('possession', 'e_9', expect.any(Number), expect.any(Number));
    expect(result.current.enemies[0].x).toBeCloseTo(0.35, 2);
  });
});
