import { describe, it, expect, beforeEach } from 'vitest';
import {
  getRole,
  rolesForPlayer,
  detectPosType,
  computePlayerTarget,
  normalizeStyleModifier,
  isPassLaneBlocked,
  detectFormationCode,
  analyzeTacticalShape,
  DUTY_MODIFIERS,
  PLAYER_INSTRUCTIONS,
  ease,
} from '../utils/helpers';
import {
  getCounterFormation,
  getAdaptiveEnemy,
} from '../utils/matchupEngine';
import {
  getLocalTactics,
  saveLocalTactic,
  deleteLocalTactic,
  importTacticJSON,
  getCustomFormations,
  saveCustomFormation,
  deleteCustomFormation,
} from '../utils/localTacticsStorage';
import { FORMATIONS, STYLE_PRESETS } from '../data/tacticData';

describe('Tactical Engine - helpers.js', () => {
  it('resolves valid role ids via O(1) lookup and returns null for unknown ids', () => {
    const sk = getRole('sweeper_keeper');
    expect(sk).not.toBeNull();
    expect(sk.posType).toBe('GK');

    expect(getRole('non_existent_role')).toBeNull();
    expect(getRole(null)).toBeNull();
  });

  it('detects position type and pitch side from normalized coordinates', () => {
    expect(detectPosType(0.1, 0.1, 'GK')).toEqual({ posType: 'GK', side: 'center' });
    expect(detectPosType(0.15, 0.2, 'CF')).toEqual({ posType: 'W', side: 'left' });
    expect(detectPosType(0.85, 0.2, 'CF')).toEqual({ posType: 'W', side: 'right' });
    expect(detectPosType(0.5, 0.2, 'CF')).toEqual({ posType: 'CF', side: 'center' });
    expect(detectPosType(0.5, 0.35, 'CM')).toEqual({ posType: 'AM', side: 'center' });
    expect(detectPosType(0.5, 0.5, 'CM')).toEqual({ posType: 'CM', side: 'center' });
    expect(detectPosType(0.15, 0.65, 'DM')).toEqual({ posType: 'WB', side: 'left' });
    expect(detectPosType(0.5, 0.65, 'CM')).toEqual({ posType: 'DM', side: 'center' });
    expect(detectPosType(0.15, 0.8, 'CB')).toEqual({ posType: 'FB', side: 'left' });
    expect(detectPosType(0.5, 0.92, 'FB')).toEqual({ posType: 'CB', side: 'center' });
  });

  it('computes GK targets and applies depth style modifiers', () => {
    const gk = { id: 0, posType: 'GK', side: 'center', x: 0.5, y: 0.91 };
    const noRoleTarget = computePlayerTarget(gk, null, 'possession', null);
    expect(noRoleTarget.x).toBe(0.5);
    expect(noRoleTarget.y).toBeCloseTo(0.91, 5);

    const sk = getRole('sweeper_keeper');
    const skPossession = computePlayerTarget(gk, sk, 'possession', STYLE_PRESETS.gegenpressing.modifiers);
    const skTransNeg = computePlayerTarget(gk, sk, 'transition_neg', null);
    expect(skPossession.y).toBeLessThan(0.9);
    expect(skTransNeg.y).toBeCloseTo(0.9, 5);
  });

  it('computes outfield phase targets for both mapped roles and fallback role traits', () => {
    const cmPlayer = { id: 6, posType: 'CM', side: 'left', x: 0.32, y: 0.52 };
    const mappedTarget = computePlayerTarget(
      cmPlayer,
      getRole('regista'),
      'possession',
      { widthMult: 0.85, depthMult: 1.0, tempoMult: 0.5 }
    );
    expect(mappedTarget.x).toBeGreaterThan(0);
    expect(mappedTarget.x).toBeLessThan(1);
    expect(mappedTarget.duration).toBeGreaterThan(0);

    const customRole = {
      id: 'custom_synthetic_cm',
      posType: 'CM',
      width: 0.4,
      depth: 0.6,
      dropsDeep: true,
      overlap: 'none',
      pressing: 'immediate',
      fillsSpace: false,
    };
    const possessionFallback = computePlayerTarget(cmPlayer, customRole, 'possession', null);
    const defenseFallback = computePlayerTarget(cmPlayer, customRole, 'defense', null);
    const transNegFallback = computePlayerTarget(cmPlayer, customRole, 'transition_neg', { pressBoost: 0.1 });

    expect(possessionFallback.y).toBeGreaterThan(0.5);
    expect(defenseFallback.y).toBeGreaterThan(possessionFallback.y);
    expect(transNegFallback.y).toBeLessThan(defenseFallback.y);
  });

  it('clamps easing helper curves cleanly at boundaries', () => {
    expect(ease(-1, 'linear')).toBe(0);
    expect(ease(0.5, 'linear')).toBe(0.5);
    expect(ease(2, 'ease-out')).toBe(1);
  });

  it('normalizes snake_case and camelCase style modifiers and clamps extreme outputs', () => {
    expect(normalizeStyleModifier(null)).toBeNull();
    expect(normalizeStyleModifier({
      width_mult: 0.9,
      depth_mult: 1.15,
      tempo_mult: 0.85,
      press_boost: 0.14,
    })).toEqual({
      widthMult: 0.9,
      depthMult: 1.15,
      tempoMult: 0.85,
      pressBoost: 0.14,
    });

    const wLeft = { id: 8, posType: 'W', side: 'left', x: 0.12, y: 0.25 };
    const extreme = computePlayerTarget(wLeft, getRole('winger'), 'possession', {
      widthMult: 3.0,
      depthMult: 3.0,
      pressBoost: 0,
    }, { duty: 'attack', ball: { x: 0.05, y: 0.2 } });
    expect(extreme.x).toBeGreaterThanOrEqual(0.04);
    expect(extreme.x).toBeLessThanOrEqual(0.96);
    expect(extreme.y).toBeGreaterThanOrEqual(0.04);
    expect(extreme.y).toBeLessThanOrEqual(0.96);
  });

  it('applies pressBoost, role duty, and ball-side horizontal shift on real mapped roles', () => {
    const cm = { id: 6, posType: 'CM', side: 'right', x: 0.65, y: 0.52 };
    const role = getRole('box_to_box_midfielder');

    const catenaccio = computePlayerTarget(cm, role, 'transition_neg', STYLE_PRESETS.catenaccio.modifiers);
    const gegen = computePlayerTarget(cm, role, 'transition_neg', STYLE_PRESETS.gegenpressing.modifiers);
    expect(gegen.y).toBeLessThan(catenaccio.y);

    const defendDuty = computePlayerTarget(cm, role, 'possession', null, { duty: 'defend' });
    const attackDuty = computePlayerTarget(cm, role, 'possession', null, { duty: 'attack' });
    expect(attackDuty.y).toBeLessThan(defendDuty.y);
    expect(DUTY_MODIFIERS.attack.short).toBe('A');

    const ballLeft = computePlayerTarget(cm, role, 'defense', null, { ball: { x: 0.1, y: 0.4 } });
    const ballRight = computePlayerTarget(cm, role, 'defense', null, { ball: { x: 0.9, y: 0.4 } });
    expect(ballLeft.x).toBeLessThan(ballRight.x);
  });

  it('detects pass lane interception blockers along a segment', () => {
    expect(isPassLaneBlocked(100, 100, 300, 100, [{ cx: 200, cy: 108 }], 18)).toBe(true);
    expect(isPassLaneBlocked(100, 100, 300, 100, [{ cx: 200, cy: 140 }], 18)).toBe(false);
    expect(isPassLaneBlocked(100, 100, 300, 100, [], 18)).toBe(false);
  });

  it('supports server playerRoles overrides in getRole and rolesForPlayer', () => {
    const customRegistry = {
      custom_mez: { id: 'custom_mez', name: 'Mezzala Pro', short: 'MZP', posType: 'CM' },
    };
    expect(getRole('custom_mez', customRegistry)?.name).toBe('Mezzala Pro');
    const available = rolesForPlayer({ posType: 'CM', y: 0.5 }, customRegistry);
    expect(available).toHaveLength(1);
    expect(available[0].id).toBe('custom_mez');
  });

  it('applies individual instructions and phasePin overrides cleanly', () => {
    const fb = { id: 1, posType: 'FB', side: 'left', x: 0.13, y: 0.78 };
    const wbRole = getRole('wing_back');

    const basePoss = computePlayerTarget(fb, wbRole, 'possession', null);
    const holdPoss = computePlayerTarget(fb, wbRole, 'possession', null, { instructions: ['hold'] });
    const invertPoss = computePlayerTarget(fb, wbRole, 'possession', null, { instructions: ['invert'] });
    const widerPoss = computePlayerTarget(fb, wbRole, 'possession', null, { instructions: ['wider'] });

    expect(holdPoss.y).toBeGreaterThan(basePoss.y);
    expect(invertPoss.x).toBeGreaterThan(widerPoss.x);
    expect(PLAYER_INSTRUCTIONS.invert.short).toBe('INV');

    const pinned = computePlayerTarget(fb, wbRole, 'possession', null, { phasePin: { x: 0.28, y: 0.72 } });
    expect(pinned.x).toBeCloseTo(0.28, 5);
    expect(pinned.y).toBeCloseTo(0.72, 5);
    expect(pinned.waypoints).toBeNull();
  });

  it('detects dynamic formation codes and evaluates Rest Defence & flank balance', () => {
    expect(detectFormationCode(FORMATIONS['433'].players)).toBe('4-3-3');
    expect(detectFormationCode(FORMATIONS['3241'].players)).toBe('3-2-4-1');
    expect(detectFormationCode(FORMATIONS['235'].players)).toBe('2-3-5');

    const balanced = analyzeTacticalShape(FORMATIONS['433'].players, {}, { 1: 'defend', 2: 'defend', 3: 'defend' });
    expect(balanced.restDefenseCount).toBeGreaterThanOrEqual(3);
    expect(balanced.warnings).toEqual([]);

    const unbalancedPlayers = [
      { id: 0, posType: 'GK', x: 0.5, y: 0.91 },
      { id: 1, posType: 'CB', x: 0.5, y: 0.85 },
      { id: 2, posType: 'CF', x: 0.5, y: 0.15 },
    ];
    const risky = analyzeTacticalShape(unbalancedPlayers, {}, { 1: 'attack' }, {}, 'possession');
    expect(risky.restDefenseCount).toBe(0);
    expect(risky.warnings.length).toBeGreaterThanOrEqual(3);
  });
});

describe('Tactical Engine - matchupEngine.js', () => {
  it('maps counter formations with a safe 442 fallback', () => {
    expect(getCounterFormation('433')).toBe('4231');
    expect(getCounterFormation('unknown_formation')).toBe('442');
  });

  it('mirrors opponent formation and adapts counter roles', () => {
    const userAssignedRoles = {
      9: 'advanced_forward',
      8: 'inside_forward',
      10: 'winger',
    };

    const { enemyPlayers, enemyRoles } = getAdaptiveEnemy('433', userAssignedRoles, FORMATIONS);
    expect(enemyPlayers).toHaveLength(11);
    expect(enemyPlayers[0].id).toBe('e_0');
    expect(enemyPlayers[0].x).toBeCloseTo(1 - FORMATIONS['4231'].players[0].x, 5);
    expect(enemyPlayers[0].y).toBeCloseTo(1 - FORMATIONS['4231'].players[0].y, 5);

    const cbPlayers = enemyPlayers.filter(p => p.posType === 'CB');
    expect(enemyRoles[cbPlayers[0].id]).toBe('no_nonsense_centre_back');

    const fbPlayers = enemyPlayers.filter(p => p.posType === 'FB');
    expect(enemyRoles[fbPlayers[0].id]).toBe('no_nonsense_full_back');

    const custom = getAdaptiveEnemy('433', userAssignedRoles, FORMATIONS, '352');
    expect(custom.enemyPlayers).toHaveLength(11);
    expect(custom.enemyPlayers.filter(p => p.posType === 'CB')).toHaveLength(3);
  });

  it('returns empty arrays when counter formation is missing', () => {
    expect(getAdaptiveEnemy('433', {}, {})).toEqual({
      enemyPlayers: [],
      enemyRoles: {},
    });
  });
});

describe('Tactical Engine - localTacticsStorage.js', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('saves, updates in place, and deletes local tactics', () => {
    const created = saveLocalTactic({ title: 'High Press 433', formation: '433' });
    expect(created).toBeTruthy();
    expect(created.name).toBe('High Press 433');
    expect(getLocalTactics()).toHaveLength(1);

    const updated = saveLocalTactic({ ...created, title: 'Updated Press' });
    expect(updated.id).toBe(created.id);
    expect(getLocalTactics()).toHaveLength(1);
    expect(getLocalTactics()[0].name).toBe('Updated Press');

    expect(deleteLocalTactic(created.id)).toBe(true);
    expect(getLocalTactics()).toEqual([]);
  });

  it('imports valid tactic JSON files and rejects malformed ones', async () => {
    const validFile = new File(
      [JSON.stringify({ title: 'Imported 352', formation: '352', players: [] })],
      'tactic.json',
      { type: 'application/json' }
    );
    const parsed = await importTacticJSON(validFile);
    expect(parsed.formation).toBe('352');

    const invalidFile = new File(
      [JSON.stringify({ foo: 'bar' })],
      'invalid.json',
      { type: 'application/json' }
    );
    await expect(importTacticJSON(invalidFile)).rejects.toThrow('Invalid tactical file structure');
    await expect(importTacticJSON(null)).rejects.toThrow('No file provided');
  });

  it('saves and deletes custom formations cleanly', () => {
    const saved = saveCustomFormation('My 3-2-5', FORMATIONS['235'].players);
    expect(saved).toBeTruthy();
    expect(saved.isCustom).toBe(true);
    expect(Object.keys(getCustomFormations())).toContain(saved.id);

    expect(deleteCustomFormation(saved.id)).toBe(true);
    expect(getCustomFormations()).toEqual({});
  });
});
