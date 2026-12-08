<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SavedTactic extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'client_uuid',
        'title',
        'note',
        'formation_id',
        'formation_code',
        'custom_positions',
        'assigned_roles',
        'active_style_id',
        'annotations',
        'active_zones',
        'scenario_layers',
        'is_public',
    ];

    protected $casts = [
        'custom_positions' => 'array',
        'assigned_roles' => 'array',
        'annotations' => 'array',
        'active_zones' => 'array',
        'scenario_layers' => 'array',
        'is_public' => 'boolean',
    ];

    public function formation(): BelongsTo
    {
        return $this->belongsTo(Formation::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Shared validation rules for saving or updating a tactic from web or API.
     */
    public static function boardValidationRules(bool $partial = false): array
    {
        $req = $partial ? 'sometimes|required|' : 'required|';

        return [
            'title' => $req.'string|max:255',
            'note' => 'nullable|string|max:1000',
            'formation' => $req.'string|max:50',
            'players' => $req.'array',
            'enemies' => 'nullable|array',
            'assignedRoles' => 'nullable|array',
            'activeStyleId' => 'nullable|string|max:100',
            'annotations' => 'nullable|array',
            'overlays' => 'nullable|array',
            'scenarioLayers' => 'nullable|array',
        ];
    }

    /**
     * Apply board payload attributes, respecting explicit null clears on nullable fields.
     */
    public function fillBoardAttributes(array $data, ?array $formationsByCode = null): static
    {
        if (array_key_exists('formation', $data) && $data['formation'] !== null) {
            $code = $data['formation'];
            $this->formation_id = $formationsByCode !== null
                ? ($formationsByCode[$code] ?? null)
                : Formation::where('code', $code)->value('id');
            $this->formation_code = $code;
        }

        if (array_key_exists('title', $data) && $data['title'] !== null) {
            $this->title = $data['title'];
        }

        if (array_key_exists('note', $data)) {
            $this->note = $data['note'];
        }

        if (array_key_exists('players', $data) || array_key_exists('enemies', $data)) {
            $this->custom_positions = [
                'players' => array_key_exists('players', $data)
                    ? ($data['players'] ?? [])
                    : ($this->custom_positions['players'] ?? []),
                'enemies' => array_key_exists('enemies', $data)
                    ? ($data['enemies'] ?? [])
                    : ($this->custom_positions['enemies'] ?? []),
            ];
        }

        if (array_key_exists('assignedRoles', $data)) {
            $this->assigned_roles = $data['assignedRoles'] ?? [];
        }

        if (array_key_exists('activeStyleId', $data)) {
            $this->active_style_id = $data['activeStyleId'];
        }

        if (array_key_exists('annotations', $data)) {
            $this->annotations = $data['annotations'] ?? [];
        }

        if (array_key_exists('overlays', $data)) {
            $this->active_zones = $data['overlays'] ?? ['zone' => true, 'pass' => false];
        }

        if (array_key_exists('scenarioLayers', $data)) {
            $this->scenario_layers = $data['scenarioLayers'] ?? [];
        }

        return $this;
    }

    /**
     * Format the tactic into the canonical board JSON/Inertia structure.
     */
    public function toBoardArray(): array
    {
        return [
            'id' => $this->id,
            'name' => $this->title,
            'note' => $this->note,
            'formation' => $this->formation_code,
            'players' => $this->custom_positions['players'] ?? $this->custom_positions ?? [],
            'enemies' => $this->custom_positions['enemies'] ?? [],
            'assignedRoles' => $this->assigned_roles ?? [],
            'activeStyleId' => $this->active_style_id,
            'annotations' => $this->annotations ?? [],
            'overlays' => $this->active_zones ?? ['zone' => true, 'pass' => false],
            'scenarioLayers' => $this->scenario_layers ?? [],
            'savedAt' => $this->created_at?->getTimestampMs(),
            'updatedAt' => $this->updated_at?->getTimestampMs(),
        ];
    }
}
