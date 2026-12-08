<?php

namespace App\Http\Controllers;

use App\Models\Formation;
use App\Models\PlayerRole;
use App\Models\StylePreset;
use App\Models\TacticalZone;
use Illuminate\Support\Facades\Cache;

abstract class Controller
{
    public const MASTER_DATA_CACHE_KEY = 'tactical_master_data';

    /**
     * Load and cache static tactical board master data shared by web and API controllers.
     */
    protected function loadMasterData(): array
    {
        return Cache::remember(self::MASTER_DATA_CACHE_KEY, 3600, function (): array {
            $formations = Formation::orderBy('display_order')->get()->mapWithKeys(fn ($f) => [
                $f->code => [
                    'id' => $f->id,
                    'code' => $f->code,
                    'name' => $f->name,
                    'description' => $f->description,
                    'players' => $f->default_positions ?? [],
                ],
            ])->all();

            $playerRoles = PlayerRole::all()->mapWithKeys(fn ($r) => [
                $r->code => [
                    'id' => $r->code,
                    'name' => $r->name,
                    'category' => $r->category,
                    'posType' => $r->attributes['posType'] ?? '',
                    'short' => $r->attributes['short'] ?? '',
                    'side' => $r->attributes['side'] ?? 'center',
                    'desc' => $r->description,
                    'width' => $r->movement_vectors['width'] ?? 0.5,
                    'depth' => $r->movement_vectors['depth'] ?? 0.5,
                    'attackingRun' => $r->movement_vectors['attackingRun'] ?? false,
                    'dropsDeep' => $r->movement_vectors['dropsDeep'] ?? false,
                    'overlap' => $r->movement_vectors['overlap'] ?? 'none',
                    'pressing' => $r->attributes['pressing'] ?? 'hold',
                    'fillsSpace' => $r->attributes['fillsSpace'] ?? false,
                    'attackSP' => $r->attributes['attackSP'] ?? false,
                    'defendSP' => $r->attributes['defendSP'] ?? 'stay_back',
                ],
            ])->all();

            $tacticalZones = TacticalZone::all()->map(fn ($z) => [
                'id' => $z->id,
                'key' => $z->zone_key,
                'name' => $z->name,
                'zone_type' => $z->zone_type,
                'coordinates' => $z->coordinates,
                'color_hex' => $z->color_hex,
                'description' => $z->description,
            ])->values()->all();

            $stylePresets = StylePreset::orderBy('display_order')->get()->mapWithKeys(fn ($sp) => [
                $sp->code => [
                    'id' => $sp->id,
                    'style_id' => $sp->code,
                    'name' => $sp->name,
                    'emoji' => $sp->emoji,
                    'formation' => $sp->formation_code,
                    'description' => $sp->description,
                    'parameters' => $sp->parameters,
                    'roles' => $sp->roles,
                ],
            ])->all();

            return [
                'formations' => $formations,
                'playerRoles' => $playerRoles,
                'tacticalZones' => $tacticalZones,
                'stylePresets' => $stylePresets,
            ];
        });
    }
}
